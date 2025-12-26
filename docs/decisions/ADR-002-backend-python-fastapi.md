# ADR-002: Backend w Python + FastAPI

> **Status**: Zaakceptowany
> **Data**: 2024-12-24
> **Decydenci**: Zespół TrollHunter

## Kontekst

Potrzebujemy lokalnego serwera API, który:
- Komunikuje się z Neo4j
- Wykonuje obliczenia PageRank
- Udostępnia REST API dla Chrome Extension
- Jest prosty w uruchomieniu i debugowaniu

## Rozważane opcje

### Opcja 1: Node.js + Express
- **Zalety**: Spójność z TypeScript w extension, szybki start, popularność
- **Wady**: Słabszy ekosystem do analizy grafów, brak NetworkX equivalent

### Opcja 2: Python + FastAPI
- **Zalety**: NetworkX, NumPy, bogaty ekosystem data science, async support
- **Wady**: Dwa różne stacki (Python + TypeScript), wolniejszy niż Node dla I/O

### Opcja 3: Python + Flask
- **Zalety**: Prostota, dojrzałość
- **Wady**: Synchroniczny domyślnie, mniej nowoczesny, brak automatycznej dokumentacji

### Opcja 4: Go + Gin
- **Zalety**: Wydajność, single binary
- **Wady**: Słaby ekosystem do grafów, dłuższy development time

## Decyzja

**Wybieramy Python 3.11+ z FastAPI**

## Uzasadnienie

1. **NetworkX** - gold standard do analizy grafów w Pythonie, gotowy PageRank
2. **FastAPI** - nowoczesny, async, automatyczna dokumentacja OpenAPI/Swagger
3. **neo4j-driver** - oficjalny driver Pythona do Neo4j, async support
4. **Pydantic** - walidacja danych, serializacja, integracja z FastAPI
5. **Data Science ekosystem** - jeśli zdecydujemy się na ML w przyszłości

## Konsekwencje

### Pozytywne
- Gotowe implementacje algorytmów grafowych
- Automatyczna dokumentacja API (Swagger UI)
- Type hints i walidacja z Pydantic
- Możliwość rozszerzenia o ML/NLP w przyszłości
- Async I/O dla wydajności

### Negatywne
- Dwa różne języki w projekcie (Python backend, TypeScript extension)
- Python jest wolniejszy niż Node.js/Go dla czystego I/O
- Wymaga virtual environment management (venv/poetry)

### Ryzyka i Mitygacje

| Ryzyko | Prawdopodobieństwo | Wpływ | Mitygacja |
|--------|-------------------|-------|-----------|
| Wolniejsze I/O | Niskie | Niski | Async/await, connection pooling |
| Problemy z dependencies | Średnie | Średni | Poetry z lock file, pinned versions |
| Różne stacki = trudniejszy onboarding | Niskie | Niski | Dokumentacja, clear separation |

## Technologie

```
Backend Stack:
├── Python 3.11+
├── FastAPI (web framework)
├── uvicorn (ASGI server)
├── neo4j (driver)
├── NetworkX (graph algorithms)
├── Pydantic (validation)
└── Poetry (dependency management)
```

## Struktura modułów

```
backend/src/
├── main.py              # FastAPI app entry point
├── api/
│   ├── routes/
│   │   ├── users.py     # User CRUD
│   │   ├── tweets.py    # Tweet CRUD
│   │   ├── scoring.py   # Score endpoints
│   │   └── import.py    # Import from lists
│   └── dependencies.py  # Dependency injection
├── services/
│   ├── user_service.py
│   ├── tweet_service.py
│   └── import_service.py
├── scoring/
│   ├── pagerank.py      # PageRank implementation
│   └── calculator.py    # Score aggregation
├── db/
│   ├── neo4j.py         # Connection management
│   └── queries.py       # Cypher queries
└── models/
    ├── user.py          # Pydantic models
    └── tweet.py
```

## Alternatywy odrzucone

- **Django** - za dużo boilerplate'u dla prostego API
- **Rust + Actix** - krzywa uczenia, mniejszy ekosystem grafowy
- **Node.js microservice** - dodatkowa złożoność, brak NetworkX

## Referencje

- [FastAPI Documentation](https://fastapi.tiangolo.com/)
- [NetworkX Documentation](https://networkx.org/)
- [neo4j Python Driver](https://neo4j.com/docs/python-manual/current/)
