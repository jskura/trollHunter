# FR-003: Graph Scoring (PageRank)

> **Status**: Draft
> **Data**: 2024-12-24
> **Priorytet**: Wysoki
> **Faza**: Faza 5

## Opis

System wykorzystuje algorytm Personalized PageRank do obliczania "troll score" użytkowników na podstawie ich powiązań z potwierdzonymi trollami.

## Koncepcja

### Personalized PageRank

Standardowy PageRank mierzy "ważność" węzła w grafie. My używamy wariantu **Personalized PageRank**, gdzie:
- **Seed nodes** = potwierdzone trolle (is_confirmed_troll = true)
- **Score** = prawdopodobieństwo "dojścia" do trolla przez losowy spacer

### Intuicja

> "Jeśli regularnie retweetujesz i komentujesz pozytywnie treści trolli, sam zaczynasz wyglądać podejrzanie"

## Wymagania szczegółowe

### FR-003.1: Graf interakcji

**Struktura grafu**:
```
(User A) --[RETWEETS]--> (Tweet) <--[POSTED]-- (User B)
(User A) --[INTERACTS_WITH {weight, type}]--> (User B)
```

**Typy relacji i wagi**:
| Relacja | Waga bazowa | Opis |
|---------|-------------|------|
| RETWEETS | 1.0 | Pełne podanie dalej |
| QUOTES | 0.7 | Cytat (może być krytyczny) |
| REPLIES_TO | 0.5 | Odpowiedź (może być krytyczna) |
| LIKES | 0.2 | Słaby sygnał |
| FOLLOWS | 0.3 | Śledzenie |

### FR-003.2: Time Decay

**Opis**: Stare interakcje mają mniejszą wagę

**Formula**:
```python
effective_weight = base_weight * exp(-lambda * days_since_interaction)
# lambda = 0.01 → po 100 dniach waga ~37%
# lambda = 0.02 → po 100 dniach waga ~14%
```

**Acceptance Criteria**:
- [ ] Każda krawędź ma timestamp
- [ ] Decay jest aplikowany przy eksporcie do NetworkX
- [ ] Lambda jest konfigurowalna

### FR-003.3: PageRank Calculation

**Acceptance Criteria**:
- [ ] Używa NetworkX `pagerank()` z personalization
- [ ] Seed nodes = wszystkie User z is_confirmed_troll=true
- [ ] Damping factor = 0.85 (default)
- [ ] Max iterations = 100
- [ ] Convergence threshold = 1e-6
- [ ] Wynik zapisywany w User.troll_score

**Pseudokod**:
```python
def calculate_scores():
    # 1. Export grafu z Neo4j
    graph = export_interaction_graph()

    # 2. Przygotuj seed nodes
    seeds = get_confirmed_trolls()
    personalization = {node: 1.0 if node in seeds else 0.0 for node in graph.nodes}
    normalize(personalization)

    # 3. Oblicz PageRank
    scores = nx.pagerank(
        graph,
        alpha=0.85,
        personalization=personalization,
        weight='weight'
    )

    # 4. Zapisz wyniki
    for user_id, score in scores.items():
        update_user_score(user_id, score)
```

### FR-003.4: Batch Processing

**Opis**: PageRank jest obliczany w batch, nie real-time

**Schedule**:
- **Przy starcie backendu** - pełne przeliczenie
- **Co godzinę** - scheduled job
- **On-demand** - API endpoint `/api/scoring/recalculate`

**Acceptance Criteria**:
- [ ] Job nie blokuje API
- [ ] Progress jest logowany
- [ ] Failure nie crashuje backendu
- [ ] Last calculation timestamp w `/api/health`

### FR-003.5: Incremental Updates (future)

**Opis**: Optymalizacja - tylko przeliczaj affected subgraph

**Trigger**: Gdy nowy user jest oznaczony jako troll

**Scope**: 2-3 hopy od nowego seed node

*Uwaga: Faza 2 optymalizacja, nie MVP*

### FR-003.6: Minimum Interaction Threshold

**Opis**: Użytkownik bez interakcji z trollami ma score = 0

**Acceptance Criteria**:
- [ ] Minimum 3 interakcje z trollami by mieć score > 0
- [ ] Konfigurowalne przez settings
- [ ] Zapobiega false positives dla przypadkowych like'ów

## Algorytm szczegółowo

### Export z Neo4j do NetworkX

```cypher
// Eksport krawędzi interakcji
MATCH (a:User)-[r:INTERACTS_WITH]->(b:User)
RETURN a.twitter_id AS source,
       b.twitter_id AS target,
       r.weight AS weight,
       r.type AS type,
       r.timestamp AS timestamp
```

### Aplikacja time decay

```python
def apply_time_decay(edges: list, lambda_: float = 0.01) -> list:
    now = datetime.now()
    for edge in edges:
        days = (now - edge['timestamp']).days
        edge['effective_weight'] = edge['weight'] * math.exp(-lambda_ * days)
    return edges
```

### Normalizacja personalization vector

```python
def normalize(personalization: dict) -> dict:
    total = sum(personalization.values())
    if total == 0:
        # Brak seed nodes - wszystkie równe
        return {k: 1.0/len(personalization) for k in personalization}
    return {k: v/total for k, v in personalization.items()}
```

## Konfiguracja

```python
# backend/src/scoring/config.py
SCORING_CONFIG = {
    # PageRank params
    'damping_factor': 0.85,
    'max_iterations': 100,
    'convergence_threshold': 1e-6,

    # Edge weights
    'weights': {
        'RETWEET': 1.0,
        'QUOTE': 0.7,
        'REPLY': 0.5,
        'LIKE': 0.2,
        'FOLLOW': 0.3,
    },

    # Time decay
    'time_decay_lambda': 0.01,
    'time_decay_enabled': True,

    # Thresholds
    'min_interactions_for_score': 3,
    'suspected_threshold': 0.3,   # score > 0.3 = suspected
    'confirmed_threshold': 0.7,   # score > 0.7 = auto-confirm? (disabled by default)

    # Scheduling
    'recalculate_interval_hours': 1,
}
```

## API Contract

### POST /api/scoring/recalculate

**Request**: (empty body, or optional filters)
```json
{
  "scope": "full" | "incremental",
  "seed_user_id": "12345"  // tylko dla incremental
}
```

**Response** (202 Accepted):
```json
{
  "job_id": "uuid",
  "status": "started",
  "estimated_users": 15000,
  "started_at": "2024-12-24T12:00:00Z"
}
```

### GET /api/scoring/status

**Response**:
```json
{
  "last_calculation": "2024-12-24T11:00:00Z",
  "next_scheduled": "2024-12-24T12:00:00Z",
  "users_scored": 15234,
  "seed_trolls_count": 456,
  "average_score": 0.12,
  "score_distribution": {
    "0.0-0.1": 12000,
    "0.1-0.3": 2500,
    "0.3-0.5": 500,
    "0.5-0.7": 150,
    "0.7-1.0": 84
  }
}
```

### GET /api/users/{id}/score-explanation

**Response**:
```json
{
  "user_id": "12345",
  "username": "suspect_user",
  "troll_score": 0.65,
  "explanation": {
    "direct_interactions_with_trolls": 12,
    "indirect_connections": 45,
    "top_troll_connections": [
      {"username": "known_troll_1", "interactions": 8, "weight": 0.3},
      {"username": "known_troll_2", "interactions": 4, "weight": 0.15}
    ],
    "score_breakdown": {
      "from_retweets": 0.35,
      "from_replies": 0.20,
      "from_follows": 0.10
    }
  }
}
```

## Zależności

- **ADR-001**: Neo4j (źródło danych)
- **ADR-002**: Python + FastAPI (NetworkX)
- **ADR-004**: PageRank algorithm details
- **FR-002**: User Classification (seed nodes)

## Metryki sukcesu

| Metryka | Target |
|---------|--------|
| Czas pełnego przeliczenia (10k users) | < 30s |
| Czas incremental update | < 5s |
| Pamięć użyta przez graf | < 500MB |
| Precision (vs manual labels) | > 85% |
| Recall (vs known lists) | > 70% |

## Ryzyka

| Ryzyko | Mitygacja |
|--------|-----------|
| False positives | Min threshold, human review |
| Slow calculation | Batch processing, caching |
| Memory issues | Pagination, graph partitioning |
| Stale scores | Scheduled recalculation |
