# TrollHunter - Task List

> **Rule**: Each task is implemented individually, marked as done, and committed.
> **Last update**: 2025-12-26

---

## Phase 1: Foundation and Documentation [DONE]

- [x] Create project directory structure
- [x] ADR-001: Neo4j database selection
- [x] ADR-002: Python + FastAPI backend
- [x] ADR-003: DOM Scraping as data source
- [x] ADR-004: PageRank scoring algorithm
- [x] ADR-005: Import sources for lists
- [x] FR-001 to FR-006: Functional requirements documentation
- [x] System architecture documentation
- [x] docker-compose.yml with Neo4j
- [x] Backend skeleton (FastAPI)
- [x] Chrome Extension scaffold
- [x] Project README.md

---

## Phase 2: Chrome Extension MVP [DONE]

### 2.1 Backend - Completion
- [x] Add .env.example for configuration
- [x] Add requirements.txt (alternative to poetry.lock)
- [x] Initialize Neo4j schema (constraints, indexes) - scripts/init-neo4j.cypher + init_db.py

### 2.2 Extension - Build completion
- [x] Add missing config files (.gitignore, _locales)
- [x] Create placeholder icons (SVG + generation script)
- [x] Fix import paths (changed @ to relative paths)

### 2.3 Content Script - Full implementation [DONE]
- [x] Tweet parser implementation (tweet-parser.ts)
- [x] User parser implementation (user-parser.ts)
- [x] Tooltip on badge with details
- [x] "Flag" button on tweets
- [x] User classification dialog

### 2.4 Popup UI - Full implementation [DONE]
- [x] Recent trolls list
- [x] Manual troll addition form
- [x] List import panel (basic)
- [x] Settings panel

### 2.5 Extension ↔ Backend Communication [DONE]
- [x] Connection error handling
- [x] Retry logic (3 attempts with exponential backoff)
- [x] Offline queue (chrome.storage.local)

---

## Phase 3: Data Model and API [DONE]

- [x] Complete Neo4j schema (all nodes and relationships)
- [x] CRUD endpoints for Users, Tweets, Classifications
- [x] Interaction collection (RT, Quote, Reply) from DOM
- [x] Batch insert to Neo4j
- [x] Basic queries (get user score, get interactions)

---

## Phase 4: Import Lists [DONE]

- [x] Twitter Lists scraping (via extension)
- [x] Botometer API integration
- [x] TrollList node and IMPORTED_FROM relationship
- [x] Source credibility scoring
- [x] Deduplication and merge logic

---

## Phase 5: PageRank Scoring [DONE]

- [x] NetworkX integration in backend
- [x] Graph export from Neo4j to NetworkX
- [x] Personalized PageRank implementation
- [x] Edge weights (RT > Quote > Reply > Like)
- [x] Time decay factor
- [x] Batch scoring job
- [x] Score persistence in Neo4j

---

## Phase 6: UI/UX and Polish [DONE]

- [x] Color-coded score badges
- [x] Tooltip with details
- [x] Dashboard with statistics
- [x] Export own list (with modal and filters)
- [x] Settings panel
- [x] Error handling (error mapping, user-friendly messages)
- [x] Like interaction capture

---

## Phase 7: Testing and Quality [IN PROGRESS]

### 7.1 Backend Testing
- [x] Set up pytest infrastructure (conftest.py)
- [x] User API tests (test_users.py)
- [x] Interactions API tests (test_interactions.py)
- [x] Scoring API tests (test_scoring.py)
- [x] Imports API tests (test_imports.py)
- [x] Exports API tests (test_exports.py)

### 7.2 Extension Testing
- [ ] Set up Jest infrastructure
- [ ] API client tests
- [ ] Interaction parser tests

### 7.3 Logging and Observability
- [x] Structured logging (logging_config.py)
- [x] Replace print statements with logger
- [x] JSON formatter for production

---

## Phase 8: Future Improvements [TODO]

- [ ] Redis cache layer for score lookups
- [ ] Neo4j query optimization (EXPLAIN PROFILE)
- [ ] Service layer refactoring (separate from routes)
- [ ] Performance profiling
- [ ] User guide documentation
- [ ] Deployment guide

---

## Current Task

**Task**: Phase 7 - Testing and Quality
**Status**: IN PROGRESS
**Completed**:
- [x] Backend test infrastructure (pytest, conftest.py)
- [x] All backend API tests
- [x] Logging infrastructure
- [x] Error handling improvements

**Next Steps**:
1. Run backend tests: `cd backend && pytest -v`
2. Set up Jest for extension tests
3. Create user documentation
4. Git commit with all changes
