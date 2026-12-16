"""Exercise the session guard on an empty, explicitly identified PostgreSQL fixture database."""

import json
import os
import secrets
from datetime import timedelta
from hashlib import sha256
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import Text, cast, create_engine, delete, event, func, select, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session
from sqlalchemy.sql.dml import Insert

from scripts.browser_checks.auth_session_guard import (
    ACTIVE,
    ROLE_IDS,
    SESSION_COLUMNS,
    TOKEN_HASH_FORMAT,
    BlockedSQL,
    SessionGuard,
)
from app.core.database import Base, engine
from app.main import app
from app.models import AssistantConversation, User, now
from app.models import Session as LoginSession
from app.services.accounts.auth import hasher


def fixture_engine():
    url = make_url(os.environ['DATABASE_URL'])
    directory = Path(os.environ['HYMA_GUARD_FIXTURE_PGDATA']).resolve()
    if (
        engine.url != url or url.drivername != 'postgresql+psycopg' or url.host != '127.0.0.1'
        or url.port is None or url.port in (5432, 8010) or url.database != 'hyma_guard_scope_test'
        or url.query or directory.name != 'pgdata'
        or not directory.parent.name.startswith('hyma-auth-scope-')
    ):
        raise RuntimeError('An independent PostgreSQL fixture cluster is required.')
    fixture = create_engine(url, connect_args={'options': '-c default_transaction_read_only=off'}, hide_parameters=True)
    with fixture.connect() as connection:
        target = connection.execute(text("""
            SELECT current_database(), host(inet_server_addr()), inet_server_port(), current_setting('data_directory')
        """)).one()
        if tuple(target[:3]) != (url.database, url.host, url.port) or Path(target[3]).resolve() != directory:
            raise RuntimeError('Connected cluster does not match the fixture directory.')
        if connection.execute(text("SELECT count(*) FROM information_schema.tables WHERE table_schema='public'")).scalar_one():
            raise RuntimeError('The fixture database must be empty.')
    return fixture


def run():
    fixture = fixture_engine()
    Base.metadata.create_all(fixture)
    old_cookie = secrets.token_urlsafe(48)
    old_hash = sha256(old_cookie.encode()).hexdigest()
    passwords = {user_id: secrets.token_urlsafe(24) for user_id in (1, 7, 99)}
    with Session(fixture) as db:
        db.execute(text('CREATE TABLE public.alembic_version (version_num varchar(32) PRIMARY KEY)'))
        db.execute(text("INSERT INTO public.alembic_version (version_num) VALUES ('0031')"))
        db.add_all(
            User(
                id=number, full_name=f'Scope test {number}', email=f'fixture-{number}@example.test',
                # The approved fixture accounts are email-only, matching the audited environment.
                username=None if number in ROLE_IDS.values() else 'scope-99',
                password_hash=hasher.hash(password), role='admin' if number == 1 else 'user',
                email_verified=True, simulated=True,
            )
            for number, password in passwords.items()
        )
        db.flush()
        db.add(LoginSession(
            token_hash=old_hash, user_id=1, expires_at=now() + timedelta(days=1),
            created_at=now(), last_seen_at=now(), user_agent='pre-existing fixture',
        ))
        db.commit()

    def snapshot():
        tables = {}
        with fixture.connect() as connection:
            for table in Base.metadata.sorted_tables:
                row_hash = func.md5(cast(func.to_jsonb(table.table_valued()), Text))
                states = connection.execute(select(row_hash).select_from(table)).scalars()
                tables[table.name] = sorted(states)
            return tables

    baseline = snapshot()
    observed = []

    @event.listens_for(engine, 'before_cursor_execute')
    def observe_insert(connection, cursor, statement, parameters, context, executemany):
        compiled = context.compiled
        operation = compiled.statement if compiled is not None else None
        if isinstance(operation, Insert) and operation.table.name == 'sessions' and isinstance(parameters, dict):
            action, role, _ = ACTIVE.get()
            token = parameters.get('token_hash')
            observed.append({
                'action': action, 'role': role, 'keys': sorted(parameters), 'executemany': executemany,
                'correct_account': parameters.get('user_id') == ROLE_IDS.get(role),
                'valid_hash_format': isinstance(token, str) and TOKEN_HASH_FORMAT.fullmatch(token) is not None,
                'canonical_statement': statement == guard.insert_sql,
            })

    url = engine.url
    guard = SessionGuard(
        app, engine, secrets.token_urlsafe(24),
        (url.database, url.host, url.port, 'public', 'on', 'on', '0031'),
        hold_on_fault=False,
    )
    checks = []

    def verify(condition, name):
        if not condition:
            raise RuntimeError(f'Fixture check failed: {name}')
        checks.append(name)

    def expect(response, code, name):
        verify(response.status_code == code, f'{name} (expected HTTP {code}, got {response.status_code})')

    def client(role):
        return TestClient(
            guard, raise_server_exceptions=False,
            headers={
                'X-Hyma-Auth-Test': guard.marker, 'X-Hyma-Auth-Test-Role': role,
                'X-Automation': '1', 'User-Agent': 'HYMA guard fixture',
            },
        )

    def login(http, number, identifier=None):
        return http.post('/api/auth/login', json={
            'identifier': identifier if identifier is not None else f'fixture-{number}@example.test',
            'password': passwords[number],
        })

    def blocked_sql(statement, parameters, code, *, action='login', role='customer', token_hash=None):
        before = len(guard.faults)
        scope = ACTIVE.set((action, role, token_hash))
        try:
            with engine.begin() as connection:
                if parameters is None:
                    connection.execute(statement)
                else:
                    connection.execute(statement, parameters)
        except BlockedSQL as error:
            verify(str(error) == code and guard.faults[before:] == [code], code)
        else:
            raise RuntimeError(f'Fixture unexpectedly permitted SQL for {code}')
        finally:
            ACTIVE.reset(scope)

    stamp = now()
    session_values = dict(
        token_hash=sha256(secrets.token_bytes(32)).hexdigest(), user_id=7, expires_at=stamp + timedelta(days=1),
        created_at=stamp, last_seen_at=stamp, user_agent='guard synthetic fixture',
    )
    session_insert = LoginSession.__table__.insert()
    blocked_sql(
        session_insert, {k: v for k, v in session_values.items() if k != 'user_agent'}, 'SESSION_INSERT_COLUMNS_MISMATCH',
    )
    blocked_sql(session_insert.returning(LoginSession.token_hash), session_values, 'SESSION_INSERT_COLUMNS_MISMATCH')
    blocked_sql(session_insert, {**session_values, 'token_hash': 'z' * 64}, 'SESSION_INSERT_TOKEN_HASH_FORMAT')
    blocked_sql(session_insert, {**session_values, 'token_hash': old_hash, 'user_id': 1},
                'SESSION_INSERT_HASH_ALREADY_EXISTS', role='admin')
    blocked_sql(delete(LoginSession).where(LoginSession.user_id == 1), None, 'SESSION_DELETE_PREDICATE_MISMATCH',
                action='logout', role='admin', token_hash=old_hash)
    blocked_sql(delete(LoginSession).where(LoginSession.token_hash == old_hash), None, 'SESSION_DELETE_NOT_OWNED',
                action='logout', role='admin', token_hash=old_hash)

    guest = client('customer')
    expect(guest.get('/api/admin/products'), 401, 'anonymous admin API')
    expect(login(guest, 7, 'scope-7'), 401, 'email-only fixture rejects an absent username')
    expect(login(guest, 99, 'scope-99'), 500, 'valid password for user 99 still cannot create a session')
    verify(guard.faults[-1] == 'SESSION_INSERT_ACCOUNT_MISMATCH', 'out-of-scope ID gets its own code')
    guard.hold_on_fault = True
    expect(login(guest, 7), 403, 'live guard stops logins after a SQL fault')
    guard.hold_on_fault = False
    verify(snapshot() == baseline, 'blocked SQL and invalid credentials preserve the fixture')
    for path in ('/api/cart', '/api/orders', '/api/interactions', '/api/rec-events',
                 '/api/assistant', '/api/auth/logout-others'):
        expect(guest.post(path, json={}), 403, f'blocks {path}')
    existing = client('admin')
    existing.cookies.set('hyma_session', old_cookie)
    expect(existing.post('/api/auth/logout'), 403, 'protects the pre-existing session cookie')

    customer = client('customer')
    customer_insert_start = len(observed)
    customer_login = login(customer, 7)
    customer_inserts = observed[customer_insert_start:]
    expect(customer_login, 200, 'approved customer login')
    verify(customer_login.json()['id'] == 7 and customer_login.json()['role'] == 'user', 'customer account and role')
    verify(customer.get('/api/auth/redirect-target').json() == {'path': '/danh-rieng-cho-ban'}, 'customer landing')
    verify(customer.get('/api/auth/redirect-target', params={'return_to': '/san-pham'}).json() == {'path': '/san-pham'},
           'customer storefront return URL')
    verify(customer.get('/api/auth/redirect-target', params={'return_to': '/quan-tri'}).json() == {'path': '/danh-rieng-cho-ban'},
           'customer admin return URL denied')
    expect(customer.get('/api/admin/products'), 403, 'customer admin API')
    expect(customer.get('/api/cart'), 500, 'read-only GET cannot create the missing cart')
    expect(login(client('customer'), 7), 403, 'second customer session blocked at HTTP')
    blocked_sql(session_insert, session_values, 'SESSION_INSERT_DUPLICATE')

    admin = client('admin')
    admin_insert_start = len(observed)
    admin_login = login(admin, 1)
    admin_inserts = observed[admin_insert_start:]
    expect(admin_login, 200, 'approved admin login')
    verify(admin_login.json()['id'] == 1 and admin_login.json()['role'] == 'admin', 'admin account and role')
    verify(admin.get('/api/auth/redirect-target').json() == {'path': '/quan-tri'}, 'admin landing')
    verify(admin.get('/api/auth/redirect-target', params={'return_to': '/quan-tri/san-pham'}).json()
           == {'path': '/quan-tri/san-pham'}, 'admin internal return URL')
    expect(admin.get('/api/admin/products'), 200, 'admin products API')
    expect(login(client('admin'), 1), 403, 'second admin session blocked at HTTP')

    with Session(fixture) as db:
        db.add(AssistantConversation(
            id='fixture-conversation', session_hash=guard.tokens['admin'], state={}, revision=1,
            expires_at=now() + timedelta(hours=1),
        ))
        db.commit()
    expect(admin.post('/api/auth/logout'), 500, 'cascade to a conversation blocked')
    verify(guard.faults[-1] == 'SESSION_DELETE_CASCADE_BLOCKED', 'cascade denial reason')
    with fixture.begin() as connection:
        verify(connection.execute(select(func.count()).select_from(AssistantConversation)).scalar_one() == 1,
               'conversation remains present')
        connection.execute(delete(AssistantConversation).where(AssistantConversation.id == 'fixture-conversation'))

    expect(admin.post('/api/auth/logout'), 200, 'revoke only the new admin session')
    expect(customer.post('/api/auth/logout'), 200, 'revoke only the new customer session')
    verify(
        guard.events == [('insert', 'customer'), ('insert', 'admin'), ('delete', 'admin'), ('delete', 'customer')],
        'exactly two allowed inserts and deletes',
    )
    verify(snapshot() == baseline, 'full fingerprint matches after logout, including the old session')
    verify(
        len(customer_inserts) == len(admin_inserts) == 1 and all(
            shape['correct_account'] and shape['valid_hash_format'] and shape['canonical_statement']
            and not shape['executemany'] and shape['keys'] == sorted(SESSION_COLUMNS)
            for shape in customer_inserts + admin_inserts
        ),
        'SQLAlchemy sends the six named binds for both approved HTTP logins',
    )
    print('AUTH_GUARD_FIXTURE ' + json.dumps({
        'checks': checks,
        'diagnostic_codes': sorted(set(guard.faults)),
        'approved_actions': guard.events,
        'insert_template': guard.insert_sql,
        'observed_shapes': observed,
        'snapshot_table_count': len(baseline),
    }, ensure_ascii=True))
    engine.dispose()
    fixture.dispose()


if __name__ == '__main__':
    run()
