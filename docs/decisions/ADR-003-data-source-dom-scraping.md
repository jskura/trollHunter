# ADR-003: DOM Scraping jako źródło danych

> **Status**: Zaakceptowany
> **Data**: 2024-12-24
> **Decydenci**: Zespół TrollHunter

## Kontekst

Aby identyfikować trolli na X/Twitter, potrzebujemy danych o:
- Użytkownikach (username, bio, followers)
- Tweetach (treść, engagement)
- Interakcjach (kto retweetuje kogo, kto odpowiada komu)

Musimy wybrać źródło tych danych.

## Rozważane opcje

### Opcja 1: X/Twitter API v2 (płatne)
- **Zalety**: Stabilne, pełne dane, rate limits jasno określone
- **Wady**: **$100/mies za Basic**, ograniczone endpointy, wymaga aplikacji developer

### Opcja 2: DOM Scraping (przez Chrome Extension)
- **Zalety**: Darmowe, dostęp do wszystkiego co widzi użytkownik
- **Wady**: Kruche (zmiany DOM), wymaga bycia zalogowanym, wolniejsze

### Opcja 3: Hybryda (DOM + API)
- **Zalety**: Elastyczność, fallback
- **Wady**: Złożoność, nadal wymaga płatnego API dla pełnych danych

## Decyzja

**Wybieramy DOM Scraping** jako jedyne źródło danych.

## Uzasadnienie

1. **Zero kosztów** - nie wymaga płatnego API ($100/mies to dużo dla side project)
2. **Local-first philosophy** - dane zbierane podczas normalnego browsowania
3. **Pełny kontekst** - widzimy dokładnie to co widzi użytkownik
4. **Privacy** - żadne dane nie wychodzą na zewnątrz

## Strategia implementacji

### Selektory CSS
Używamy `data-testid` atrybutów zamiast klas CSS:
- `[data-testid="tweet"]` - kontener tweeta
- `[data-testid="User-Name"]` - username
- `[data-testid="reply"]`, `[data-testid="retweet"]`, `[data-testid="like"]` - przyciski akcji

### Fallback selectors
Każdy selektor ma alternatywy na wypadek zmian:
```javascript
const SELECTORS = {
  tweet: [
    '[data-testid="tweet"]',
    'article[role="article"]',
    '.css-1dbjc4n[data-testid="cellInnerDiv"]'
  ],
  // ...
}
```

### MutationObserver
Śledzenie dynamicznie ładowanych treści:
```javascript
const observer = new MutationObserver((mutations) => {
  for (const mutation of mutations) {
    // Sprawdź nowe tweety
  }
});
```

## Konsekwencje

### Pozytywne
- Brak kosztów API
- Prywatność (wszystko lokalne)
- Naturalny flow - zbieramy dane podczas normalnego używania

### Negatywne
- **Kruchość** - X/Twitter może zmienić DOM w każdej chwili
- **Ograniczone dane** - tylko to co jest renderowane na stronie
- **Wymaga zalogowania** - nie działa dla niezalogowanych
- **Wolniejsze** - musimy czekać na render

### Ryzyka i Mitygacje

| Ryzyko | Prawdopodobieństwo | Wpływ | Mitygacja |
|--------|-------------------|-------|-----------|
| Zmiana struktury DOM | **Wysokie** | **Wysoki** | Fallback selectors, modułowa architektura, monitoring błędów |
| Detekcja scrapingu | Średnie | Wysoki | Humanizacja requestów, nie zbieramy masowo |
| Brakujące dane | Średnie | Średni | Lazy fetch - dopełniamy gdy potrzebne |
| ToS violation | Niskie | Średni | Tylko do użytku prywatnego, nie dystrybuujemy danych |

## Architektura modułu scrapingu

```
extension/src/content/
├── scraper/
│   ├── selectors.ts       # Wszystkie selektory CSS w jednym miejscu
│   ├── tweet-parser.ts    # Parsowanie pojedynczego tweeta
│   ├── user-parser.ts     # Parsowanie profilu użytkownika
│   ├── observer.ts        # MutationObserver setup
│   └── index.ts           # Eksport publicznego API
└── types/
    └── scraped-data.ts    # Typy dla rozparsowanych danych
```

### Przykład selectors.ts

```typescript
export const SELECTORS = {
  tweet: {
    container: '[data-testid="tweet"]',
    fallbacks: ['article[role="article"]'],
    author: '[data-testid="User-Name"] a',
    content: '[data-testid="tweetText"]',
    timestamp: 'time',
    stats: {
      replies: '[data-testid="reply"] span',
      retweets: '[data-testid="retweet"] span',
      likes: '[data-testid="like"] span',
    }
  },
  // ...
} as const;

export const SELECTOR_VERSION = '2024-12-24';
```

## Monitoring i alerting

Implementujemy metryki sukcesu parsowania:
- % tweetów poprawnie rozparsowanych
- Alert gdy < 90% sukces rate
- Logowanie błędów parsowania do debug

## Alternatywy odrzucone

- **Nitter API** - niezawodność wątpliwa, może zniknąć
- **Selenium automation** - overkill, wykrywalne
- **Kupno danych** - sprzeczne z prywatnością, drogie

## Referencje

- [Chrome Extension Content Scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts)
- [MutationObserver API](https://developer.mozilla.org/en-US/docs/Web/API/MutationObserver)
- [X/Twitter DOM Analysis](https://github.com/nicklockwood/TweetDB) (przykład parsowania)
