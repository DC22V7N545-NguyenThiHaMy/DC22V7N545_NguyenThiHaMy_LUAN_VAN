"""Which behaviour model powers Hybrid, its hyperparameters, the recency decay and the CLIP image/text fusion weight;
stored as JSON in settings['model_config'].

Hybrid is always collaborative filtering + CLIP (the thesis method); Markov and TF-IDF are optional extensions (weight 0).
The right configuration depends on the data, so presets are offered:
- 'original' (default): the thesis formula as written, item-based CF + CLIP with the image/text fusion 0.6/0.4.
- 'shop': CF + CLIP only, chosen on the validation split of the shop's session-based behaviour data
  (demo_data.expand_behaviour, 2026-11-09): ALS (4 factors, lambda 10) + CLIP with the thesis fusion 0.6 / 0.4, gamma 0.7.
  The 0.3 image weight that won that one validation split was no better over 5 generator seeds
  (scripts/robustness_check.py: 0.147 vs 0.148), so the thesis value is kept.
- 'amazon': the best configuration on the real Amazon Fashion data, chosen on its validation split
  (docs/guides/real-data-experiment.md): RP3beta (alpha 0.5, beta 0), gamma 0.7, plus a next-product Markov term and a
  TF-IDF text term, each weighted 0.2.
"""
import json
from app.models import Setting
from .als import ALSRecommender
from .collaborative_filtering import CollaborativeFiltering, EASERecommender, RP3BetaRecommender

ENGINES = ['collaborative', 'als', 'ease', 'rp3beta']
IMAGE_WEIGHT = 0.6     # the fusion stored as 'combined' in every embedding file (clip_encoder.generate_embeddings)
# cold_ramp: effective alpha = alpha * min(1, n / 5) for a user with n distinct products (the thesis rule); False keeps alpha fixed.
DEFAULT = {'engine': 'collaborative', 'gamma': 0.7, 'markov_weight': 0.0, 'text_weight': 0.0, 'image_weight': IMAGE_WEIGHT, 'cold_ramp': True,
           'als': {'factors': 4, 'regularization': 10.0, 'confidence': 1.0},
           'ease': {'regularization': 200.0},
           'rp3beta': {'alpha': 0.5, 'beta': 0.0}}
PRESETS = {'original': DEFAULT, 'shop': {**DEFAULT, 'engine': 'als'},
           'amazon': {**DEFAULT, 'engine': 'rp3beta', 'markov_weight': 0.2, 'text_weight': 0.2}}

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
