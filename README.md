# TrollHunter

**Detect and track trolls on X/Twitter using graph analysis.**

TrollHunter is a Chrome extension with a local backend that helps identify potential troll accounts (especially pro-Russian disinformation spreaders) on X/Twitter by analyzing their network of interactions using PageRank algorithm.

## Features

- **Visual Overlay**: See troll indicators directly on X/Twitter timeline
- **Graph Analysis**: PageRank-based scoring using Neo4j graph database
- **Manual Classification**: Mark users as trolls with reasons and evidence
- **Import Lists**: Import from Twitter Lists and Botometer API
- **Export**: Export your troll list to CSV/JSON
- **Privacy-First**: All data stored locally, no external servers

## Architecture

```
Chrome Extension ─────> Local Backend (FastAPI) ─────> Neo4j (Docker)
     │                        │
     └─ DOM Scraping          └─ PageRank Scoring
```

## Quick Start

### Prerequisites

- Docker & Docker Compose
- Node.js 18+
- Python 3.11+ (or use Docker)

### 1. Start Neo4j Database

```bash
cd docker
docker-compose up -d neo4j
```

Neo4j Browser: http://localhost:7474 (login: neo4j / trollhunter123)

### 2. Start Backend

**Option A: With Docker**
```bash
docker-compose up backend
```

**Option B: Locally**
```bash
cd backend
poetry install
poetry run uvicorn src.main:app --reload
```

API Docs: http://localhost:8000/docs

### 3. Build Extension

```bash
cd extension
npm install
npm run build
```

### 4. Load Extension in Chrome

1. Open `chrome://extensions`
2. Enable "Developer mode"
3. Click "Load unpacked"
4. Select `extension/dist` folder

## Project Structure

```
trollHunter/
├── docs/
│   ├── requirements/      # Functional requirements (FR-*.md)
│   ├── architecture/      # System architecture docs
│   └── decisions/         # ADR (Architecture Decision Records)
├── extension/             # Chrome Extension (TypeScript/React)
│   ├── src/
│   │   ├── background/    # Service worker
│   │   ├── content/       # DOM manipulation
│   │   ├── popup/         # Extension popup UI
│   │   └── shared/        # Shared types and API client
│   └── locales/           # i18n (en, pl)
├── backend/               # Python FastAPI backend
│   └── src/
│       ├── api/           # REST endpoints
│       ├── scoring/       # PageRank implementation
│       └── db/            # Neo4j driver
└── docker/                # Docker configuration
```

## Documentation

- [System Overview](docs/architecture/system-overview.md)
- [Data Model](docs/architecture/data-model.md)
- [Requirements](docs/requirements/)
- [Architecture Decisions](docs/decisions/)

## Key Decisions

| Decision | Choice | ADR |
|----------|--------|-----|
| Database | Neo4j | [ADR-001](docs/decisions/ADR-001-database-neo4j.md) |
| Backend | Python + FastAPI | [ADR-002](docs/decisions/ADR-002-backend-python-fastapi.md) |
| Data Source | DOM Scraping | [ADR-003](docs/decisions/ADR-003-data-source-dom-scraping.md) |
| Scoring | PageRank | [ADR-004](docs/decisions/ADR-004-scoring-pagerank.md) |
| Import Sources | API + Twitter Lists | [ADR-005](docs/decisions/ADR-005-import-sources.md) |

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Health check |
| POST | `/api/users/classify` | Classify user as troll |
| POST | `/api/users/batch-lookup` | Get scores for multiple users |
| PUT | `/api/users/{id}/whitelist` | Whitelist user |
| POST | `/api/tweets/flag` | Flag tweet |
| POST | `/api/import/twitter-list` | Import from Twitter list |
| POST | `/api/scoring/recalculate` | Trigger PageRank |
| GET | `/api/export/users` | Export users (CSV/JSON) |

## Scoring Algorithm

TrollHunter uses **Personalized PageRank** to calculate troll scores:

1. **Seed nodes**: Confirmed trolls have initial score = 1.0
2. **Propagation**: Score propagates through interactions (RT > Quote > Reply > Like)
3. **Time decay**: Older interactions have less weight
4. **Normalization**: Scores normalized to 0.0 - 1.0 range

## Privacy & Security

- All data stored locally (Neo4j on localhost)
- No data sent to external servers (except optional Botometer API)
- Extension only accesses X/Twitter pages
- Full data export and deletion capability

## Development

### Backend

```bash
cd backend
poetry install
poetry run pytest                    # Run tests
poetry run black src                 # Format code
poetry run mypy src                  # Type check
```

### Extension

```bash
cd extension
npm install
npm run dev                          # Development mode
npm run build                        # Production build
npm run lint                         # Lint code
```

## Contributing

1. Check existing issues or create new one
2. Fork and create feature branch
3. Follow existing code style
4. Add tests if applicable
5. Submit PR with description

## License

MIT

## Disclaimer

This tool is for personal use only. It does not share or publish any data about users. The scoring is probabilistic and may contain false positives. Always verify before drawing conclusions.
