# FR-006: Eksport Własnej Listy

> **Status**: Draft
> **Data**: 2024-12-24
> **Priorytet**: Niski
> **Faza**: Faza 6

## Opis

System umożliwia eksport sklasyfikowanych trolli do formatów CSV i JSON, z możliwością filtrowania.

## Wymagania szczegółowe

### FR-006.1: Eksport do CSV

**Format CSV**:
```csv
twitter_id,username,display_name,troll_score,classification_status,source,classified_at,reason
12345,suspicious_user,Suspicious User,0.87,confirmed,manual,2024-12-24T12:00:00Z,"Spreads propaganda"
67890,another_troll,Another Troll,0.65,suspected,import,2024-12-20T10:00:00Z,"Imported from Russian Trolls list"
```

**Acceptance Criteria**:
- [ ] Przycisk "Export to CSV" w popup
- [ ] Wszystkie pola z tabeli powyżej
- [ ] UTF-8 encoding
- [ ] Proper escaping (quotes in reason)
- [ ] Filename: `trollhunter_export_YYYY-MM-DD.csv`

### FR-006.2: Eksport do JSON

**Format JSON**:
```json
{
  "export_info": {
    "exported_at": "2024-12-24T14:00:00Z",
    "total_users": 456,
    "filters_applied": {
      "min_score": 0.5,
      "sources": ["manual", "import"]
    }
  },
  "users": [
    {
      "twitter_id": "12345",
      "username": "suspicious_user",
      "display_name": "Suspicious User",
      "troll_score": 0.87,
      "classification": {
        "status": "confirmed",
        "source": "manual",
        "classified_at": "2024-12-24T12:00:00Z",
        "reason": "Spreads propaganda"
      },
      "import_sources": [
        {
          "list_name": "Russian Trolls",
          "imported_at": "2024-12-20T10:00:00Z"
        }
      ]
    }
  ]
}
```

**Acceptance Criteria**:
- [ ] Przycisk "Export to JSON" w popup
- [ ] Pretty-printed JSON
- [ ] Includes metadata (export time, filters)
- [ ] Filename: `trollhunter_export_YYYY-MM-DD.json`

### FR-006.3: Filtry eksportu

**Dostępne filtry**:
| Filtr | Typ | Opis |
|-------|-----|------|
| min_score | number | Minimalny troll_score (0.0-1.0) |
| max_score | number | Maksymalny troll_score |
| status | string[] | confirmed, suspected, all |
| source | string[] | manual, import, algorithm, botometer |
| date_from | date | Klasyfikowany po dacie |
| date_to | date | Klasyfikowany przed datą |

**UI filtry**:
```
┌─────────────────────────────────────────┐
│ Export Settings                         │
├─────────────────────────────────────────┤
│ Score range: [0.5] to [1.0]            │
│                                         │
│ Status:                                 │
│ ☑ Confirmed                            │
│ ☑ Suspected                            │
│ ☐ Whitelisted                          │
│                                         │
│ Source:                                 │
│ ☑ Manual                               │
│ ☑ Import                               │
│ ☑ Algorithm                            │
│ ☑ Botometer                            │
│                                         │
│ Date range:                             │
│ From: [2024-01-01] To: [2024-12-24]    │
│                                         │
│ Preview: 342 users match filters        │
│                                         │
│ [Export CSV]  [Export JSON]            │
└─────────────────────────────────────────┘
```

**Acceptance Criteria**:
- [ ] Wszystkie filtry działają
- [ ] Filtry są kombinowalne (AND)
- [ ] Preview liczby wyników przed eksportem
- [ ] Filtry persisted w localStorage

### FR-006.4: Eksport historii klasyfikacji

**Opis**: Eksport pełnej historii zmian dla użytkownika

**Format**:
```json
{
  "user": {
    "twitter_id": "12345",
    "username": "suspicious_user"
  },
  "history": [
    {
      "timestamp": "2024-12-24T12:00:00Z",
      "action": "classified",
      "source": "manual",
      "troll_score": 0.87,
      "reason": "Manual classification"
    },
    {
      "timestamp": "2024-12-20T10:00:00Z",
      "action": "imported",
      "source": "twitter_list",
      "troll_score": 0.6,
      "list_name": "Russian Trolls"
    }
  ]
}
```

**Acceptance Criteria**:
- [ ] Przycisk "Export History" w user detail view
- [ ] Pełna historia od pierwszego widzenia
- [ ] Chronologicznie posortowane

### FR-006.5: Bulk export via API

**Opis**: Eksport dużych zbiorów przez API (nie przez UI)

**Acceptance Criteria**:
- [ ] Endpoint GET `/api/export/users`
- [ ] Pagination dla dużych zbiorów
- [ ] Streaming response dla > 10k users
- [ ] Rate limiting

## API Contract

### GET /api/export/users

**Query params**:
- `format`: csv | json
- `min_score`: 0.0-1.0
- `max_score`: 0.0-1.0
- `status`: confirmed,suspected
- `source`: manual,import,algorithm
- `from`: ISO date
- `to`: ISO date
- `limit`: number (default 1000)
- `offset`: number (default 0)

**Response (JSON)**:
```json
{
  "total": 456,
  "limit": 1000,
  "offset": 0,
  "users": [...]
}
```

**Response (CSV)**: Direct file download with proper headers

### GET /api/export/user/{id}/history

**Response**:
```json
{
  "user": {...},
  "history": [...]
}
```

## Zależności

- **FR-002**: User Classification (source data)
- **FR-005**: Import (import_sources in export)

## Przypadki użycia

### UC-1: Backup lokalnej listy

```
1. User chce backup swoich danych
2. Otwiera Export w popup
3. Ustawia filtry: wszystko
4. Klika "Export JSON"
5. Plik zapisywany lokalnie
```

### UC-2: Sharing z badaczem

```
1. Badacz prosi o listę high-confidence trolli
2. User ustawia filtry: score > 0.8, status = confirmed
3. Eksportuje do CSV
4. Wysyła plik badaczowi
```

## Metryki sukcesu

| Metryka | Target |
|---------|--------|
| Export time (1000 users) | < 2s |
| File size (1000 users JSON) | < 500KB |
| Filter accuracy | 100% |
