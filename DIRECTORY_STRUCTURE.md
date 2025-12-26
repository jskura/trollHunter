# TrollHunter - Directory Structure

> **Last Updated**: 2024-12-25
> **Version**: 0.1.0

This document describes the complete directory structure of the TrollHunter project.

## Root Directory

```
trollHunter/
├── .claude/                    # Claude Code configuration
│   └── CLAUDE.md               # Project-specific Claude instructions
├── backend/                    # Python FastAPI backend application
├── docker/                     # Docker and container configuration
├── docs/                       # Project documentation
├── extension/                  # Chrome Extension (TypeScript/React)
├── scripts/                    # Utility and setup scripts
├── .gitignore                  # Git ignore patterns
├── DIRECTORY_STRUCTURE.md      # This file - project structure overview
├── README.md                   # Project overview and quick start
└── TODO.md                     # Task tracking and project phases
```

## Directory Details

### `/backend` - Python FastAPI Backend

The backend server that handles API requests, Neo4j database operations, and PageRank scoring.

```
backend/
├── src/                        # Source code
│   ├── api/                    # REST API layer
│   │   ├── routes/             # Endpoint definitions
│   │   │   ├── health.py       # Health check endpoints
│   │   │   ├── users.py        # User CRUD operations
│   │   │   ├── tweets.py       # Tweet operations
│   │   │   ├── scoring.py      # PageRank scoring endpoints
│   │   │   └── import_routes.py # Import from external sources
│   │   └── dependencies.py     # FastAPI dependency injection
│   ├── db/                     # Database layer
│   │   ├── neo4j.py            # Neo4j driver and connection
│   │   └── queries.py          # Cypher query definitions
│   ├── scoring/                # Scoring algorithms
│   │   ├── pagerank.py         # PageRank implementation
│   │   └── calculator.py       # Score aggregation
│   ├── services/               # Business logic layer
│   │   ├── user_service.py     # User-related operations
│   │   ├── tweet_service.py    # Tweet-related operations
│   │   └── import_service.py   # Import handling
│   ├── models/                 # Pydantic data models
│   ├── config.py               # Configuration management
│   └── main.py                 # FastAPI application entry point
├── tests/                      # Test suite
├── .env                        # Environment configuration (local)
├── .env.example                # Environment template
├── requirements.txt            # Python dependencies
├── pyproject.toml              # Poetry configuration
└── README.md                   # Backend documentation
```

### `/extension` - Chrome Extension

Manifest V3 Chrome extension built with TypeScript, React, and Vite.

```
extension/
├── src/                        # Source code
│   ├── background/             # Service worker (background script)
│   │   └── index.ts            # Message routing, API communication
│   ├── content/                # Content scripts (runs on X/Twitter)
│   │   ├── index.ts            # Main content script entry
│   │   ├── selectors.ts        # CSS selectors for DOM parsing
│   │   ├── badge.ts            # Troll badge injection
│   │   ├── tooltip.ts          # Tooltip component
│   │   ├── flag-button.ts      # Flag button for tweets
│   │   ├── classification-dialog.ts # Classification modal
│   │   └── styles.css          # Content script styles
│   ├── popup/                  # Extension popup UI
│   │   ├── index.html          # Popup HTML
│   │   ├── index.tsx           # React entry point
│   │   ├── App.tsx             # Main popup component
│   │   └── styles.css          # Popup styles
│   ├── shared/                 # Shared code
│   │   ├── api.ts              # Backend API client
│   │   └── types.ts            # TypeScript type definitions
│   └── locales/                # Internationalization
│       ├── en/                 # English translations
│       └── pl/                 # Polish translations
├── public/                     # Static assets
│   ├── icons/                  # Extension icons
│   └── _locales/               # Chrome i18n messages
├── dist/                       # Built extension (load in Chrome)
├── manifest.json               # Extension manifest (source)
├── vite.config.ts              # Vite build configuration
├── tsconfig.json               # TypeScript configuration
├── tailwind.config.js          # Tailwind CSS configuration
├── package.json                # Node.js dependencies
└── README.md                   # Extension documentation
```

### `/docker` - Docker Configuration

Container orchestration for development and production.

```
docker/
├── docker-compose.yml          # Service definitions
├── neo4j/                      # Neo4j specific configuration
│   └── import/                 # Data import directory
└── README.md                   # Docker setup documentation
```

### `/docs` - Documentation

Comprehensive project documentation following ADR and requirements format.

```
docs/
├── architecture/               # System architecture documents
│   ├── system-overview.md      # High-level architecture
│   └── data-model.md           # Neo4j graph data model
├── decisions/                  # Architecture Decision Records (ADR)
│   ├── ADR-001-database-neo4j.md
│   ├── ADR-002-backend-python-fastapi.md
│   ├── ADR-003-data-source-dom-scraping.md
│   ├── ADR-004-scoring-pagerank.md
│   ├── ADR-005-import-sources.md
│   └── DECISION_LOG.md         # Session decision tracking
├── requirements/               # Functional requirements
│   ├── FR-001-tweet-selection.md
│   ├── FR-002-user-classification.md
│   ├── FR-003-graph-scoring.md
│   ├── FR-004-overlay.md
│   ├── FR-005-import-lists.md
│   └── FR-006-export.md
├── tdd/                        # Technical Design Documents
│   └── TDD-001-context-detection.md
├── guides/                     # How-to guides
└── README.md                   # Documentation index
```

### `/scripts` - Utility Scripts

Helper scripts for setup, maintenance, and development.

```
scripts/
├── init-neo4j.cypher           # Neo4j schema initialization
├── init_db.py                  # Database initialization script
└── README.md                   # Scripts documentation
```

## Key Files

| File | Purpose |
|------|---------|
| `README.md` | Project overview, quick start guide |
| `TODO.md` | Task tracking, project phases, current status |
| `DIRECTORY_STRUCTURE.md` | This file - structure documentation |
| `.env` / `.env.example` | Environment configuration |
| `docker-compose.yml` | Docker service orchestration |

## Conventions

### Naming
- **Directories**: lowercase with hyphens (`my-directory/`)
- **TypeScript/JS**: camelCase for files (`myComponent.tsx`)
- **Python**: snake_case for files (`my_module.py`)
- **Documentation**: UPPERCASE or kebab-case (`README.md`, `system-overview.md`)
- **ADRs**: `ADR-XXX-short-name.md`
- **FRs**: `FR-XXX-short-name.md`
- **TDDs**: `TDD-XXX-short-name.md`

### Documentation
- Every directory has a `README.md`
- Decisions documented as ADRs in `docs/decisions/`
- Features designed in TDDs in `docs/tdd/`
- Requirements specified in `docs/requirements/`
