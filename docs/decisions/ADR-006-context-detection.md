# ADR-006: Context Detection w Popup Extension

> **Status**: Zaakceptowany
> **Data**: 2024-12-25
> **Decydenci**: User, Claude
> **Sesja**: Windows Migration & Documentation

## Kontekst

Obecny popup extension jest statyczny - wymaga ręcznego wpisywania username'a w formularzu "Add Troll". Użytkownik zaobserwował, że:

1. Podczas przeglądania X/Twitter, często widzi profil lub tweet konkretnego użytkownika
2. Musi ręcznie przepisać username do formularza
3. To jest uciążliwe i spowalnia workflow

**Pytanie**: Czy popup powinien automatycznie wykrywać kontekst (aktualny profil/username pod kursorem)?

## Rozważane opcje

### Opcja 1: Status Quo (brak zmian)

- **Zalety**: Brak pracy do wykonania, prostota
- **Wady**: Słabe UX, wymaga ręcznego wpisywania

### Opcja 2: Detekcja aktualnego profilu

Popup wykrywa czy użytkownik jest na stronie profilu (`x.com/username`) i automatycznie pokazuje dane tego użytkownika.

- **Zalety**: Naturalne dla przeglądania profili, łatwe do implementacji
- **Wady**: Nie działa gdy użytkownik jest na timeline i widzi wielu userów

### Opcja 3: Detekcja ostatniego hover

Content script śledzi ostatni username nad którym użytkownik najechał kursorem. Popup pobiera tę informację przy otwarciu.

- **Zalety**: Działa na timeline, użytkownik "wskazuje" na trolla
- **Wady**: Wymaga ciągłego trackowania hover, może być nieintuicyjne

### Opcja 4: Kombinacja (Profil + Hover)

Popup pokazuje:
1. **Aktualny profil** (jeśli na stronie profilu) - priorytet wyższy
2. **Ostatni hover** (jeśli na timeline) - fallback
3. **Manual input** - zawsze dostępny jako alternatywa

- **Zalety**: Najlepsze UX, pokrywa wszystkie scenariusze
- **Wady**: Większa złożoność implementacji

## Decyzja

**Wybieramy Opcję 4: Kombinacja (Profil + Hover)**

## Uzasadnienie

1. **Naturalne UX** - użytkownik intuicyjnie najeżdża na username który chce zbadać
2. **Pokrycie scenariuszy** - działa na profilu, timeline, w wyszukiwaniu
3. **Fallback** - manual input zawsze dostępny
4. **Spójność** - już mamy hover dla tooltip'ów, rozszerzamy tę funkcjonalność

## Szczegóły implementacji

### Komponenty do zmodyfikowania

1. **Content Script** (`content/index.ts`)
   - Dodać tracking ostatniego hovered username
   - Dodać detekcję aktualnego URL (czy jesteśmy na profilu)
   - Obsłużyć message `GET_CONTEXT` od popup

2. **Popup** (`popup/App.tsx`)
   - Przy otwarciu wysłać message do content script
   - Dodać sekcję "Current Context" nad zakładkami
   - Szybkie akcje (Mark as Troll, Check Score)

3. **Background** (`background/index.ts`)
   - Przekazywać message między popup a content script

### Przepływ danych

```
Popup otwarty
     │
     │ chrome.tabs.sendMessage(GET_CONTEXT)
     ▼
Content Script
     │
     ├── Sprawdź URL → czy profil? → zwróć username z URL
     │
     └── Jeśli nie profil → zwróć ostatni hovered username
     │
     ▼
Popup
     │
     └── Wyświetl w sekcji "Current Context"
```

### UI Mockup

```
┌─────────────────────────────────────┐
│ 🎯 TrollHunter              [PL/EN] │
├─────────────────────────────────────┤
│ 📍 Current Context:                 │
│ ┌─────────────────────────────────┐ │
│ │ @elonmusk                       │ │
│ │ Score: Not in database          │ │
│ │ Source: Profile page            │ │
│ │                                 │ │
│ │ [🚩 Mark as Troll] [🔍 Check]   │ │
│ └─────────────────────────────────┘ │
├─────────────────────────────────────┤
│ [Dashboard] [Trolls] [Add] [⚙]     │
└─────────────────────────────────────┘
```

## Konsekwencje

### Pozytywne

- Znacznie lepsze UX - jedno kliknięcie zamiast wpisywania
- Naturalny workflow - najedź, kliknij ikonę, oznacz
- Spójne z istniejącym tooltipem

### Negatywne

- Dodatkowa złożoność w content script
- Tracking hover może mieć minimalny wpływ na wydajność
- Potrzeba rebuild extension (npm required)

### Ryzyka i Mitygacje

| Ryzyko | Prawdopodobieństwo | Wpływ | Mitygacja |
|--------|-------------------|-------|-----------|
| Hover tracking wpływa na wydajność | Niskie | Niski | Debounce, tylko na username elements |
| Popup otwiera się wolno | Niskie | Średni | Async fetch, pokazuj loading state |
| Konfuzja co to "current context" | Średnie | Niski | Jasna etykieta "Profile" vs "Last hovered" |

## Plan implementacji

1. **Faza 1**: Content script - tracking hover + URL detection
2. **Faza 2**: Message passing - GET_CONTEXT
3. **Faza 3**: Popup UI - Current Context section
4. **Faza 4**: Quick actions - Mark, Check, Whitelist
5. **Faza 5**: Testy i polish

## Zależności

- Wymaga Node.js/npm do rebuild extension
- FR-004 (Overlay) - rozszerza istniejącą funkcjonalność hover
- FR-002 (User Classification) - wykorzystuje istniejące API

## Referencje

- [TDD-001: Context Detection](../tdd/TDD-001-context-detection.md) - szczegóły techniczne
- [FR-004: Overlay](../requirements/FR-004-overlay.md) - istniejąca implementacja badge/tooltip
