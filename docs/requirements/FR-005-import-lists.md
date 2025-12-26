# FR-005: Import Zewnętrznych List

> **Status**: Draft
> **Data**: 2024-12-24
> **Priorytet**: Średni
> **Faza**: Faza 4

## Opis

System umożliwia import list trolli z zewnętrznych źródeł: publicznych API (Botometer) oraz Twitter Lists.

## Źródła importu

### 1. Twitter Lists

Kurowane listy na X/Twitter, np.:
- `@conspirator0/disinfo-accounts`
- `@Tsjapansen/russian-trolls`
- Własne prywatne listy użytkownika

### 2. Botometer API

API od Indiana University, zwraca prawdopodobieństwo że konto jest botem.

## Wymagania szczegółowe

### FR-005.1: Import z Twitter List

**Workflow**:
1. User podaje URL listy w popup
2. Extension otwiera/nawiguje do strony listy
3. Content script parsuje członków listy
4. Dane wysyłane do backendu
5. Backend zapisuje w Neo4j z metadanymi źródła

**Acceptance Criteria**:
- [ ] Pole tekstowe na URL listy w popup
- [ ] Walidacja URL (musi być twitter.com/i/lists/...)
- [ ] Parsowanie strony members listy
- [ ] Pagination handling (listy > 100 członków)
- [ ] Progress indicator podczas importu
- [ ] Podsumowanie: "Imported X users, Y duplicates"

**UI w popup**:
```
┌─────────────────────────────────────────┐
│ Import from Twitter List                │
├─────────────────────────────────────────┤
│ List URL:                               │
│ ┌─────────────────────────────────────┐ │
│ │ https://twitter.com/i/lists/123... │ │
│ └─────────────────────────────────────┘ │
│                                         │
│ Source credibility: ████████░░ 80%      │
│                                         │
│ [Import List]                           │
│                                         │
│ ─────────────────────────────────────── │
│ Recent imports:                         │
│ • Russian Trolls (152 users) - 2h ago   │
│ • Disinfo Accounts (89 users) - 1d ago  │
└─────────────────────────────────────────┘
```

### FR-005.2: Import z Botometer API

**Workflow**:
1. User podaje username do sprawdzenia
2. Backend odpytuje Botometer API
3. Wynik (CAP score) zapisywany w Neo4j
4. Jeśli CAP > threshold, user oznaczany jako suspected

**Acceptance Criteria**:
- [ ] Pole na username w popup
- [ ] API key configuration w settings
- [ ] Rate limiting (200/day free tier)
- [ ] Cache wyników (7 dni)
- [ ] Threshold konfigurowalny (default 0.7)

**UI w popup**:
```
┌─────────────────────────────────────────┐
│ Check with Botometer                    │
├─────────────────────────────────────────┤
│ Username:                               │
│ ┌─────────────────────────────────────┐ │
│ │ @suspicious_account                 │ │
│ └─────────────────────────────────────┘ │
│                                         │
│ [Check Account]                         │
│                                         │
│ Result:                                 │
│ ┌─────────────────────────────────────┐ │
│ │ CAP Score: 0.87 (Likely Bot)        │ │
│ │ Fake Follower: 0.92                 │ │
│ │ Self-Declared: 0.12                 │ │
│ └─────────────────────────────────────┘ │
│                                         │
│ [Add to Troll List]                     │
└─────────────────────────────────────────┘
```

### FR-005.3: TrollList Node

**Model danych w Neo4j**:

```cypher
CREATE (list:TrollList {
    id: randomUUID(),
    source_type: "twitter_list",  // twitter_list | botometer | csv | manual
    source_name: "Russian Trolls by @conspirator0",
    source_url: "https://twitter.com/i/lists/123456789",
    imported_at: datetime(),
    imported_by: "local_user",
    user_count: 152,
    credibility_score: 0.8,
    description: "Curated list of known Russian troll accounts"
})
```

**Relacja IMPORTED_FROM**:

```cypher
MATCH (u:User {username: "troll_account"})
MATCH (list:TrollList {id: "..."})
CREATE (u)-[:IMPORTED_FROM {
    imported_at: datetime(),
    original_data: {
        // dane z momentu importu
        followers_count: 1234,
        botometer_cap: 0.87
    }
}]->(list)
```

### FR-005.4: Source Credibility

**Opis**: Każde źródło ma wagę zaufania

**Domyślne wartości**:
| Źródło | Credibility | Uzasadnienie |
|--------|-------------|--------------|
| Manual (własne) | 1.0 | Pełne zaufanie |
| Verified researcher list | 0.9 | Ekspert |
| Public curated list | 0.7 | Community |
| Botometer | 0.6 | Algorytm, może się mylić |
| Unknown source | 0.5 | Nieweryfikowane |

**Wpływ na scoring**:
```python
user.initial_troll_score = source.credibility_score * import_confidence
```

**Acceptance Criteria**:
- [ ] Slider do ustawienia credibility przy imporcie
- [ ] Domyślne wartości per source type
- [ ] Credibility wpływa na initial troll_score

### FR-005.5: Deduplikacja

**Opis**: System rozpoznaje duplikaty

**Logika**:
1. Sprawdź czy User z twitter_id już istnieje
2. Jeśli tak:
   - Dodaj nową relację IMPORTED_FROM (tracking źródeł)
   - Update metadanych jeśli nowsze
   - NIE nadpisuj manual classification
3. Jeśli nie:
   - Utwórz User node
   - Utwórz relację IMPORTED_FROM

**Acceptance Criteria**:
- [ ] Duplikaty są wykrywane po twitter_id
- [ ] Jeden user może mieć wiele IMPORTED_FROM
- [ ] Raport pokazuje liczbę duplikatów
- [ ] Manual classification ma priorytet

### FR-005.6: Import history

**Opis**: Historia wszystkich importów

**Acceptance Criteria**:
- [ ] Lista importów w popup
- [ ] Dla każdego importu: data, źródło, liczba userów
- [ ] Możliwość "undo" ostatniego importu (soft delete)
- [ ] Export historii do JSON

## API Contract

### POST /api/import/twitter-list

**Request**:
```json
{
  "users": [
    {"username": "troll1", "twitter_id": "12345"},
    {"username": "troll2", "twitter_id": "67890"}
  ],
  "source": {
    "type": "twitter_list",
    "name": "Russian Trolls",
    "url": "https://twitter.com/i/lists/123456",
    "credibility": 0.8
  }
}
```

**Response** (201 Created):
```json
{
  "import_id": "uuid",
  "total_users": 152,
  "new_users": 120,
  "duplicates": 32,
  "troll_list_id": "list-uuid"
}
```

### POST /api/import/botometer

**Request**:
```json
{
  "username": "suspicious_account"
}
```

**Response**:
```json
{
  "username": "suspicious_account",
  "twitter_id": "12345",
  "botometer_result": {
    "cap": 0.87,
    "display_scores": {
      "fake_follower": 0.92,
      "self_declared": 0.12,
      "astroturf": 0.45
    }
  },
  "added_to_trolls": true,
  "troll_score": 0.61  // cap * botometer_credibility
}
```

### GET /api/import/history

**Response**:
```json
{
  "imports": [
    {
      "id": "uuid1",
      "source_type": "twitter_list",
      "source_name": "Russian Trolls",
      "imported_at": "2024-12-24T12:00:00Z",
      "user_count": 152,
      "credibility": 0.8
    },
    {
      "id": "uuid2",
      "source_type": "botometer",
      "source_name": "Botometer Check",
      "imported_at": "2024-12-24T11:00:00Z",
      "user_count": 1,
      "credibility": 0.6
    }
  ]
}
```

### DELETE /api/import/{import_id}

**Response** (200 OK):
```json
{
  "import_id": "uuid",
  "users_removed": 120,
  "message": "Import reverted. 32 users kept (also from other sources)."
}
```

## Zależności

- **ADR-005**: Import sources decision
- **FR-002**: User Classification (affected by import)
- **FR-003**: PageRank (needs recalculation after import)

## Przypadki brzegowe

1. **Lista prywatna** → Error message, wymagane zalogowanie
2. **Lista pusta** → Warning, nie importuj
3. **API Botometer down** → Retry z exponential backoff
4. **Rate limit** → Queue i informacja dla usera
5. **Bardzo duża lista (>10k)** → Pagination, progress bar

## Metryki sukcesu

| Metryka | Target |
|---------|--------|
| Import time (100 users) | < 5s |
| Duplicate detection accuracy | 100% |
| Botometer API success rate | > 95% |
