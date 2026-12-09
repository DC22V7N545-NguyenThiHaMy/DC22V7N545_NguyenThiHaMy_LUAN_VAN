import numpy as np
from scipy.sparse import csr_matrix, diags

class CollaborativeFiltering:
    """Item-based implicit CF. Repeated user/item/action events are capped per UTC day.

    gamma < 1 weights a user's history by recency: the n-th most recent product counts gamma**n (session-aware scoring).
    Subclasses only replace the item-item matrix in `similarity`; profile, recency and scoring are shared.
    """
    def __init__(self, gamma=1.0):
        self.gamma = gamma

    def fit(self, interactions, product_ids):
        self.product_ids = list(product_ids)
        self.item_index = {p: i for i, p in enumerate(self.product_ids)}
        self.user_ids = sorted({r.user_id for r in interactions})
        self.user_index = {u: i for i, u in enumerate(self.user_ids)}
        dedup, latest = {}, {}
        for row in interactions:
            if row.product_id not in self.item_index:
                continue
            key = (row.user_id, row.product_id, row.interaction_type, row.created_at.date())
            dedup[key] = max(dedup.get(key, 0), row.interaction_weight)
            pair = (row.user_id, row.product_id)
            latest[pair] = max(latest.get(pair, row.created_at), row.created_at)
        rows, cols, values = [], [], []
        for (user, product, _, _), weight in dedup.items():
            rows.append(self.user_index[user]); cols.append(self.item_index[product]); values.append(weight)
        self.matrix = csr_matrix((values, (rows, cols)), shape=(len(self.user_ids), len(self.product_ids)), dtype=np.float32)
        # Recency rank of every (user, product): 0 = the product the user touched last.
        by_user = {}
        for (user, product), when in latest.items():
            by_user.setdefault(user, []).append((when, product))
        self.recency = {}
        for user, events in by_user.items():
            events.sort(key=lambda e: e[0], reverse=True)
            self.recency[user] = {self.item_index[p]: rank for rank, (_, p) in enumerate(events)}
        self.similarity = self.item_similarity() if rows else np.zeros((len(product_ids), len(product_ids)), dtype=np.float32)
        np.fill_diagonal(self.similarity, 0)
        self.popularity = np.asarray(self.matrix.sum(axis=0)).ravel()
        return self

    def item_similarity(self):
        from sklearn.metrics.pairwise import cosine_similarity  # sklearn takes seconds to import: only when a model is fitted
        return cosine_similarity(self.matrix.T, dense_output=True)

    def profile(self, user_id):
        """The user's interaction weights, decayed by recency when gamma < 1."""
        if user_id not in self.user_index:
            return np.zeros(len(self.product_ids), dtype=np.float32)
        profile = self.matrix.getrow(self.user_index[user_id]).toarray().ravel()
        if self.gamma != 1.0:
            for col, rank in self.recency.get(user_id, {}).items():
                profile[col] *= self.gamma ** rank
        return profile

    def scores(self, user_id):
        profile = self.profile(user_id)
        numerator = profile @ self.similarity
        # Normalize by profile weight, preserving similarity strength for implicit feedback.
        # A per-item similarity denominator would make every candidate tie for a one-item user.
        denominator = float(profile.sum())
        return numerator / denominator if denominator > 0 else np.zeros_like(numerator)

class EASERecommender(CollaborativeFiltering):
    """EASE^R (Steck, WWW 2019): closed-form item-item regression B = I - P / diag(P), P = (XᵀX + λI)⁻¹, zero diagonal."""
    def __init__(self, regularization=200.0, gamma=1.0):
        super().__init__(gamma)
        self.regularization = regularization

    def item_similarity(self):
        gram = (self.matrix.T @ self.matrix).toarray().astype(np.float64)
        gram[np.diag_indices_from(gram)] += self.regularization
        inverse = np.linalg.inv(gram)
        weights = -inverse / np.diag(inverse)[None, :]
        return weights.astype(np.float32)

class RP3BetaRecommender(CollaborativeFiltering):
    """RP3β (Paudel et al., 2017): three-step random walk user→item→user→item, divided by item popularity^β."""
    def __init__(self, alpha=0.5, beta=0.0, gamma=1.0):
        super().__init__(gamma)
        self.alpha, self.beta = alpha, beta

    def item_similarity(self):
        binary = (self.matrix > 0).astype(np.float32)
        user_degree = np.asarray(binary.sum(axis=1)).ravel()
        item_degree = np.asarray(binary.sum(axis=0)).ravel()
        user_to_item = (diags(1 / np.maximum(user_degree, 1)) @ binary).tocsr().power(self.alpha)
        item_to_user = (diags(1 / np.maximum(item_degree, 1)) @ binary.T).tocsr().power(self.alpha)
        walk = (item_to_user @ user_to_item).toarray().astype(np.float32)
        return walk / (np.where(item_degree > 0, item_degree, 1)[None, :] ** self.beta)
