# ADR-007: Testing Strategy

**Status**: Accepted
**Date**: 2025-12-26
**Participants**: Development Team

---

## Context

The TrollHunter project has grown to include:
- FastAPI backend with 7 route modules
- Chrome extension with content scripts, popup, and background service worker
- Neo4j database integration
- PageRank scoring algorithm

Testing is essential for maintaining code quality and preventing regressions as the project evolves.

---

## Options Considered

### Option 1: No Tests (Current State)
**Pros**:
- Faster initial development
- No test maintenance overhead

**Cons**:
- High risk of regressions
- Difficult to refactor safely
- No documentation of expected behavior

### Option 2: Unit Tests Only
**Pros**:
- Fast execution
- Easy to write and maintain
- Good for testing business logic

**Cons**:
- May miss integration issues
- Mock-heavy tests can be brittle

### Option 3: Integration Tests Only
**Pros**:
- Tests real interactions
- Catches integration issues

**Cons**:
- Slow execution
- Complex setup (requires database)
- Harder to pinpoint failures

### Option 4: Layered Testing (Recommended)
**Pros**:
- Unit tests for logic
- Integration tests for critical paths
- Good balance of speed and coverage

**Cons**:
- More initial setup work

---

## Decision

We adopt **Option 4: Layered Testing** with the following structure:

### Backend (Python/FastAPI)

**Framework**: pytest + pytest-asyncio + httpx

**Test Categories**:

1. **Unit Tests** (fast, mocked)
   - API route handlers with mocked Neo4j driver
   - PageRank algorithm logic
   - Bot detection heuristics

2. **Integration Tests** (slower, real database)
   - Full request/response cycle
   - Database operations
   - Marked with `@pytest.mark.integration`

**Directory Structure**:
```
backend/tests/
├── conftest.py          # Shared fixtures
├── test_users.py        # User API tests
├── test_interactions.py # Interaction tests
├── test_scoring.py      # PageRank tests
├── test_imports.py      # Import tests
└── test_exports.py      # Export tests
```

### Extension (TypeScript/React)

**Framework**: Jest + @testing-library/react

**Test Categories**:

1. **Unit Tests**
   - API client functions
   - Utility functions
   - DOM parsers

2. **Component Tests**
   - React popup components
   - Isolated component behavior

**Directory Structure**:
```
extension/src/__tests__/
├── api.test.ts
├── interaction-parser.test.ts
└── components/
    └── App.test.tsx
```

---

## Implementation

### Backend Test Setup

1. **pytest configuration** in `conftest.py`:
   - Mock Neo4j driver fixture
   - AsyncClient fixture for API testing
   - Sample data factories

2. **Running tests**:
   ```bash
   cd backend
   pytest -v                    # All tests
   pytest -m "not integration"  # Unit tests only
   pytest --cov=src             # With coverage
   ```

### Extension Test Setup

1. **Jest configuration**:
   - Transform TypeScript with ts-jest
   - Mock Chrome API
   - Mock fetch for API tests

2. **Running tests**:
   ```bash
   cd extension
   npm test                    # All tests
   npm test -- --coverage      # With coverage
   ```

---

## Consequences

### Positive
- Increased confidence in code changes
- Documentation through test cases
- Easier refactoring
- CI/CD integration possible

### Negative
- Initial time investment for test infrastructure
- Ongoing maintenance of test code
- Need to keep mocks synchronized with actual APIs

---

## Test Coverage Goals

| Component | Target Coverage |
|-----------|-----------------|
| Backend API routes | 80% |
| PageRank algorithm | 90% |
| Extension API client | 70% |
| DOM parsers | 60% |

---

## Related Documents

- `backend/tests/README.md` - Backend test documentation
- `extension/jest.config.js` - Jest configuration (when created)
