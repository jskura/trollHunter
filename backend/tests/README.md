# TrollHunter Backend Tests

This directory contains the test suite for the TrollHunter backend API.

## Test Structure

```
tests/
├── conftest.py           # Shared fixtures and configuration
├── test_users.py         # User API endpoint tests
├── test_interactions.py  # Interaction batch processing tests
├── test_scoring.py       # PageRank scoring tests
├── test_imports.py       # Import functionality tests
├── test_exports.py       # Export functionality tests
└── README.md             # This file
```

## Running Tests

```bash
# From backend directory
cd backend

# Install test dependencies
pip install -r requirements.txt

# Run all tests
pytest

# Run with verbose output
pytest -v

# Run specific test file
pytest tests/test_users.py

# Run with coverage
pytest --cov=src --cov-report=html

# Run only async tests
pytest -m asyncio
```

## Test Categories

### Unit Tests
- Mock Neo4j driver to test API logic in isolation
- Fast execution, no external dependencies
- Located in each `test_*.py` file

### Integration Tests (Future)
- Use real Neo4j test instance
- Slower but more comprehensive
- Marked with `@pytest.mark.integration`

## Fixtures

Key fixtures defined in `conftest.py`:

- `async_client` - AsyncClient for testing FastAPI endpoints
- `mock_neo4j_driver` - Mocked Neo4j driver
- `sample_user_data` - Sample user test data
- `sample_classification` - Sample classification test data
- `sample_interaction_batch` - Sample interaction batch
- `neo4j_helper` - Helper class for creating mock responses

## Writing Tests

```python
import pytest

@pytest.mark.asyncio
async def test_example(async_client, mock_neo4j_driver, neo4j_helper):
    # Setup mock response
    mock_neo4j_driver.execute_write.return_value = neo4j_helper.mock_classify_response(
        "123", troll_score=0.9
    )

    # Make request
    response = await async_client.post("/api/users/classify", json={...})

    # Assert
    assert response.status_code == 200
    assert response.json()["troll_score"] == 0.9
```
