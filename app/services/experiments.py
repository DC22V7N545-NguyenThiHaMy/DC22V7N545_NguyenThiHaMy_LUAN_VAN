"""A/B test of recommendation methods and the online metrics read from rec_events.

Assignment is deterministic: sha256(experiment start + user or visitor id) decides the group, so a shopper keeps one group for
the whole run and restarting the experiment reshuffles everyone. Only the "Dành riêng cho bạn" slot takes part.
"""
import hashlib
import json
import math
from collections import defaultdict
from datetime import datetime, timedelta
from sqlalchemy import select
from app.models import Interaction, RecEvent, Setting, now
from app.repositories.interactions import public_rec_events, shopper_only

DEFAULT = {'enabled': False, 'a': 'hybrid', 'b': 'collaborative', 'started_at': None, 'stopped_at': None, 'name': '', 'hypothesis': ''}
# What the page states about the design; assign() below is the source of truth for the split and the unit.
DESIGN = {'unit': 'Tài khoản khi đã đăng nhập, mã trình duyệt khi là khách', 'split': '50 / 50 (băm SHA-256 của thời điểm bắt đầu + mã người dùng)',
          'slot': 'Trang "Dành riêng cho bạn" ở chế độ tự động', 'primary_metric': 'CTR (lượt nhấp / lượt hiển thị)',
          'guardrails': 'Tỉ lệ chuyển đổi sau nhấp (thêm giỏ hoặc mua trong 24 giờ), số lượt "Không quan tâm"',
          'stopping': 'Đọc kết quả khi mỗi nhóm có ≥ 30 người và ≥ 200 lượt hiển thị; kiểm định z hai tỉ lệ, mức 5%'}
EXPERIMENT_SLOT = 'for_you'
CONVERSION_WINDOW = timedelta(hours=24)

def get_experiment(db):
    setting = db.get(Setting, 'ab_test')
    return {**DEFAULT, **(json.loads(setting.value) if setting else {})}

def save_experiment(db, enabled, a, b, name='', hypothesis=''):
    current = get_experiment(db)
    # A new start time whenever the arms change or the test is switched on: results never mix two configurations.
    restart = enabled and (not current['enabled'] or (a, b) != (current['a'], current['b']))
    stopped = now().isoformat() if current['enabled'] and not enabled else (None if restart else current.get('stopped_at'))
    value = {'enabled': enabled, 'a': a, 'b': b, 'started_at': now().isoformat() if restart else current['started_at'], 'stopped_at': stopped,
             'name': name.strip(), 'hypothesis': hypothesis.strip()}
    setting = db.get(Setting, 'ab_test') or Setting(key='ab_test')
    setting.value = json.dumps(value)
    db.add(setting); db.commit()
    return value

def assign(experiment, user_id=None, visitor=None):
    key = f'u{user_id}' if user_id else f'v{visitor}' if visitor else None
    if not experiment['enabled'] or not key:
        return None
    digest = hashlib.sha256(f"{experiment['started_at']}:{key}".encode()).digest()
    return 'A' if digest[0] % 2 == 0 else 'B'

def resolve(db, user=None, visitor=None):
    """Method for the automatic "for you" slot: the arm of the shopper's group, or hybrid when no test runs."""
    experiment = get_experiment(db)
    group = assign(experiment, user.id if user else None, visitor)
    return (experiment['a'] if group == 'A' else experiment['b'] if group == 'B' else 'hybrid'), group

def two_proportion_test(c1, n1, c2, n2):
    """Two-sided z-test for a difference in click-through rate; None when either arm has no impressions."""
    if not n1 or not n2:
        return None
    pooled = (c1 + c2) / (n1 + n2)
    se = math.sqrt(pooled * (1 - pooled) * (1 / n1 + 1 / n2))
    if se == 0:
        return {'z': 0.0, 'p_value': 1.0}
    z = (c1 / n1 - c2 / n2) / se
    return {'z': round(z, 3), 'p_value': round(math.erfc(abs(z) / math.sqrt(2)), 4)}

def summarize(events, conversions):
    shown = [e for e in events if e.event in ('impression', 'click')]
    impressions = sum(e.event == 'impression' for e in shown)
    clicks = [e for e in shown if e.event == 'click']
    def followed(e, kinds):
        return e.user_id and any(e.created_at <= t <= e.created_at + CONVERSION_WINDOW and kind in kinds for t, kind in conversions.get((e.user_id, e.product_id), []))
    converted = sum(1 for e in clicks if followed(e, ('cart', 'purchase')))
    purchases = sum(1 for e in clicks if followed(e, ('purchase',)))
    return {'impressions': impressions, 'clicks': len(clicks), 'ctr': len(clicks) / impressions if impressions else 0.0,
            'conversions': converted, 'conversion_rate': converted / len(clicks) if clicks else 0.0, 'purchases': purchases,
            # visitors = distinct browsers (guests included), users = distinct signed-in accounts
            'visitors': len({e.visitor for e in shown}), 'users': len({e.user_id for e in shown if e.user_id}),
            'dismissals': sum(e.event == 'dismiss' for e in events)}

def online_metrics(db, days=30):
    since = now() - timedelta(days=days)
    events = list(db.scalars(public_rec_events(select(RecEvent).where(RecEvent.created_at >= since))))
    users = {e.user_id for e in events if e.user_id}
    conversions = defaultdict(list)
    if users:
        query = select(Interaction.user_id, Interaction.product_id, Interaction.created_at, Interaction.interaction_type).where(
            Interaction.user_id.in_(users), Interaction.interaction_type.in_(['cart', 'purchase']), Interaction.created_at >= since)
        for user_id, product_id, created, kind in db.execute(shopper_only(query)):
            conversions[(user_id, product_id)].append((created, kind))
    by_slot = defaultdict(list)
    for e in events:
        by_slot[(e.slot, e.method)].append(e)
    experiment = get_experiment(db)
    arms = None
    if experiment['started_at']:
        started = datetime.fromisoformat(experiment['started_at'])
        grouped = {'A': [], 'B': []}
        for e in events:
            if e.slot == EXPERIMENT_SLOT and e.experiment_group in grouped and e.created_at >= started:
                grouped[e.experiment_group].append(e)
        arms = {g: {**summarize(rows, conversions), 'method': experiment['a' if g == 'A' else 'b']} for g, rows in grouped.items()}
        arms['test'] = two_proportion_test(arms['A']['clicks'], arms['A']['impressions'], arms['B']['clicks'], arms['B']['impressions'])
    return {'days': days, 'experiment': experiment, 'design': DESIGN, 'arms': arms, 'total_events': len(events), 'simulated': any(e.simulated for e in events),
            'slots': sorted(({'slot': slot, 'method': method, **summarize(rows, conversions)} for (slot, method), rows in by_slot.items()),
                            key=lambda r: (r['slot'], -r['impressions']))}
