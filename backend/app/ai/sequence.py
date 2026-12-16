import numpy as np

class TransitionModel:
    """What shoppers turn to next: a first-order Markov chain over each user's time-ordered products.

    T[a, b] counts how often b directly followed a in someone's history (repeats of the same product collapse to one step);
    the reverse direction is added with weight `symmetric`, then each row is normalised. A user is scored from the product
    they touched last, the setting that won on the real Amazon Fashion data (docs/guides/real-data-experiment.md).
    """
    def __init__(self, symmetric=0.5):
        self.symmetric = symmetric

    def fit(self, interactions, product_ids):
        self.product_ids = list(product_ids)
        self.index = {p: i for i, p in enumerate(self.product_ids)}
        n = len(self.product_ids)
        per_user = {}
        for row in interactions:
            if row.product_id in self.index:
                per_user.setdefault(row.user_id, []).append((row.created_at, row.id, self.index[row.product_id]))
        counts = np.zeros((n, n), dtype=np.float32)
        self.last = {}
        for user, events in per_user.items():
            events.sort()
            sequence = [i for _, _, i in events]
            sequence = [i for k, i in enumerate(sequence) if k == 0 or i != sequence[k - 1]]
            for a, b in zip(sequence, sequence[1:]):
                counts[a, b] += 1
            self.last[user] = sequence[-1]
        transitions = counts + self.symmetric * counts.T
        np.fill_diagonal(transitions, 0)
        self.transitions = transitions / np.maximum(transitions.sum(1, keepdims=True), 1e-9)
        return self

    def next_after(self, product_index):
        return self.transitions[product_index]

    def scores(self, user_id):
        if user_id not in self.last:
            return np.zeros(len(self.product_ids), dtype=np.float32)
        return self.transitions[self.last[user_id]].copy()

    def last_product(self, user_id):
        index = self.last.get(user_id)
        return None if index is None else self.product_ids[index]
