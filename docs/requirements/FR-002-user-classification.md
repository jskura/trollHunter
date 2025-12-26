# FR-002: Klasyfikacja Użytkowników

> **Status**: Draft
> **Data**: 2024-12-24
> **Priorytet**: Wysoki
> **Faza**: MVP (Faza 2)

## Opis

System umożliwia klasyfikację użytkowników X/Twitter jako trolli, z różnymi poziomami pewności i źródłami klasyfikacji.

## Typy klasyfikacji

### Źródła klasyfikacji

| Źródło | Kod | Opis | Waga domyślna |
|--------|-----|------|---------------|
| Manual | `manual` | Ręczne oznaczenie przez użytkownika | 1.0 |
| Import | `import` | Import z zewnętrznej listy | 0.5-0.8 |
| Algorithm | `algorithm` | PageRank scoring | varies |
| Botometer | `botometer` | API Botometer | 0.7 |

### Stany klasyfikacji

```
┌─────────────┐    manual/import    ┌─────────────┐
│  Unknown    │ ─────────────────→  │  Suspected  │
│  (default)  │                     │             │
└─────────────┘                     └──────┬──────┘
                                          │
                                    confirm│
                                          ▼
                                   ┌─────────────┐
                ◄───────────────── │  Confirmed  │
               whitelist           │    Troll    │
                                   └─────────────┘
```

## Wymagania szczegółowe

### FR-002.1: Ręczna klasyfikacja

**Opis**: Użytkownik może oznaczyć dowolnego użytkownika jako trolla

**Acceptance Criteria**:
- [ ] Przycisk "Mark as Troll" przy profilu użytkownika
- [ ] Przycisk dostępny z poziomu:
  - Overlay na tweecie
  - Strony profilu użytkownika
  - Dashboard extension (przez username)
- [ ] Dialog z polem "Reason" (opcjonalne)
- [ ] Natychmiastowa aktualizacja badge'a

### FR-002.2: Model danych User

**Neo4j Node: User**

```cypher
CREATE (u:User {
    twitter_id: "12345",                    // Unikalny ID z X
    username: "suspicious_user",            // @handle
    display_name: "Suspicious User",        // Nazwa wyświetlana
    bio: "...",                             // Bio
    followers_count: 1234,                  // Liczba followerów
    following_count: 567,                   // Liczba followowanych
    account_created_at: datetime(),         // Data utworzenia konta
    profile_image_url: "https://...",       // Avatar URL

    // Scoring
    troll_score: 0.85,                      // 0.0 - 1.0
    troll_score_updated_at: datetime(),     // Kiedy ostatnio obliczono

    // Classification
    classification_status: "confirmed",     // unknown|suspected|confirmed
    is_confirmed_troll: true,               // Shorthand for status=confirmed
    classified_at: datetime(),              // Kiedy sklasyfikowano
    classified_by: "manual",                // manual|import|algorithm

    // Metadata
    first_seen_at: datetime(),              // Kiedy pierwszy raz widzieliśmy
    last_seen_at: datetime(),               // Ostatnia aktywność
    is_whitelisted: false                   // Czy na whitelist
})
```

### FR-002.3: Classification Node

**Neo4j Node: Classification**

```cypher
CREATE (c:Classification {
    id: randomUUID(),
    timestamp: datetime(),
    source: "manual",                       // manual|import|algorithm|botometer
    reason: "Spreads Russian propaganda",   // Powód (opcjonalny)
    evidence: ["link1", "link2"],           // Dowody (opcjonalne)
    confidence: 0.95,                       // Pewność 0-1
    classified_by_user: "local_user_id"     // Który użytkownik TrollHunter
})

// Relacja
MATCH (u:User {username: "suspicious_user"})
MATCH (c:Classification {id: "..."})
CREATE (u)-[:CLASSIFIED_AS {
    at: datetime(),
    is_active: true                         // false gdy whitelist
}]->(c)
```

### FR-002.4: Whitelist

**Opis**: Użytkownik może dodać osobę do whitelist (false positive)

**Acceptance Criteria**:
- [ ] Przycisk "Whitelist" przy oznaczonych użytkownikach
- [ ] Whitelist usuwa badge ale NIE usuwa danych z grafu
- [ ] Powód whitelist jest zapisywany
- [ ] Whitelisted user nie jest oznaczany przez algorytm
- [ ] Możliwość usunięcia z whitelist

### FR-002.5: Historia klasyfikacji

**Opis**: Każda zmiana klasyfikacji jest logowana

**Acceptance Criteria**:
- [ ] Każda klasyfikacja tworzy nowy node Classification
- [ ] Stare klasyfikacje mają `is_active: false`
- [ ] UI pokazuje historię: "Marked on X, Reason: Y"
- [ ] Export historii do JSON

## Przypadki użycia

### UC-1: Ręczne oznaczenie trolla

```
1. User widzi podejrzany tweet
2. Klika "Mark as Troll"
3. Wypełnia powód (opcjonalnie)
4. Klika "Confirm"
5. System:
   - Tworzy/aktualizuje User node
   - Tworzy Classification node
   - Tworzy relację CLASSIFIED_AS
   - Aktualizuje troll_score = 1.0
   - Wysyła do backendu
6. Badge pojawia się przy username
```

### UC-2: Import z listy

```
1. User importuje Twitter List
2. System parsuje listę memberów
3. Dla każdego membera:
   - Tworzy User node (jeśli nie istnieje)
   - Tworzy Classification (source="import")
   - troll_score = source_credibility
4. Trigger PageRank recalculation
```

### UC-3: Whitelist false positive

```
1. User widzi oznaczonego użytkownika
2. Rozpoznaje jako false positive
3. Klika "Whitelist"
4. Podaje powód
5. System:
   - Ustawia is_whitelisted = true
   - Ustawia classification is_active = false
   - Badge znika
   - User nie będzie oznaczany przez algorytm
```

## API Contract

### POST /api/users/classify

**Request**:
```json
{
  "twitter_id": "12345",
  "username": "suspicious_user",
  "classification": {
    "source": "manual",
    "reason": "Spreads propaganda",
    "evidence": ["https://example.com/screenshot"],
    "confidence": 0.95
  },
  "user_data": {
    "display_name": "Suspicious User",
    "bio": "...",
    "followers_count": 1234
  }
}
```

**Response** (201 Created):
```json
{
  "user_id": "12345",
  "classification_id": "uuid",
  "troll_score": 1.0,
  "status": "confirmed"
}
```

### PUT /api/users/{id}/whitelist

**Request**:
```json
{
  "reason": "False positive - satire account"
}
```

**Response** (200 OK):
```json
{
  "user_id": "12345",
  "is_whitelisted": true,
  "whitelisted_at": "2024-12-24T12:00:00Z"
}
```

### GET /api/users/{id}/history

**Response**:
```json
{
  "user_id": "12345",
  "username": "suspicious_user",
  "current_status": "confirmed",
  "current_score": 0.85,
  "history": [
    {
      "timestamp": "2024-12-24T12:00:00Z",
      "action": "classified",
      "source": "manual",
      "reason": "Spreads propaganda"
    },
    {
      "timestamp": "2024-12-20T10:00:00Z",
      "action": "imported",
      "source": "twitter_list",
      "list_name": "Russian Trolls"
    }
  ]
}
```

## UI Components

### Badge przy username

```
@suspicious_user 🔴  ← czerwony badge (confirmed troll)
@suspected_user 🟡   ← żółty badge (suspected, score > 0.5)
@normal_user         ← brak badge
@whitelisted_user ✓  ← zielony check (whitelisted)
```

### Tooltip on hover

```
┌────────────────────────────────┐
│ @suspicious_user               │
│ Troll Score: 0.85              │
│ Status: Confirmed              │
│ Source: Manual                 │
│ Reason: Spreads propaganda     │
│ Marked: 2024-12-24             │
│                                │
│ [View History] [Whitelist]    │
└────────────────────────────────┘
```

## Zależności

- **ADR-001**: Neo4j
- **ADR-004**: PageRank (wpływa na troll_score)
- **FR-001**: Tweet Selection (może triggerować klasyfikację)
- **FR-003**: Graph Scoring

## Metryki sukcesu

| Metryka | Target |
|---------|--------|
| Czas klasyfikacji | < 300ms |
| False positive rate | < 5% |
| Whitelist usage | tracking only |
