"""Which behaviour model powers Hybrid, its hyperparameters and the recency decay; stored as JSON in settings['model_config'].

The right configuration depends on the data, so two presets are offered (admin, Quản lý mô hình):
- 'original' (default): item-based CF + CLIP, recency gamma 0.7, no extra terms. Best on the shop's own (simulated) data.
- 'amazon': the best configuration on the real Amazon Fashion data, chosen on its validation split
  (docs/guides/real-data-experiment.md): RP3beta (alpha 0.5, beta 0), gamma 0.7, plus a next-product Markov term and a
  TF-IDF text term, each weighted 0.2. On the simulated demo interactions it scores lower (offline NDCG@10 0.079 vs 0.126):
  their order and the product descriptions carry no signal there, which is what those two terms exploit on real data.
"""
import json
from app.models import Setting
from .als import ALSRecommender
from .collaborative_filtering import CollaborativeFiltering, EASERecommender, RP3BetaRecommender

ENGINES = ['collaborative', 'als', 'ease', 'rp3beta']
DEFAULT = {'engine': 'collaborative', 'gamma': 0.7, 'markov_weight': 0.0, 'text_weight': 0.0,
           'als': {'factors': 4, 'regularization': 10.0, 'confidence': 1.0},
           'ease': {'regularization': 200.0},
           'rp3beta': {'alpha': 0.5, 'beta': 0.0}}
PRESETS = {'original': DEFAULT, 'amazon': {**DEFAULT, 'engine': 'rp3beta', 'markov_weight': 0.2, 'text_weight': 0.2}}

def get_config(db):
    setting = db.get(Setting, 'model_config')
    stored = json.loads(setting.value) if setting else {}
    return {key: ({**value, **stored.get(key, {})} if isinstance(value, dict) else stored.get(key, value)) for key, value in DEFAULT.items()}

def save_config(db, config):
    setting = db.get(Setting, 'model_config') or Setting(key='model_config')
    setting.value = json.dumps(config)
    db.add(setting); db.commit()
    return get_config(db)

def behaviour_model(config, method):
    """The behaviour model for a method: CF-only methods name their model, hybrid and clip use the configured engine."""
    name = method if method in ENGINES else config['engine']
    if name == 'als':
        return ALSRecommender(**config['als'])
    if name == 'ease':
        return EASERecommender(gamma=config['gamma'], **config['ease'])
    if name == 'rp3beta':
        return RP3BetaRecommender(gamma=config['gamma'], **config['rp3beta'])
    return CollaborativeFiltering(gamma=config['gamma'])
