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

DEFAULT = {'enabled': False, 'a': 'hybrid', 'b': 'collaborative', 'started_at': None}
EXPERIMENT_SLOT = 'for_you'
CONVERSION_WINDOW = timedelta(hours=24)

def get_experiment(db):
    setting = db.get(Setting, 'ab_test')
    return {**DEFAULT, **(json.loads(setting.value) if setting else {})}

def save_experiment(db, enabled, a, b):
    current = get_experiment(db)
    # A new start time whenever the arms change or the test is switched on: results never mix two configurations.
    restart = enabled and (not current['enabled'] or (a, b) != (current['a'], current['b']))
    value = {'enabled': enabled, 'a': a, 'b': b, 'started_at': now().isoformat() if restart else current['started_at']}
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
    impressions = sum(e.event == 'impression' for e in events)
    clicks = [e for e in events if e.event == 'click']
    converted = sum(1 for e in clicks if e.user_id and any(e.created_at <= t <= e.created_at + CONVERSION_WINDOW for t in conversions.get((e.user_id, e.product_id), [])))
    return {'impressions': impressions, 'clicks': len(clicks), 'ctr': len(clicks) / impressions if impressions else 0.0,
            'conversions': converted, 'conversion_rate': converted / len(clicks) if clicks else 0.0, 'visitors': len({e.visitor for e in events})}

def online_metrics(db, days=30):
    since = now() - timedelta(days=days)
    events = list(db.scalars(select(RecEvent).where(RecEvent.created_at >= since)))
    users = {e.user_id for e in events if e.user_id}
    conversions = defaultdict(list)
    if users:
        for user_id, product_id, created in db.execute(select(Interaction.user_id, Interaction.product_id, Interaction.created_at).where(
                Interaction.user_id.in_(users), Interaction.interaction_type.in_(['cart', 'purchase']), Interaction.created_at >= since)):
            conversions[(user_id, product_id)].append(created)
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
    return {'days': days, 'experiment': experiment, 'arms': arms, 'total_events': len(events), 'simulated': any(e.simulated for e in events),
            'slots': sorted(({'slot': slot, 'method': method, **summarize(rows, conversions)} for (slot, method), rows in by_slot.items()),
                            key=lambda r: (r['slot'], -r['impressions']))}
