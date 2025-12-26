# FR-001: Selekcja i Oznaczanie Tweetów

> **Status**: Draft
> **Data**: 2024-12-24
> **Priorytet**: Wysoki
> **Faza**: MVP (Faza 2)

## Opis

System umożliwia użytkownikowi oznaczanie tweetów jako "podejrzane" bezpośrednio z interfejsu X/Twitter.

## Wymagania szczegółowe

### FR-001.1: Przycisk oznaczania tweeta

**Opis**: Każdy tweet na stronie X/Twitter ma dodatkowy przycisk "Flag" / "Oznacz"

**Acceptance Criteria**:
- [ ] Przycisk widoczny przy każdym tweecie w timeline
- [ ] Przycisk widoczny przy pojedynczym tweecie (strona tweeta)
- [ ] Przycisk NIE pojawia się przy własnych tweetach użytkownika
- [ ] Ikona: flaga lub znak ostrzegawczy
- [ ] Hover: tooltip "Mark as suspicious / Oznacz jako podejrzany"

**Mockup**:
```
┌─────────────────────────────────────────────────────────────┐
│ @suspicious_user · 2h                                       │
│ "Propaganda content here..."                                │
│                                                             │
│ 💬 12    🔁 45    ❤️ 89    📊    📤    [🚩]  ← nasz przycisk │
└─────────────────────────────────────────────────────────────┘
```

### FR-001.2: Dialog oznaczania

**Opis**: Po kliknięciu przycisku pojawia się dialog z opcjami

**Acceptance Criteria**:
- [ ] Dialog pojawia się obok tweeta (nie modal pełnoekranowy)
- [ ] Opcje:
  - "Mark tweet only" - tylko ten tweet
  - "Mark user as troll" - oznacz autora
  - "Cancel" - anuluj
- [ ] Opcjonalne pole: "Reason / Powód" (textarea)
- [ ] Opcjonalne checkbox: "Add evidence" z możliwością dodania notatki

**Mockup**:
```
┌───────────────────────────────┐
│ Mark as suspicious            │
├───────────────────────────────┤
│ ○ This tweet only            │
│ ● This user (@suspicious)    │
│                              │
│ Reason (optional):           │
│ ┌───────────────────────────┐│
│ │ Spreads disinformation    ││
│ │ about...                  ││
│ └───────────────────────────┘│
│                              │
│ [Cancel]  [Mark as Troll]   │
└───────────────────────────────┘
```

### FR-001.3: Zbieranie metadanych tweeta

**Opis**: Przy oznaczaniu system automatycznie zbiera metadane

**Dane do zebrania**:
| Pole | Źródło | Wymagane |
|------|--------|----------|
| tweet_id | DOM: `data-tweet-id` lub URL | Tak |
| author_username | DOM: parsowanie | Tak |
| author_id | DOM/inferencja | Jeśli dostępne |
| content | DOM: tekst tweeta | Tak |
| created_at | DOM: element `<time>` | Tak |
| likes_count | DOM: przycisk like | Tak |
| retweets_count | DOM: przycisk RT | Tak |
| replies_count | DOM: przycisk reply | Tak |
| is_retweet | DOM: sprawdzenie | Tak |
| original_author | DOM: jeśli RT | Jeśli RT |
| language | Inferencja/DOM | Opcjonalne |

**Acceptance Criteria**:
- [ ] Wszystkie wymagane pola są zbierane
- [ ] Brakujące pola nie blokują oznaczenia
- [ ] Dane wysyłane do backendu w formacie JSON

### FR-001.4: Persystencja oznaczenia

**Opis**: Oznaczenie jest zapisywane w Neo4j

**Acceptance Criteria**:
- [ ] Tweet jest tworzony jako node `Tweet` w Neo4j
- [ ] User jest tworzony jako node `User` (jeśli nie istnieje)
- [ ] Tworzona jest relacja `(User)-[:POSTED]->(Tweet)`
- [ ] Tworzony jest node `Classification` z metadanymi oznaczenia
- [ ] Relacja `(User)-[:CLASSIFIED_AS]->(Classification)`
- [ ] Classification zawiera: timestamp, reason, evidence, source="manual"

### FR-001.5: Feedback wizualny

**Opis**: Po oznaczeniu użytkownik widzi potwierdzenie

**Acceptance Criteria**:
- [ ] Toast/notification "User marked as troll" / "Tweet flagged"
- [ ] Przycisk zmienia stan na "Marked" (disabled lub inna ikona)
- [ ] Badge przy username autora pojawia się natychmiast

## Przypadki brzegowe

1. **Tweet usunięty podczas oznaczania** → Graceful error, zapisz co mamy
2. **Offline** → Queue operacji, sync gdy online
3. **Backend niedostępny** → Local storage jako cache, retry
4. **Podwójne oznaczenie** → Idempotent, update timestamp

## Zależności

- **ADR-003**: DOM Scraping
- **FR-002**: User Classification (powiązane)
- **Backend API**: POST `/api/tweets/flag`, POST `/api/users/classify`

## Testy akceptacyjne

```gherkin
Feature: Tweet flagging
  As a user
  I want to flag suspicious tweets
  So that I can track troll activity

  Scenario: Flag a tweet
    Given I am on X/Twitter timeline
    And I see a tweet from @suspicious_user
    When I click the flag button on that tweet
    And I select "Mark user as troll"
    And I enter reason "Spreads Russian propaganda"
    And I click "Mark as Troll"
    Then I see a success notification
    And the user @suspicious_user has a troll badge
    And the data is saved in Neo4j

  Scenario: Flag while offline
    Given I am offline
    When I flag a tweet
    Then the flag is queued locally
    And when I go online, it syncs to backend
```

## API Contract

### POST /api/tweets/flag

**Request**:
```json
{
  "tweet_id": "1234567890",
  "author_username": "suspicious_user",
  "content": "Tweet content...",
  "created_at": "2024-12-24T12:00:00Z",
  "stats": {
    "likes": 89,
    "retweets": 45,
    "replies": 12
  },
  "classification": {
    "type": "tweet_flag",
    "reason": "Spreads disinformation",
    "evidence": "Links to known propaganda site"
  }
}
```

**Response** (201 Created):
```json
{
  "tweet_id": "1234567890",
  "flagged": true,
  "user_troll_score": 0.85,
  "message": "Tweet flagged successfully"
}
```

## Metryki sukcesu

| Metryka | Target |
|---------|--------|
| Czas oznaczenia (click to saved) | < 500ms |
| % udanych oznaczeń | > 99% |
| Offline queue recovery | 100% |
