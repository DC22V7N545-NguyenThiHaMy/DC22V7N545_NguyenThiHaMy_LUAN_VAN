"""Diversification of a ranked list by Maximal Marginal Relevance (Carbonell & Goldstein, 1998).

Each next pick maximises  λ · rel(i) − (1 − λ) · max_{j ∈ picked} sim(i, j),  where rel is the item's score min–max scaled
within the candidate pool and sim the cosine of the CLIP vectors (already L2-normalised). λ = 1 is the plain ranking;
smaller λ trades a little relevance for looks that differ from what is already on the list. An item without a vector
counts as unlike every other one (similarity 0), so it is never pushed down for lack of data.
"""
import numpy as np

POOL = 40   # candidates re-ranked: the head of the list, where near-duplicates are visible and relevance is still meaningful


def mmr(candidates, relevance, vectors, k, lam):
    """Re-order `candidates` (ids, best first) and return the first k. `relevance` maps id -> score, `vectors` id -> unit vector."""
    candidates = list(dict.fromkeys(candidates))
    if lam >= 1 or len(candidates) <= 1 or k <= 1:
        return candidates[:k]
    rel = np.array([float(relevance[c]) for c in candidates], dtype=np.float64)
    low, high = rel.min(), rel.max()
    rel = (rel - low) / (high - low) if high > low else np.ones_like(rel)
    dim = len(next(iter(vectors.values()))) if vectors else 0
    matrix = np.array([vectors[c] if c in vectors else np.zeros(dim) for c in candidates], dtype=np.float64) if dim else None
    sims = matrix @ matrix.T if matrix is not None else np.zeros((len(candidates), len(candidates)))
    picked, closest = [], np.full(len(candidates), 0.0)
    remaining = list(range(len(candidates)))
    while remaining and len(picked) < k:
        # Ties keep the original order (the lower position wins), so the result is stable.
        best = max(remaining, key=lambda i: (lam * rel[i] - (1 - lam) * (closest[i] if picked else 0.0), -i))
        picked.append(best)
        remaining.remove(best)
        closest = np.maximum(closest, sims[best]) if picked[:-1] else sims[best].copy()
    return [candidates[i] for i in picked]
