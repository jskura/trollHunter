# TrollHunter Backend

> **Version**: 0.1.0
> **Stack**: Python 3.11+ / FastAPI / Neo4j
> **Status**: Development

## Overview

The TrollHunter backend is a FastAPI application that provides REST API endpoints for the Chrome extension. It handles:

- **User classification** - storing and retrieving troll classifications
- **Tweet flagging** - tracking flagged tweets
- **Graph scoring** - calculating PageRank-based troll scores
- **Data import** - importing from Twitter Lists and Botometer
- **Data export** - exporting to CSV/JSON

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      FastAPI Application                     │
├─────────────────────────────────────────────────────────────┤
│  API Layer (routes/)     │  Services Layer (services/)      │
│  - health.py             │  - user_service.py               │
│  - users.py              │  - tweet_service.py              │
│  - tweets.py             │  - import_service.py             │
│  - scoring.py            │                                   │
│  - import_routes.py      │                                   │
├─────────────────────────────────────────────────────────────┤
│  Database Layer (db/)    │  Scoring Layer (scoring/)        │
│  - neo4j.py              │  - pagerank.py                   │
│  - queries.py            │  - calculator.py                 │
├─────────────────────────────────────────────────────────────┤
│                      Neo4j Database                          │
└─────────────────────────────────────────────────────────────┘
```

## Directory Structure

```
backend/
├── src/                    # Source code
│   ├── api/                # REST API endpoints
│   │   ├── routes/         # Route definitions
│   │   └── dependencies.py # Dependency injection
│   ├── db/                 # Database operations
│   ├── scoring/            # PageRank algorithms
│   ├── services/           # Business logic
│   ├── models/             # Pydantic models
│   ├── config.py           # Configuration
│   └── main.py             # Application entry
├── tests/                  # Test suite
├── .env                    # Local environment config
├── .env.example            # Environment template
└── requirements.txt        # Python dependencies
```

## Setup

### Prerequisites

- Python 3.11+
- Neo4j Database (Desktop or Docker)
- pip or poetry

### Installation

```bash
# Navigate to backend directory
cd backend

# Create virtual environment
python -m venv venv

# Activate (Windows PowerShell)
.\venv\Scripts\activate

# Activate (WSL/Linux/Mac)
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

### Configuration

Copy `.env.example` to `.env` and configure:

```bash
# Neo4j connection
NEO4J_URI=bolt://127.0.0.1:7687
NEO4J_USER=neo4j
NEO4J_PASSWORD=your_password

# Application
ENVIRONMENT=development
LOG_LEVEL=DEBUG
```

### Running

```bash
# Development mode with auto-reload
python -m uvicorn src.main:app --reload --host 127.0.0.1 --port 8000
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Health check |
| POST | `/api/users/classify` | Classify user as troll |
| POST | `/api/users/batch-lookup` | Get scores for multiple users |
| GET | `/api/users/recent-trolls` | Get recently classified trolls |
| PUT | `/api/users/{id}/whitelist` | Whitelist a user |
| POST | `/api/tweets/flag` | Flag a tweet |
| GET | `/api/scoring/status` | Get scoring status |
| POST | `/api/scoring/recalculate` | Trigger PageRank recalculation |
| POST | `/api/import/twitter-list` | Import from Twitter list |
| GET | `/api/export/users` | Export users to CSV/JSON |

### API Documentation

When running, access interactive docs at:
- **Swagger UI**: http://localhost:8000/docs
- **ReDoc**: http://localhost:8000/redoc

## Key Files

### `src/main.py`
FastAPI application entry point. Configures CORS, routes, and startup/shutdown events.

### `src/config.py`
Configuration management using Pydantic Settings. Loads from environment variables.

### `src/db/neo4j.py`
Async Neo4j driver wrapper. Handles connection pooling, query execution, and schema initialization.

### `src/api/routes/*.py`
REST endpoint definitions. Each file handles a specific domain (users, tweets, scoring, etc.).

## Development

### Running Tests

```bash
pytest
```

### Code Formatting

```bash
black src
```

### Type Checking

```bash
mypy src
```

## Dependencies

| Package | Purpose |
|---------|---------|
| fastapi | Web framework |
| uvicorn | ASGI server |
| neo4j | Neo4j driver |
| pydantic | Data validation |
| pydantic-settings | Configuration |
| networkx | Graph algorithms (PageRank) |
| python-dotenv | Environment loading |

## Related Documentation

- [System Overview](../docs/architecture/system-overview.md)
- [Data Model](../docs/architecture/data-model.md)
- [ADR-002: Backend Python + FastAPI](../docs/decisions/ADR-002-backend-python-fastapi.md)
- [FR-003: Graph Scoring](../docs/requirements/FR-003-graph-scoring.md)
