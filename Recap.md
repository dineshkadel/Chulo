# Chulo: 4-Pillar Recommendation Engine

## Architectural Review

The 4-pillar design follows the **Two-Stage Recommendation Pipeline** (Retrieval & Filtering → Scoring & Ranking) used by production platforms such as DoorDash, Uber Eats, and Deliveroo.

Below is a review of each pillar, with key mathematical nuances, edge cases, and concrete recommendations.

---

## Pillar 1: Matrix Factorization for Implicit Taste (Orders)

**Evaluation:** Strong, with one key mathematical correction.

### The implicit feedback reality

Standard SVD (such as Funk-SVD from the Netflix Prize) was formulated for **explicit ratings** (1 to 5 stars) where missing values are treated as unknown.

Orders are **implicit feedback** (counts: 0, 1, 2, …, N). A user with 0 orders at a restaurant does not mean they dislike it. They may simply not know about it, or it may be too far away.

### Recommended algorithm

**Implicit ALS** (Hu, Koren, Volinsky) or **Weighted Matrix Factorization (WMF)**:

- Preference: `p_ui = 1` if `orders_ui > 0`, else `0`
- Confidence: `c_ui = 1 + α · orders_ui` (with α ≈ 40)

Loss function:

```
L = Σ_(u,i) c_ui · (p_ui − x_uᵀ y_i)²  +  λ · ( Σ_u ‖x_u‖² + Σ_i ‖y_i‖² )
```

### Why Python is ideal here

- Libraries such as `implicit` (C++/Cython-accelerated iALS/BPR) or vectorized PyTorch/NumPy are available.
- It allows quick experimentation, parameter tuning (`k` latent factors, regularization `λ`), and cross-validation.

---

## Pillar 2: Distance and Context for Delivery (Candidate Generation)

**Evaluation:** Essential. This must be evaluated first (funnel stage 1).

### Filter before scoring

Never run matrix factorization across the whole catalog. With 500 restaurants, only about 20 to 50 are within a serviceable radius (R ≤ 7 km or 10 km) and currently accepting orders.

### Haversine distance

- Use it as a **hard gate**: `dist(u, r) ≤ R_max`
- Exclude inactive or permanently closed restaurants.

### Proximity decay function

Distance perception is non-linear. 1 km vs 2 km makes little difference, whereas 6 km vs 8 km is significant. Instead of a linear penalty, use an exponential or Gaussian-style decay:

```
proximity_score(d) = exp(−d / d0)
        or
proximity_score(d) = 1 / (1 + (d / d0)²)
```

where `d0 ≈ 3.0 km` is the half-decay distance.

### Contextual features

| Context | Details |
|---|---|
| Time of day / meal window | Breakfast (07:00–10:30), Lunch (11:30–14:30), Snack/Tea (15:00–17:30), Dinner (18:30–22:00) |
| Store status | Penalize or filter closed restaurants (or push them to the end of the feed) |

---

## Pillar 3: Cold-Start Fallback Strategy

**Evaluation:** Critical for day-1 usability.

Collaborative filtering fails when either the user or the item has zero interaction history.

```
                  ┌──────────────────────┐
                  │ Recommendation Query │
                  └──────────┬───────────┘=
                             │
            ┌────────────────┴────────────────┐
            ▼                                 ▼
      [New / Guest User]             [Returning User (≥ 3 orders)]
            │                                 │
   • Proximity decay                 • Personalized Implicit ALS
   • Popularity (order volume)       • Proximity decay
   • Global average rating           • Cuisine affinity matching
   • Onboarding cuisine tags         • Price tier compatibility
```

### Cold user (anonymous or fewer than 3 orders)

- Blend geographic proximity (**40%**) + local area popularity (**35%**) + high rating (**25%**).
- If onboarding preferences are set (for example "Nepali", "Bakery", "Biryani"), apply a cuisine filter or bonus.

### Cold restaurant (new partner, 0 orders)

- **Content-based similarity:** vectorize restaurant attributes (`cuisine_types`, `dietary_tags`, `price_tier`) using TF-IDF or cosine similarity against top-performing existing restaurants.
- **Exploration boost (multi-armed bandit):** give new restaurants a short-term temporary exposure boost (first 14 days) so they can collect impressions and initial orders.

---

## Pillar 4: Final Ranking Score and Normalization

**Evaluation:** Great simplicity, but watch out for the "scale mismatch" trap.

If you compute:

```
score = w1 · affinity + w2 · proximity + w3 · rating + w4 · price
```

the features live on different scales:

| Feature | Range |
|---|---|
| `affinity` | [−1, 1] or [0, ∞) |
| `proximity` | [0, 1] |
| `rating` | [1.0, 5.0] |
| `price_tier` | {1, 2, 3, 4} |

Without calibration, whichever feature has the widest variance dominates the ranking.

### Solution: normalize every sub-score to [0, 1]

```
S_affinity  = sigmoid(x_uᵀ y_i)                          ∈ [0, 1]
S_proximity = exp(−d / 3.0)                               ∈ [0, 1]
S_rating    = (Rating − 1.0) / 4.0                        ∈ [0, 1]   (with Bayesian smoothing for low review counts)
S_price     = 1.0 − |user_pref_tier − rest_tier| / 3.0    ∈ [0, 1]
```

### Recommended default weights

```
Final Score = 0.35 · S_affinity
            + 0.30 · S_proximity
            + 0.20 · S_rating
            + 0.15 · S_price
```

---

## Proposed Python System Architecture

```
Chulo/
├── ml/
│   ├── config.py             # Hyperparameters, weights, radius thresholds
│   ├── dataset.py            # Extracts orders & restaurants from PostgreSQL
│   ├── model.py              # Implicit ALS matrix factorization model
│   ├── train.py              # Train/validation split, model training & export
│   ├── evaluate.py           # Precision@K, Recall@K, MAP, NDCG evaluation
│   ├── hybrid_ranker.py      # Hard filtering (Haversine) + normalized multi-factor scorer
│   └── serve.py              # FastAPI microservice (or export weights for Go backend)
```

---

## Evaluation Metrics

| Metric | What it measures |
|---|---|
| **Precision@K / Recall@K** (K = 5, 10) | Of the top K recommended restaurants, how many did the user actually order from in the test period |
| **NDCG@10** | Whether relevant restaurants appear near the top of the feed |
| **Coverage and Novelty** | Ensures the system doesn't only recommend the top 2 famous momo shops to everyone |

---

## Implementation Status: Python Training and Evaluation Pipeline

The pipeline was built in `ml/`, at the same level as the `frontend` and `backend` folders, and has been tested and verified.

### Completed work in `ml/`

**Mathematical model**
- Vectorized Implicit Alternating Least Squares (iALS) with confidence weighting (`c_ui = 1 + α · r_ui`)
- Calibrated sigmoid affinity scores
- Full model serialization

**Context and proximity filtering**
- Hard Haversine radius filter (R ≤ 8 km)
- Open/closed operational check
- Exponential distance decay
- Bayesian rating shrinkage

**Multi-factor hybrid ranking**
- Configurable weighted blend:

  ```
  Score = w1 · Affinity + w2 · Proximity + w3 · Rating + w4 · PriceMatch
  ```

- Cold-start fallbacks for new users and new restaurants

### Evaluation and verification

- `python ml/test_pipeline.py`: **10/10 unit tests passing** (Haversine distance, monotonic decay, Bayesian smoothing, matrix convergence, serialization, radius cutoff, cold-user fallback)
- `python ml/train.py`: evaluated **300 test users**, generating artifacts in `ml/artifacts/`

| Metric | Result |
|---|---|
| HitRate@10 | 40.0% |
| NDCG@10 | 0.222 |
| Recall@10 | 25.06% |

- `python ml/serve.py`: standalone CLI inference runner for real-time recommendations

---

## Suggested Next Steps

### 1. Serve via microservice / backend integration

- Create a lightweight FastAPI/HTTP service in `ml/` (for example on port 8000), **or** have the Go backend query `ml/serve.py` or load the factor arrays directly.
- Wire a new endpoint `GET /api/v1/recommendations` in the Go backend.

### 2. Frontend home feed integration

- Connect the recommendation feed into `HomePage.tsx` / `ExplorePage.tsx` with user coordinates.
- Display personalized recommendation chips such as "Close to you" and "Matches your taste".

### 3. Database data ingestion

- Add a script in `ml/` to pull real order records and restaurant coordinates directly from PostgreSQL for production training.