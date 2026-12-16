"""Fail-closed SQL and HTTP guard for the two-account session smoke test."""

import re
from contextvars import ContextVar
from hashlib import sha256
from threading import RLock

from sqlalchemy import event
from sqlalchemy.sql import operators
from sqlalchemy.sql.dml import Delete, Insert
from sqlalchemy.sql.elements import BinaryExpression, BindParameter
from starlette.requests import HTTPConnection
from starlette.responses import JSONResponse

from app.models import Session as AuthSessionModel


ROLE_IDS = {'customer': 7, 'admin': 1}
TEST_POSTS = {'/api/auth/login': 'login', '/api/auth/logout': 'logout'}
PAGE_PATHS = {'/', '/tai-khoan', '/danh-rieng-cho-ban', '/quan-tri', '/quan-tri/san-pham'}
GET_API = {
    '/api/auth/me', '/api/auth/providers', '/api/auth/redirect-target', '/api/favorites',
    '/api/cart', '/api/categories', '/api/brands', '/api/notifications', '/api/site-content',
    '/api/store', '/api/products', '/api/admin/products', '/api/admin/overview',
    '/api/admin/dashboard', '/api/admin/orders/pending-count',
}
STATIC_PREFIXES = ('/static/dist/', '/static/css/', '/static/images/', '/static/fonts/', '/static/uploads/')
SESSION_COLUMNS = {'token_hash', 'user_id', 'expires_at', 'created_at', 'last_seen_at', 'user_agent'}
TOKEN_HASH_FORMAT = re.compile(r'[a-f0-9]{64}')
ACTIVE = ContextVar('hyma_approved_session_test', default=(None, None, None))
PENDING = 'hyma_session_test_pending'


class BlockedSQL(RuntimeError):
    """Carry a fixed diagnostic code only."""


class SessionGuard:
    def __init__(self, app, engine, marker, expected_endpoint, *, hold_on_fault=True):
        self.app = app
        self.marker = marker
        self.expected_endpoint = expected_endpoint
        self.hold_on_fault = hold_on_fault
        self.lock = RLock()
        self.tokens = {}
        self.revoked = set()
        self.faults = []
        self.events = []
        self.insert_sql = str(AuthSessionModel.__table__.insert().compile(dialect=engine.dialect))
        engine.hide_parameters = True
        event.listen(engine, 'connect', self.verify_connection)
        event.listen(engine, 'begin', self.prepare_transaction)
        event.listen(engine, 'before_cursor_execute', self.enforce_sql)
        event.listen(engine, 'commit', self.record_commit)
        event.listen(engine, 'rollback', self.discard_pending_event)

    def block(self, code):
        with self.lock:
            self.faults.append(code)
        raise BlockedSQL(code)

    def verify_connection(self, dbapi_connection, connection_record):
        with dbapi_connection.cursor() as cursor:
            cursor.execute("""
                SELECT current_database(), host(inet_server_addr()), inet_server_port(), current_schema(),
                       current_setting('default_transaction_read_only'), current_setting('transaction_read_only'),
                       (SELECT string_agg(version_num, ',' ORDER BY version_num) FROM public.alembic_version)
            """)
            current = cursor.fetchone()
        dbapi_connection.rollback()
        if current != self.expected_endpoint:
            self.block('DB_IDENTITY_OR_MODE_MISMATCH')

    def prepare_transaction(self, connection):
        action, role, _ = ACTIVE.get()
        if action in ('login', 'logout') and role in ROLE_IDS:
            with connection.connection.driver_connection.cursor() as cursor:
                cursor.execute('SET TRANSACTION READ WRITE')
                cursor.execute('SHOW transaction_read_only')
                if cursor.fetchone() != ('off',):
                    self.block('SESSION_TRANSACTION_MODE_MISMATCH')

    def enforce_sql(self, connection, cursor, statement, parameters, context, executemany):
        action, role, token_hash = ACTIVE.get()
        words = statement.lstrip().split(None, 1)
        if words and words[0].upper() == 'SELECT':
            if ' FOR UPDATE' in ' ' + ' '.join(statement.upper().split()) and action != 'login':
                self.block('UNAPPROVED_ROW_LOCK')
            return

        compiled = context.compiled
        operation = compiled.statement if compiled is not None else None
        table = getattr(operation, 'table', None)
        if table is not None and table.name == AuthSessionModel.__tablename__ and table.schema in (None, 'public'):
            if isinstance(operation, Insert) and action == 'login':
                self.allow_insert(connection, statement, parameters, executemany, role)
                return
            if isinstance(operation, Delete) and action == 'logout':
                self.allow_delete(connection, operation, parameters, executemany, role, token_hash)
                return
        self.block('UNAPPROVED_SQL')

    def allow_insert(self, connection, statement, parameters, executemany, role):
        if (executemany or not isinstance(parameters, dict) or set(parameters) != SESSION_COLUMNS
                or statement != self.insert_sql):
            self.block('SESSION_INSERT_COLUMNS_MISMATCH')
        if role not in ROLE_IDS or type(parameters['user_id']) is not int or parameters['user_id'] != ROLE_IDS[role]:
            self.block('SESSION_INSERT_ACCOUNT_MISMATCH')
        token_hash = parameters['token_hash']
        if not isinstance(token_hash, str) or TOKEN_HASH_FORMAT.fullmatch(token_hash) is None:
            self.block('SESSION_INSERT_TOKEN_HASH_FORMAT')
        with self.lock:
            if role in self.tokens:
                self.block('SESSION_INSERT_DUPLICATE')
            if self.hold_on_fault and self.faults:
                self.block('SESSION_INSERT_AFTER_FAULT')
            with connection.connection.driver_connection.cursor() as check:
                check.execute('SELECT 1 FROM public.sessions WHERE token_hash = %s', (token_hash,))
                if check.fetchone() is not None:
                    self.block('SESSION_INSERT_HASH_ALREADY_EXISTS')
            self.tokens[role] = token_hash
            connection.info[PENDING] = ('insert', role)

    def allow_delete(self, connection, operation, parameters, executemany, role, token_hash):
        condition = operation.whereclause
        if (
            executemany or not isinstance(parameters, dict) or token_hash is None
            or not isinstance(condition, BinaryExpression) or condition.operator is not operators.eq
            or getattr(condition.left, 'name', None) != 'token_hash'
            or getattr(getattr(condition.left, 'table', None), 'name', None) != AuthSessionModel.__tablename__
            or not isinstance(condition.right, BindParameter) or tuple(parameters.values()) != (token_hash,)
        ):
            self.block('SESSION_DELETE_PREDICATE_MISMATCH')
        with self.lock:
            if self.tokens.get(role) != token_hash or role in self.revoked:
                self.block('SESSION_DELETE_NOT_OWNED')
            with connection.connection.driver_connection.cursor() as check:
                check.execute("""
                    SELECT s.user_id, EXISTS (
                        SELECT 1 FROM public.assistant_conversations a WHERE a.session_hash = s.token_hash
                    )
                    FROM public.sessions s WHERE s.token_hash = %s
                """, (token_hash,))
                row = check.fetchone()
            if row is None or row[0] != ROLE_IDS.get(role):
                self.block('SESSION_DELETE_NOT_OWNED')
            if row[1]:
                self.block('SESSION_DELETE_CASCADE_BLOCKED')
            connection.info[PENDING] = ('delete', role)

    def record_commit(self, connection):
        item = connection.info.pop(PENDING, None)
        if item:
            with self.lock:
                action, role = item
                if action == 'delete':
                    self.revoked.add(role)
                self.events.append(item)

    def discard_pending_event(self, connection):
        connection.info.pop(PENDING, None)

    def permits_request(self, path, method, action, marker, role, token_hash):
        with self.lock:
            if marker != self.marker or role not in ROLE_IDS or (token_hash and self.tokens.get(role) != token_hash):
                return False
            if action == 'login':
                return token_hash is None and role not in self.tokens and not (self.hold_on_fault and self.faults)
            if action == 'logout':
                return token_hash is not None and role not in self.revoked
            return method == 'GET' and (path in PAGE_PATHS or path in GET_API or path.startswith(STATIC_PREFIXES))

    async def __call__(self, scope, receive, send):
        if scope['type'] != 'http':
            await self.app(scope, receive, send)
            return
        request = HTTPConnection(scope)
        path, method = request.url.path, scope['method']
        role = request.headers.get('x-hyma-auth-test-role')
        marker = request.headers.get('x-hyma-auth-test')
        cookie = request.cookies.get('hyma_session')
        token_hash = sha256(cookie.encode()).hexdigest() if cookie else None
        action = TEST_POSTS.get(path) if method == 'POST' else None
        if not self.permits_request(path, method, action, marker, role, token_hash):
            await JSONResponse({'detail': 'Yêu cầu ngoài phạm vi kiểm thử.'}, status_code=403)(scope, receive, send)
            return
        request_token = ACTIVE.set((action, role, token_hash))
        try:
            await self.app(scope, receive, send)
        finally:
            ACTIVE.reset(request_token)
