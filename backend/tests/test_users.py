"""
Tests for User API endpoints.

Tests the following endpoints:
- POST /api/users/classify
- POST /api/users/batch-lookup
- PUT /api/users/{twitter_id}/whitelist
- GET /api/users/recent-trolls
- GET /api/users/{twitter_id}/history
"""
import pytest
from httpx import AsyncClient
from unittest.mock import MagicMock

from tests.conftest import Neo4jTestHelper


@pytest.mark.asyncio
async def test_classify_user_success(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
    sample_classify_request: dict,
    neo4j_helper: Neo4jTestHelper,
) -> None:
    """Test successful user classification."""
    # Setup mock
    mock_neo4j_driver.execute_write.return_value = neo4j_helper.mock_classify_response(
        sample_classify_request["twitter_id"],
        troll_score=1.0,
        status="confirmed",
    )

    # Make request
    response = await async_client.post(
        "/api/users/classify",
        json=sample_classify_request,
    )

    # Assert
    assert response.status_code == 200
    data = response.json()
    assert data["user_id"] == sample_classify_request["twitter_id"]
    assert data["troll_score"] == 1.0
    assert data["status"] == "confirmed"
    assert "classification_id" in data


@pytest.mark.asyncio
async def test_classify_user_minimal_data(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
    neo4j_helper: Neo4jTestHelper,
) -> None:
    """Test classification with minimal required data."""
    request = {
        "twitter_id": "999",
        "username": "minimal_user",
        "classification": {
            "source": "manual",
        },
    }

    mock_neo4j_driver.execute_write.return_value = neo4j_helper.mock_classify_response(
        "999", troll_score=1.0, status="confirmed"
    )

    response = await async_client.post("/api/users/classify", json=request)

    assert response.status_code == 200
    assert response.json()["user_id"] == "999"


@pytest.mark.asyncio
async def test_classify_user_algorithm_source(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
    neo4j_helper: Neo4jTestHelper,
) -> None:
    """Test classification from algorithm (suspected, not confirmed)."""
    request = {
        "twitter_id": "888",
        "username": "algo_detected",
        "classification": {
            "source": "algorithm",
            "confidence": 0.75,
        },
    }

    mock_neo4j_driver.execute_write.return_value = neo4j_helper.mock_classify_response(
        "888", troll_score=0.75, status="suspected"
    )

    response = await async_client.post("/api/users/classify", json=request)

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "suspected"
    assert data["troll_score"] == 0.75


@pytest.mark.asyncio
async def test_classify_user_db_failure(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
    sample_classify_request: dict,
) -> None:
    """Test handling of database failure during classification."""
    mock_neo4j_driver.execute_write.return_value = []  # Empty result = failure

    response = await async_client.post(
        "/api/users/classify",
        json=sample_classify_request,
    )

    assert response.status_code == 500
    assert "Failed to classify user" in response.json()["detail"]


@pytest.mark.asyncio
async def test_batch_lookup_success(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
    neo4j_helper: Neo4jTestHelper,
) -> None:
    """Test successful batch user lookup."""
    usernames = ["troll1", "troll2", "clean_user"]
    scores = {"troll1": 0.85, "troll2": 0.45}

    mock_neo4j_driver.execute_query.return_value = neo4j_helper.mock_batch_lookup_response(
        usernames, scores
    )

    response = await async_client.post(
        "/api/users/batch-lookup",
        json={"usernames": usernames},
    )

    assert response.status_code == 200
    data = response.json()
    assert "users" in data
    assert data["users"]["troll1"]["troll_score"] == 0.85
    assert data["users"]["troll2"]["troll_score"] == 0.45
    assert data["users"]["clean_user"] is None


@pytest.mark.asyncio
async def test_batch_lookup_empty_list(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test batch lookup with empty username list."""
    response = await async_client.post(
        "/api/users/batch-lookup",
        json={"usernames": []},
    )

    assert response.status_code == 200
    assert response.json()["users"] == {}
    # Should not call database for empty list
    mock_neo4j_driver.execute_query.assert_not_called()


@pytest.mark.asyncio
async def test_batch_lookup_whitelisted_user(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test that whitelisted users return score 0."""
    mock_neo4j_driver.execute_query.return_value = [
        {
            "username": "whitelisted_user",
            "troll_score": 0.9,  # Was high score
            "status": "confirmed",
            "source": "manual",
            "classified_at": "2024-01-01T00:00:00Z",
            "is_whitelisted": True,  # But now whitelisted
        }
    ]

    response = await async_client.post(
        "/api/users/batch-lookup",
        json={"usernames": ["whitelisted_user"]},
    )

    assert response.status_code == 200
    user = response.json()["users"]["whitelisted_user"]
    assert user["troll_score"] == 0.0
    assert user["status"] == "whitelisted"


@pytest.mark.asyncio
async def test_whitelist_user_success(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test successful user whitelisting."""
    mock_neo4j_driver.execute_write.return_value = [
        {"user_id": "123", "is_whitelisted": True}
    ]

    response = await async_client.put(
        "/api/users/123/whitelist",
        json={"reason": "Known journalist"},
    )

    assert response.status_code == 200
    data = response.json()
    assert data["user_id"] == "123"
    assert data["is_whitelisted"] is True
    assert "whitelisted_at" in data


@pytest.mark.asyncio
async def test_whitelist_user_not_found(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test whitelisting a non-existent user."""
    mock_neo4j_driver.execute_write.return_value = []  # User not found

    response = await async_client.put(
        "/api/users/nonexistent/whitelist",
        json={"reason": "Test"},
    )

    assert response.status_code == 404
    assert "User not found" in response.json()["detail"]


@pytest.mark.asyncio
async def test_recent_trolls_success(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
    neo4j_helper: Neo4jTestHelper,
) -> None:
    """Test fetching recent trolls."""
    mock_neo4j_driver.execute_query.return_value = neo4j_helper.mock_recent_trolls_response(5)

    response = await async_client.get("/api/users/recent-trolls")

    assert response.status_code == 200
    data = response.json()
    assert "users" in data
    assert len(data["users"]) == 5
    # Check ordering (highest score first)
    assert data["users"][0]["troll_score"] >= data["users"][1]["troll_score"]


@pytest.mark.asyncio
async def test_recent_trolls_with_limit(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
    neo4j_helper: Neo4jTestHelper,
) -> None:
    """Test fetching recent trolls with custom limit."""
    mock_neo4j_driver.execute_query.return_value = neo4j_helper.mock_recent_trolls_response(3)

    response = await async_client.get("/api/users/recent-trolls?limit=3")

    assert response.status_code == 200
    assert len(response.json()["users"]) == 3


@pytest.mark.asyncio
async def test_recent_trolls_empty(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test fetching recent trolls when none exist."""
    mock_neo4j_driver.execute_query.return_value = []

    response = await async_client.get("/api/users/recent-trolls")

    assert response.status_code == 200
    assert response.json()["users"] == []


@pytest.mark.asyncio
async def test_user_history_success(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test fetching user classification history."""
    mock_neo4j_driver.execute_query.return_value = [
        {
            "username": "test_user",
            "current_score": 0.85,
            "current_status": "confirmed",
            "history": [
                {
                    "timestamp": "2024-01-01T00:00:00Z",
                    "source": "manual",
                    "reason": "First classification",
                    "confidence": 0.9,
                    "is_active": True,
                },
                {
                    "timestamp": "2023-12-01T00:00:00Z",
                    "source": "algorithm",
                    "reason": None,
                    "confidence": 0.6,
                    "is_active": False,
                },
            ],
        }
    ]

    response = await async_client.get("/api/users/123/history")

    assert response.status_code == 200
    data = response.json()
    assert data["user_id"] == "123"
    assert data["username"] == "test_user"
    assert data["current_score"] == 0.85
    assert len(data["history"]) == 2


@pytest.mark.asyncio
async def test_user_history_not_found(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test fetching history for non-existent user."""
    mock_neo4j_driver.execute_query.return_value = []

    response = await async_client.get("/api/users/nonexistent/history")

    assert response.status_code == 404
    assert "User not found" in response.json()["detail"]


@pytest.mark.asyncio
async def test_classify_user_validation_error(
    async_client: AsyncClient,
) -> None:
    """Test validation error for missing required fields."""
    response = await async_client.post(
        "/api/users/classify",
        json={"username": "only_username"},  # Missing twitter_id and classification
    )

    assert response.status_code == 422  # Validation error
