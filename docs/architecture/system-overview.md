# TrollHunter - System Architecture Overview

> **Wersja**: 1.0
> **Data**: 2024-12-24
> **Status**: Draft

## 1. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           USER'S BROWSER                                │
│  ┌───────────────────────────────────────────────────────────────────┐ │
│  │                    CHROME EXTENSION                                │ │
│  │  ┌─────────────┐  ┌─────────────┐  ┌───────────────────────────┐  │ │
│  │  │   Popup     │  │  Content    │  │    Background             │  │ │
│  │  │   (React)   │  │  Scripts    │  │    Service Worker         │  │ │
│  │  │             │  │             │  │                           │  │ │
│  │  │ - Dashboard │  │ - DOM Parse │  │ - API Communication       │  │ │
│  │  │ - Settings  │  │ - Badge     │  │ - Cache Management        │  │ │
│  │  │ - Import    │  │   Injection │  │ - Message Routing         │  │ │
│  │  │ - Export    │  │ - Tooltip   │  │                           │  │ │
│  │  └─────────────┘  └─────────────┘  └───────────────────────────┘  │ │
│  └───────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    │ REST API (localhost:8000)
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         LOCAL BACKEND                                    │
│                      (Python + FastAPI)                                  │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐    │
│  │   API       │  │  Services   │  │  Scoring    │  │  Import     │    │
│  │   Routes    │  │             │  │  Engine     │  │  Service    │    │
│  │             │  │ - User      │  │             │  │             │    │
│  │ - /users    │  │ - Tweet     │  │ - PageRank  │  │ - Twitter   │    │
│  │ - /tweets   │  │ - Graph     │  │ - NetworkX  │  │   Lists     │    │
│  │ - /scoring  │  │             │  │             │  │ - Botometer │    │
│  │ - /import   │  │             │  │             │  │             │    │
│  │ - /export   │  │             │  │             │  │             │    │
│  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘    │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    │ Bolt Protocol (localhost:7687)
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         NEO4J DATABASE                                   │
│                      (Docker Container)                                  │
│                                                                         │
│   Nodes:                          Relationships:                        │
│   ├── User                        ├── POSTED                           │
│   ├── Tweet                       ├── RETWEETED                        │
│   ├── TrollList                   ├── REPLIED_TO                       │
│   └── Classification              ├── QUOTED                           │
│                                   ├── LIKES                            │
│                                   ├── FOLLOWS                          │
│                                   ├── INTERACTS_WITH                   │
│                                   ├── IMPORTED_FROM                    │
│                                   └── CLASSIFIED_AS                    │
└─────────────────────────────────────────────────────────────────────────┘
```

## 2. Component Details

### 2.1 Chrome Extension

| Component | Technologia | Odpowiedzialność |
|-----------|-------------|------------------|
| Popup | React + TailwindCSS | Dashboard, settings, import/export UI |
| Content Scripts | TypeScript | DOM parsing, badge injection, tooltips |
| Background Worker | TypeScript | API communication, caching, message routing |
| Locales | i18next | Internacjonalizacja (PL/EN) |

**Manifest V3 ograniczenia**:
- Service Worker zamiast Background Page (limited lifetime)
- Brak `chrome.webRequest` blocking (nie potrzebujemy)
- Declarative Net Request (nie używamy)

### 2.2 Backend API

| Module | Odpowiedzialność |
|--------|------------------|
| `api/routes/` | REST endpoints, request validation |
| `services/` | Business logic (User, Tweet, Graph) |
| `scoring/` | PageRank calculation, score management |
| `db/` | Neo4j connection, Cypher queries |
| `models/` | Pydantic models for validation |

**Kluczowe biblioteki**:
- FastAPI - web framework
- uvicorn - ASGI server
- neo4j - official driver
- NetworkX - graph algorithms
- Pydantic - data validation

### 2.3 Neo4j Database

**Wersja**: Neo4j Community Edition 5.x
**Deployment**: Docker container
**Porty**:
- 7474 (HTTP/Browser)
- 7687 (Bolt)

**Indeksy**:
```cypher
CREATE INDEX user_twitter_id FOR (u:User) ON (u.twitter_id);
CREATE INDEX user_username FOR (u:User) ON (u.username);
CREATE INDEX tweet_id FOR (t:Tweet) ON (t.tweet_id);
CREATE INDEX classification_timestamp FOR (c:Classification) ON (c.timestamp);
```

## 3. Data Flow

### 3.1 Tweet Flagging Flow

```
┌──────────────┐    click     ┌──────────────┐   parse    ┌──────────────┐
│   User sees  │ ──────────→  │   Content    │ ────────→  │   Tweet      │
│   tweet      │   flag btn   │   Script     │   DOM      │   Data       │
└──────────────┘              └──────────────┘            └──────┬───────┘
                                                                 │
                              ┌──────────────┐   POST      ┌─────▼────────┐
                              │   Backend    │ ◀────────── │   Background │
                              │   API        │   /flag     │   Worker     │
                              └──────┬───────┘             └──────────────┘
                                     │
                              ┌──────▼───────┐
                              │   Neo4j      │
                              │   (create    │
                              │   nodes)     │
                              └──────┬───────┘
                                     │
                              ┌──────▼───────┐
                              │   Response   │ ───────────→  Badge appears
                              │   + score    │
                              └──────────────┘
```

### 3.2 Overlay Badge Flow

```
┌──────────────┐   observe    ┌──────────────┐  extract   ┌──────────────┐
│   Page       │ ──────────→  │   Mutation   │ ────────→  │   Username   │
│   loads      │   DOM        │   Observer   │  usernames │   List       │
└──────────────┘              └──────────────┘            └──────┬───────┘
                                                                 │
                              ┌──────────────┐   check     ┌─────▼────────┐
                              │   Cache      │ ◀────────── │   Badge      │
                              │   (local)    │   cache     │   Injector   │
                              └──────┬───────┘             └──────────────┘
                                     │
                          cache miss │
                                     ▼
                              ┌──────────────┐   POST      ┌──────────────┐
                              │   Backend    │ ◀────────── │   Background │
                              │   /batch     │  /lookup    │   Worker     │
                              └──────┬───────┘             └──────────────┘
                                     │
                              ┌──────▼───────┐
                              │   Inject     │
                              │   badges     │
                              └──────────────┘
```

### 3.3 Scoring Flow

```
┌──────────────┐   trigger    ┌──────────────┐  query     ┌──────────────┐
│   Scheduled  │ ──────────→  │   Scoring    │ ────────→  │   Neo4j      │
│   Job / API  │              │   Service    │  graph     │   (export)   │
└──────────────┘              └──────────────┘            └──────┬───────┘
                                                                 │
                              ┌──────────────┐  PageRank   ┌─────▼────────┐
                              │   NetworkX   │ ◀────────── │   Graph      │
                              │   (calc)     │             │   Data       │
                              └──────┬───────┘             └──────────────┘
                                     │
                              ┌──────▼───────┐
                              │   Update     │
                              │   scores     │
                              │   in Neo4j   │
                              └──────────────┘
```

## 4. API Endpoints

### Core Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Health check |
| POST | `/api/users/classify` | Classify user as troll |
| POST | `/api/users/batch-lookup` | Get scores for multiple users |
| PUT | `/api/users/{id}/whitelist` | Whitelist user |
| POST | `/api/tweets/flag` | Flag tweet |
| POST | `/api/import/twitter-list` | Import from Twitter list |
| POST | `/api/import/botometer` | Check user with Botometer |
| POST | `/api/scoring/recalculate` | Trigger PageRank |
| GET | `/api/scoring/status` | Get scoring status |
| GET | `/api/export/users` | Export users (CSV/JSON) |

### OpenAPI Documentation

Automatycznie generowana przez FastAPI:
- Swagger UI: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`

## 5. Security Considerations

### 5.1 Local-Only Architecture

- **Backend** działa tylko na localhost
- **Neo4j** dostępny tylko lokalnie
- **Brak zewnętrznej komunikacji** (poza opcjonalnym Botometer API)

### 5.2 Data Privacy

- Wszystkie dane przechowywane lokalnie
- Brak telemetrii
- Możliwość pełnego eksportu i usunięcia danych
- Nie przechowujemy pełnej treści tweetów (tylko metadata)

### 5.3 Extension Permissions

```json
{
  "permissions": [
    "storage",
    "activeTab"
  ],
  "host_permissions": [
    "https://twitter.com/*",
    "https://x.com/*",
    "http://localhost:8000/*"
  ]
}
```

## 6. Deployment Architecture

### Development

```
┌─────────────────┐     ┌─────────────────┐
│  Extension      │     │  Backend        │
│  (npm run dev)  │     │  (uvicorn)      │
│  localhost:3000 │     │  localhost:8000 │
└────────┬────────┘     └────────┬────────┘
         │                       │
         └───────────┬───────────┘
                     │
              ┌──────▼──────┐
              │   Neo4j     │
              │   Docker    │
              │   :7474/:7687│
              └─────────────┘
```

### Production (Local)

```
┌─────────────────┐     ┌─────────────────┐
│  Extension      │     │  Backend        │
│  (packed .crx)  │     │  Docker         │
│                 │     │  localhost:8000 │
└────────┬────────┘     └────────┬────────┘
         │                       │
         └───────────┬───────────┘
                     │
              ┌──────▼──────┐
              │   Neo4j     │
              │   Docker    │
              │   :7474/:7687│
              └─────────────┘
```

## 7. Technology Stack Summary

| Layer | Technology | Version |
|-------|------------|---------|
| Extension UI | React | 18.x |
| Extension Build | Vite | 5.x |
| Extension Types | TypeScript | 5.x |
| Extension i18n | i18next | 23.x |
| Backend Framework | FastAPI | 0.109.x |
| Backend Runtime | Python | 3.11+ |
| Graph Algorithms | NetworkX | 3.x |
| Database | Neo4j | 5.x |
| Containerization | Docker | 24.x |
| Package Manager (Py) | Poetry | 1.7.x |
| Package Manager (JS) | npm | 10.x |

## 8. Related Documentation

- [Data Model](./data-model.md)
- [API Specification](./api-specification.md)
- [Extension Architecture](./extension-architecture.md)
- [Scoring Algorithm](./scoring-algorithm.md)
