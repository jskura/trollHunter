# FR-004: Overlay na X/Twitter

> **Status**: Draft
> **Data**: 2024-12-24
> **Priorytet**: Wysoki
> **Faza**: MVP (Faza 2)

## Opis

Chrome Extension wyświetla wizualne oznaczenia (badge'e) przy użytkownikach zidentyfikowanych jako trolle, bezpośrednio na stronie X/Twitter.

## Wymagania szczegółowe

### FR-004.1: Badge przy username

**Opis**: Kolorowy badge pojawia się obok username trolla

**Wygląd**:
```
Timeline:
┌─────────────────────────────────────────┐
│ @normal_user · 2h                       │  ← brak badge
│ Normal tweet content...                 │
└─────────────────────────────────────────┘

┌─────────────────────────────────────────┐
│ @suspected_user 🟡 · 2h                 │  ← żółty badge
│ Suspicious content...                   │
└─────────────────────────────────────────┘

┌─────────────────────────────────────────┐
│ @confirmed_troll 🔴 · 2h                │  ← czerwony badge
│ Propaganda content...                   │
└─────────────────────────────────────────┘
```

**Kolorystyka**:
| Score | Kolor | Badge | Znaczenie |
|-------|-------|-------|-----------|
| 0.0 - 0.3 | - | brak | Czysty |
| 0.3 - 0.5 | Żółty | 🟡 | Podejrzany |
| 0.5 - 0.7 | Pomarańczowy | 🟠 | Wysoko podejrzany |
| 0.7 - 1.0 | Czerwony | 🔴 | Potwierdzony/Prawie pewny |
| Whitelisted | Zielony | ✓ | Na whitelist |

**Acceptance Criteria**:
- [ ] Badge widoczny w timeline
- [ ] Badge widoczny na stronie profilu
- [ ] Badge widoczny w wynikach wyszukiwania
- [ ] Badge widoczny w replies
- [ ] Badge NIE przesłania oryginalnego UI
- [ ] Badge nie łamie layoutu przy różnych długościach username

### FR-004.2: Tooltip on hover

**Opis**: Po najechaniu na badge, pokazuje się tooltip z detalami

**Mockup**:
```
                    ┌────────────────────────────┐
@confirmed_troll 🔴 │ Troll Score: 0.87          │
                    │ Status: Confirmed          │
                    │ Source: Manual + Import    │
                    │ Reason: Russian propaganda │
                    │ Since: 2024-12-20          │
                    │                            │
                    │ [Details] [Whitelist]     │
                    └────────────────────────────┘
```

**Acceptance Criteria**:
- [ ] Tooltip pojawia się po 200ms hover
- [ ] Tooltip znika po opuszczeniu
- [ ] Tooltip nie wychodzi poza viewport
- [ ] Przyciski w tooltip są klikalne
- [ ] Tooltip nie przesłania treści tweeta

### FR-004.3: Detekcja elementów w DOM

**Opis**: Content script musi wykrywać username'y na stronie

**Lokalizacje do skanowania**:
- Tweet author (timeline)
- Tweet author (single tweet view)
- Reply author
- Quoted tweet author
- Retweeted by indicator
- Profile page header
- Who to follow suggestions
- Search results
- Notifications
- DM list (opcjonalnie)

**Selektory**:
```typescript
const USERNAME_SELECTORS = [
    '[data-testid="User-Name"] a[href^="/"]',
    '[data-testid="UserCell"] a[href^="/"]',
    'a[role="link"][href^="/"][tabindex="-1"]', // fallback
];
```

**Acceptance Criteria**:
- [ ] Detekcja w timeline działa
- [ ] Detekcja w single tweet działa
- [ ] Detekcja w profilu działa
- [ ] MutationObserver łapie dynamicznie ładowane treści
- [ ] Performance: < 10ms per scan

### FR-004.4: Cache i wydajność

**Opis**: Badge'e muszą pojawiać się szybko, bez lagów

**Strategia cache**:
1. **LocalStorage cache** - username → score (TTL: 1h)
2. **Memory cache** - na czas sesji
3. **Batch lookup** - zapytanie o wielu userów naraz

**Acceptance Criteria**:
- [ ] Cache hit: badge pojawia się w < 50ms
- [ ] Cache miss: badge pojawia się w < 200ms
- [ ] Batch requests (max 50 userów per request)
- [ ] Background refresh dla stale cache

### FR-004.5: Real-time updates

**Opis**: Gdy user jest oznaczony jako troll, badge pojawia się natychmiast

**Acceptance Criteria**:
- [ ] Po ręcznym oznaczeniu → badge w < 100ms
- [ ] Po imporcie listy → refresh wszystkich widocznych
- [ ] Po PageRank recalculation → refresh przy następnym load

### FR-004.6: Opcja ukrycia overlay

**Opis**: User może tymczasowo wyłączyć overlay

**Acceptance Criteria**:
- [ ] Toggle w popup extension
- [ ] Keyboard shortcut (np. Alt+T)
- [ ] Ikona extension zmienia się gdy disabled
- [ ] Ustawienie persisted w storage

## Implementacja

### Struktura content script

```typescript
// extension/src/content/overlay/
├── badge.ts           // Tworzenie i stylowanie badge'a
├── tooltip.ts         // Logika tooltip'a
├── detector.ts        // Detekcja username'ów w DOM
├── cache.ts           // Cache management
├── injector.ts        // Inject badge'ów do DOM
└── index.ts           // Entry point, MutationObserver
```

### Badge component

```typescript
function createBadge(score: number, status: string): HTMLElement {
    const badge = document.createElement('span');
    badge.className = 'trollhunter-badge';
    badge.setAttribute('data-score', score.toString());
    badge.setAttribute('data-status', status);

    // Ikona bazowana na score
    if (status === 'whitelisted') {
        badge.textContent = '✓';
        badge.style.color = '#22c55e'; // green
    } else if (score >= 0.7) {
        badge.textContent = '🔴';
    } else if (score >= 0.5) {
        badge.textContent = '🟠';
    } else if (score >= 0.3) {
        badge.textContent = '🟡';
    }

    return badge;
}
```

### MutationObserver setup

```typescript
const observer = new MutationObserver((mutations) => {
    // Debounce
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
        scanAndInjectBadges();
    }, 100);
});

observer.observe(document.body, {
    childList: true,
    subtree: true,
});
```

## Style CSS

```css
.trollhunter-badge {
    display: inline-flex;
    align-items: center;
    margin-left: 4px;
    font-size: 12px;
    cursor: pointer;
    transition: transform 0.1s;
}

.trollhunter-badge:hover {
    transform: scale(1.2);
}

.trollhunter-tooltip {
    position: absolute;
    background: #1a1a2e;
    border: 1px solid #333;
    border-radius: 8px;
    padding: 12px;
    min-width: 200px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
    z-index: 10000;
    font-size: 13px;
    color: #e0e0e0;
}

.trollhunter-tooltip-score {
    font-size: 18px;
    font-weight: bold;
}

.trollhunter-tooltip-actions {
    margin-top: 8px;
    display: flex;
    gap: 8px;
}

.trollhunter-tooltip-btn {
    padding: 4px 8px;
    border-radius: 4px;
    border: none;
    cursor: pointer;
    font-size: 12px;
}
```

## Zależności

- **ADR-003**: DOM Scraping (detekcja elementów)
- **FR-002**: User Classification (dane o trollach)
- **Backend API**: GET `/api/users/batch-lookup`

## API Contract

### POST /api/users/batch-lookup

**Request**:
```json
{
  "usernames": ["user1", "user2", "user3", ...]
}
```

**Response**:
```json
{
  "users": {
    "user1": {
      "troll_score": 0.85,
      "status": "confirmed",
      "source": "manual",
      "classified_at": "2024-12-24T12:00:00Z"
    },
    "user2": null,  // nieznany
    "user3": {
      "troll_score": 0.0,
      "status": "whitelisted"
    }
  }
}
```

## Testy

```gherkin
Feature: Overlay badges

  Scenario: Badge appears for confirmed troll
    Given I am on X/Twitter timeline
    And user @known_troll is in the database with score 0.9
    When the timeline loads
    Then I see a red badge next to @known_troll

  Scenario: Tooltip shows details
    Given I see a badge next to @known_troll
    When I hover over the badge
    Then I see a tooltip with score "0.9"
    And I see the reason "Manual classification"

  Scenario: Quick whitelist from tooltip
    Given I see a tooltip for @false_positive
    When I click "Whitelist"
    Then the badge changes to green checkmark
    And @false_positive is marked as whitelisted in the database
```

## Metryki sukcesu

| Metryka | Target |
|---------|--------|
| Badge injection time (cached) | < 50ms |
| Badge injection time (API) | < 200ms |
| Memory usage | < 10MB |
| CPU usage | < 5% podczas scrollowania |
| False negative (missed troll) | < 1% |
