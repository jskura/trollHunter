# TrollHunter Documentation

> **Last Updated**: 2024-12-25

## Overview

This directory contains all project documentation organized by category.

## Directory Structure

```
docs/
├── architecture/           # System architecture documents
├── decisions/              # Architecture Decision Records (ADR)
├── requirements/           # Functional requirements (FR)
├── tdd/                    # Technical Design Documents
├── guides/                 # How-to guides and tutorials
└── README.md               # This file - documentation index
```

## Documentation Categories

### Architecture (`architecture/`)

High-level system design and data models.

| Document | Description |
|----------|-------------|
| [system-overview.md](architecture/system-overview.md) | System components, data flows, deployment |
| [data-model.md](architecture/data-model.md) | Neo4j graph schema, node/relationship definitions |

### Architecture Decision Records (`decisions/`)

Documents capturing important architectural decisions using ADR format.

| ADR | Title | Status |
|-----|-------|--------|
| [ADR-001](decisions/ADR-001-database-neo4j.md) | Database: Neo4j | Accepted |
| [ADR-002](decisions/ADR-002-backend-python-fastapi.md) | Backend: Python + FastAPI | Accepted |
| [ADR-003](decisions/ADR-003-data-source-dom-scraping.md) | Data Source: DOM Scraping | Accepted |
| [ADR-004](decisions/ADR-004-scoring-pagerank.md) | Scoring: PageRank | Accepted |
| [ADR-005](decisions/ADR-005-import-sources.md) | Import Sources | Accepted |

See also: [DECISION_LOG.md](decisions/DECISION_LOG.md) for session-by-session decisions.

### Functional Requirements (`requirements/`)

Detailed feature specifications.

| FR | Title | Priority | Phase |
|----|-------|----------|-------|
| [FR-001](requirements/FR-001-tweet-selection.md) | Tweet Selection & Flagging | High | MVP |
| [FR-002](requirements/FR-002-user-classification.md) | User Classification | High | MVP |
| [FR-003](requirements/FR-003-graph-scoring.md) | Graph Scoring (PageRank) | High | Phase 5 |
| [FR-004](requirements/FR-004-overlay.md) | Visual Overlay | High | MVP |
| [FR-005](requirements/FR-005-import-lists.md) | Import External Lists | Medium | Phase 4 |
| [FR-006](requirements/FR-006-export.md) | Export Data | Low | Phase 6 |

### Technical Design Documents (`tdd/`)

Detailed technical designs for features before implementation.

| TDD | Title | Status |
|-----|-------|--------|
| [TDD-001](tdd/TDD-001-context-detection.md) | Context Detection Feature | Draft |

### Guides (`guides/`)

How-to guides and tutorials for common tasks.

*Coming soon*

## Documentation Standards

### ADR Format

```markdown
# ADR-XXX: Title

> **Status**: Proposed | Accepted | Deprecated | Superseded
> **Date**: YYYY-MM-DD
> **Participants**: Names

## Context
Why we need to make this decision

## Options Considered
### Option 1: Name
- Pros
- Cons

## Decision
What we chose and why

## Consequences
### Positive
### Negative
```

### FR Format

```markdown
# FR-XXX: Title

> **Status**: Draft | Review | Approved
> **Priority**: High | Medium | Low
> **Phase**: MVP | Phase N

## Description
What the feature does

## Requirements
### FR-XXX.1: Sub-requirement
Acceptance criteria

## API Contract
Endpoints, request/response

## UI Mockups
ASCII or image mockups
```

### TDD Format

```markdown
# TDD-XXX: Title

> **Status**: Draft | Approved | Implemented
> **Date**: YYYY-MM-DD
> **Author**: Name

## Overview
What we're building

## Goals
- Goal 1
- Goal 2

## Technical Approach
How we'll build it

## Components
Detailed component breakdown

## Data Flow
Sequence diagrams

## API Changes
New/modified endpoints

## Testing Strategy
How to test
```

## Related Files

- [README.md](../README.md) - Project overview
- [TODO.md](../TODO.md) - Task tracking
- [DIRECTORY_STRUCTURE.md](../DIRECTORY_STRUCTURE.md) - Project structure
