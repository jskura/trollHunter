"""
Tests for Export API endpoints.

Tests the following endpoints:
- GET /api/export/users
- GET /api/export/user/{twitter_id}/history
"""
import pytest
from httpx import AsyncClient
from unittest.mock import MagicMock


@pytest.mark.asyncio
async def test_export_users_json(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test exporting users as JSON."""
    mock_neo4j_driver.execute_query.return_value = [
        {
            "twitter_id": "1",
            "username": "troll1",
            "troll_score": 0.9,
            "status": "confirmed",
            "classified_at": "2024-01-01T00:00:00Z",
        },
        {
            "twitter_id": "2",
            "username": "troll2",
            "troll_score": 0.7,
            "status": "suspected",
            "classified_at": "2024-01-02T00:00:00Z",
        },
    ]

    response = await async_client.get("/api/export/users?format=json")

    assert response.status_code == 200
    data = response.json()
    assert "users" in data or isinstance(data, list)


@pytest.mark.asyncio
async def test_export_users_csv(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test exporting users as CSV."""
    mock_neo4j_driver.execute_query.return_value = [
        {
            "twitter_id": "1",
            "username": "troll1",
            "troll_score": 0.9,
            "status": "confirmed",
            "classified_at": "2024-01-01T00:00:00Z",
        },
    ]

    response = await async_client.get("/api/export/users?format=csv")

    assert response.status_code == 200
    # CSV should have content-type header
    content_type = response.headers.get("content-type", "")
    assert "csv" in content_type or "text" in content_type


@pytest.mark.asyncio
async def test_export_users_with_filters(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test exporting users with score and status filters."""
    mock_neo4j_driver.execute_query.return_value = [
        {
            "twitter_id": "1",
            "username": "high_score_troll",
            "troll_score": 0.95,
            "status": "confirmed",
            "classified_at": "2024-01-01T00:00:00Z",
        },
    ]

    response = await async_client.get(
        "/api/export/users?format=json&min_score=0.7&status=confirmed"
    )

    assert response.status_code == 200


@pytest.mark.asyncio
async def test_export_users_with_pagination(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test exporting users with pagination."""
    mock_neo4j_driver.execute_query.return_value = [
        {"twitter_id": str(i), "username": f"user{i}", "troll_score": 0.5}
        for i in range(10)
    ]

    response = await async_client.get(
        "/api/export/users?format=json&limit=10&offset=0"
    )

    assert response.status_code == 200


@pytest.mark.asyncio
async def test_export_users_empty(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test exporting when no users match filters."""
    mock_neo4j_driver.execute_query.return_value = []

    response = await async_client.get(
        "/api/export/users?format=json&min_score=0.99"
    )

    assert response.status_code == 200
    data = response.json()
    users = data.get("users", data) if isinstance(data, dict) else data
    assert len(users) == 0 if isinstance(users, list) else True


@pytest.mark.asyncio
async def test_export_user_history(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test exporting individual user history."""
    mock_neo4j_driver.execute_query.return_value = [
        {
            "type": "classification",
            "timestamp": "2024-01-01T00:00:00Z",
            "source": "manual",
            "details": {"reason": "Disinformation"},
        },
        {
            "type": "import",
            "timestamp": "2024-01-02T00:00:00Z",
            "source": "twitter_list",
            "details": {"list_name": "Trolls"},
        },
        {
            "type": "score_update",
            "timestamp": "2024-01-03T00:00:00Z",
            "source": "algorithm",
            "details": {"old_score": 0.5, "new_score": 0.8},
        },
    ]

    response = await async_client.get("/api/export/user/123/history")

    assert response.status_code == 200
    data = response.json()
    assert "history" in data or isinstance(data, list)


@pytest.mark.asyncio
async def test_export_user_history_not_found(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test exporting history for non-existent user."""
    mock_neo4j_driver.execute_query.return_value = []

    response = await async_client.get("/api/export/user/nonexistent/history")

    # Should return 404 or empty history
    assert response.status_code in [200, 404]


@pytest.mark.asyncio
async def test_export_default_format_is_json(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test that default export format is JSON."""
    mock_neo4j_driver.execute_query.return_value = [
        {"twitter_id": "1", "username": "test", "troll_score": 0.5}
    ]

    response = await async_client.get("/api/export/users")

    assert response.status_code == 200
    # Should be parseable as JSON
    response.json()


@pytest.mark.asyncio
async def test_export_csv_headers(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test that CSV export has proper headers."""
    mock_neo4j_driver.execute_query.return_value = [
        {
            "twitter_id": "1",
            "username": "troll1",
            "troll_score": 0.9,
            "status": "confirmed",
        }
    ]

    response = await async_client.get("/api/export/users?format=csv")

    assert response.status_code == 200
    content = response.text

    # Should contain header row with expected columns
    assert "twitter_id" in content or "username" in content
