# ADR-005: Źródła importu list trolli

> **Status**: Zaakceptowany
> **Data**: 2024-12-24
> **Decydenci**: Zespół TrollHunter

## Kontekst

Potrzebujemy "seed data" - początkowej listy znanych trolli, aby:
- Bootstrap PageRank (potrzebuje seed nodes)
- Walidacja naszego algorytmu
- Szybszy start dla użytkownika (nie musi sam wszystkiego oznaczać)

## Rozważane opcje

### Opcja 1: Tylko manualne oznaczanie
- **Zalety**: Pełna kontrola, zero dependencies
- **Wady**: Cold start problem, dużo pracy użytkownika

### Opcja 2: Import z CSV/JSON
- **Zalety**: Proste, offline, pełna kontrola
- **Wady**: Skąd wziąć listy? Ręczne aktualizacje

### Opcja 3: Publiczne API (Botometer, Bot Sentinel)
- **Zalety**: Automatyzacja, profesjonalne źródła
- **Wady**: Rate limits, dependencja od zewnętrznych serwisów

### Opcja 4: Twitter Lists
- **Zalety**: Kurowane przez ekspertów, aktualne
- **Wady**: Scraping wymagany, mogą zniknąć

## Decyzja

**Wybieramy kombinację**: Publiczne API + Twitter Lists (bez CSV/JSON w MVP)

## Uzasadnienie

1. **Botometer** - akademickie źródło (Indiana University), wiarygodne
2. **Twitter Lists** - kurowane przez dziennikarzy/badaczy, np. listy od @conspirator0
3. **Dwa źródła** - cross-validation, większa pewność

## Źródła do implementacji

### 1. Botometer API

**URL**: https://botometer.osome.iu.edu/

**Endpoint**:
```
POST https://botometer-pro.p.rapidapi.com/4/check_account
```

**Co zwraca**:
- `cap` (Complete Automation Probability) - 0.0 to 1.0
- `display_scores` - breakdown by type (fake follower, self-declared, etc.)

**Rate limits**:
- Free tier: 200 checks/day (RapidAPI)
- Paid: więcej, ale kosztuje

**Integracja**:
```python
async def check_botometer(username: str) -> BotometerResult:
    """
    Sprawdza użytkownika w Botometer.
    Cache'uje wyniki na 7 dni.
    """
    # Check cache first
    cached = await cache.get(f"botometer:{username}")
    if cached:
        return cached

    response = await httpx.post(
        "https://botometer-pro.p.rapidapi.com/4/check_account",
        headers={"X-RapidAPI-Key": settings.RAPIDAPI_KEY},
        json={"screen_name": username}
    )

    result = BotometerResult(
        username=username,
        cap=response.json()["cap"]["universal"],
        checked_at=datetime.now()
    )

    await cache.set(f"botometer:{username}", result, ttl=604800)  # 7 days
    return result
```

### 2. Twitter Lists Scraping

**Przykładowe listy**:
- `@conspirator0/disinfo` - dezinformacja
- `@Tsjapansen/russian-trolls` - prorosyjskie konta
- Custom listy badaczy

**Jak to działa**:
1. Extension nawiguje do strony listy (`twitter.com/i/lists/123456/members`)
2. Content script parsuje DOM z członkami listy
3. Wysyła usernames do backendu
4. Backend zapisuje z oznaczeniem źródła

**Integracja w extension**:
```typescript
async function importTwitterList(listUrl: string): Promise<ImportResult> {
  // Parsuj URL żeby dostać list ID
  const listId = extractListId(listUrl);

  // Nawiguj do strony members
  // (użytkownik musi być zalogowany)

  // Parsuj DOM
  const members = await parseListMembers();

  // Wyślij do backendu
  const result = await api.importUsers({
    users: members,
    source: {
      type: 'twitter_list',
      url: listUrl,
      name: await getListName(),
      importedAt: new Date()
    }
  });

  return result;
}
```

## Model danych dla źródeł

### TrollList Node (Neo4j)

```cypher
CREATE (list:TrollList {
    id: randomUUID(),
    source_type: "twitter_list" | "botometer" | "manual" | "algorithm",
    source_name: "Russian Trolls by @conspirator0",
    source_url: "https://twitter.com/i/lists/123456",
    imported_at: datetime(),
    credibility_score: 0.8,  // 0-1, jak bardzo ufamy
    description: "Lista kurowana przez badacza dezinformacji"
})

// Relacja User -> TrollList
CREATE (user:User {twitter_id: "12345"})-[:IMPORTED_FROM {
    imported_at: datetime(),
    original_score: 0.95  // score z Botometer w momencie importu
}]->(list:TrollList)
```

### Credibility scoring źródeł

| Źródło | Domyślna wiarygodność | Uzasadnienie |
|--------|----------------------|--------------|
| Manual (użytkownik) | 1.0 | Pełne zaufanie własnemu osądowi |
| Botometer (CAP > 0.8) | 0.7 | Algorytm, może się mylić |
| Twitter List (verified author) | 0.8 | Ekspert, ale może mieć bias |
| Twitter List (unknown) | 0.5 | Nieznane źródło |
| Algorithm (PageRank) | varies | Zależne od confidence |

## Konsekwencje

### Pozytywne
- Szybki bootstrap bez manualnej pracy
- Cross-validation z wielu źródeł
- Aktualne dane (listy są aktualizowane)
- Transparentność (wiadomo skąd pochodzi klasyfikacja)

### Negatywne
- Zależność od zewnętrznych serwisów
- Rate limits (Botometer)
- Twitter Lists mogą zniknąć
- Nie wszystkie źródła są równie wiarygodne

### Ryzyka i Mitygacje

| Ryzyko | Prawdopodobieństwo | Wpływ | Mitygacja |
|--------|-------------------|-------|-----------|
| Botometer API niedostępne | Średnie | Średni | Cache, fallback do innych źródeł |
| Lista Twitter usunięta | Średnie | Niski | Snapshot w naszej bazie, inne listy |
| False positives z importu | Średnie | Wysoki | Credibility weighting, require 2+ sources |
| Bias w źródłach | Wysokie | Średni | Multiple sources, manual review queue |

## Workflow importu

```
1. Użytkownik podaje URL listy / włącza Botometer check
   ↓
2. Extension/Backend pobiera dane
   ↓
3. Walidacja (czy user istnieje, czy już mamy)
   ↓
4. Zapis do Neo4j z metadanymi źródła
   ↓
5. Trigger PageRank recalculation (opcjonalnie)
   ↓
6. UI pokazuje wynik importu (ile dodano, ile zduplikowanych)
```

## UI Import w Extension

```
┌─────────────────────────────────────────────┐
│ Import Troll Lists                          │
├─────────────────────────────────────────────┤
│                                             │
│ Twitter List URL:                           │
│ ┌─────────────────────────────────────────┐ │
│ │ https://twitter.com/i/lists/...         │ │
│ └─────────────────────────────────────────┘ │
│ [Import from Twitter]                       │
│                                             │
│ ─────────────────────────────────────────── │
│                                             │
│ Botometer Check:                            │
│ ┌─────────────────────────────────────────┐ │
│ │ @username                               │ │
│ └─────────────────────────────────────────┘ │
│ [Check with Botometer]                      │
│                                             │
│ ─────────────────────────────────────────── │
│                                             │
│ Recent Imports:                             │
│ • Russian Trolls (152 users) - 2h ago       │
│ • Disinfo Accounts (89 users) - 1d ago      │
│                                             │
└─────────────────────────────────────────────┘
```

## Alternatywy odrzucone

- **Bot Sentinel API** - brak publicznego API (tylko web)
- **Academic datasets** - statyczne, nieaktualne
- **Web scraping innych serwisów** - problemy prawne
- **Collaborative lists** - wymaga infrastruktury społecznościowej

## Przyszłe rozszerzenia

1. **CSV/JSON import** - dla power users (Faza 2)
2. **Community sharing** - dzielenie się listami (wymaga przemyślenia prywatności)
3. **Auto-refresh list** - okresowe sprawdzanie zmian w Twitter Lists

## Referencje

- [Botometer API](https://botometer.osome.iu.edu/api)
- [RapidAPI Botometer](https://rapidapi.com/OSoMe/api/botometer-pro)
- [Twitter Lists](https://help.twitter.com/en/using-x/x-lists)
