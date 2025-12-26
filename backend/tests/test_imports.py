"""
Tests for Import API endpoints.

Tests the following endpoints:
- POST /api/import/twitter-list
- POST /api/import/botometer
- POST /api/import/bot-check
- GET /api/import/history
- DELETE /api/import/{import_id}
"""
import pytest
from httpx import AsyncClient
from unittest.mock import MagicMock, patch


@pytest.mark.asyncio
async def test_import_twitter_list_success(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test successful Twitter list import."""
    mock_neo4j_driver.execute_write.return_value = [
        {"import_id": "imp-123", "users_imported": 50}
    ]

    list_data = {
        "list_id": "list123",
        "list_name": "Russian Trolls",
        "users": [
            {"username": "troll1", "twitter_id": "1"},
            {"username": "troll2", "twitter_id": "2"},
        ],
        "source_url": "https://twitter.com/i/lists/123",
        "credibility": 0.8,
    }

    response = await async_client.post(
        "/api/import/twitter-list",
        json=list_data,
    )

    assert response.status_code == 200
    data = response.json()
    assert "import_id" in data or "imported" in data


@pytest.mark.asyncio
async def test_import_twitter_list_empty(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test importing empty list."""
    list_data = {
        "list_id": "empty_list",
        "list_name": "Empty List",
        "users": [],
        "credibility": 0.5,
    }

    response = await async_client.post(
        "/api/import/twitter-list",
        json=list_data,
    )

    assert response.status_code == 200
    data = response.json()
    # Should report 0 imported
    assert data.get("imported", data.get("users_imported", 0)) == 0


@pytest.mark.asyncio
async def test_bot_check_with_heuristics(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test bot check using local heuristics."""
    user_data = {
        "username": "suspicious_bot",
        "twitter_id": "999",
        "profile": {
            "display_name": "Bot12345",
            "bio": "",
            "followers_count": 5,
            "following_count": 5000,
            "tweets_count": 10000,
            "account_created_at": "2024-01-01T00:00:00Z",
            "default_profile_image": True,
        },
    }

    mock_neo4j_driver.execute_write.return_value = [
        {"user_id": "999", "bot_score": 0.85}
    ]

    response = await async_client.post(
        "/api/import/bot-check",
        json=user_data,
    )

    assert response.status_code == 200
    data = response.json()
    # High bot score expected due to suspicious signals
    assert "bot_score" in data or "score" in data


@pytest.mark.asyncio
async def test_bot_check_clean_account(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test bot check for legitimate account."""
    user_data = {
        "username": "real_person",
        "twitter_id": "111",
        "profile": {
            "display_name": "Real Person",
            "bio": "Just a normal person sharing thoughts",
            "followers_count": 500,
            "following_count": 300,
            "tweets_count": 1000,
            "account_created_at": "2015-01-01T00:00:00Z",
            "default_profile_image": False,
        },
    }

    mock_neo4j_driver.execute_write.return_value = [
        {"user_id": "111", "bot_score": 0.15}
    ]

    response = await async_client.post(
        "/api/import/bot-check",
        json=user_data,
    )

    assert response.status_code == 200
    data = response.json()
    # Low bot score expected
    bot_score = data.get("bot_score", data.get("score", 0))
    assert bot_score < 0.5


@pytest.mark.asyncio
async def test_import_history_success(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test fetching import history."""
    mock_neo4j_driver.execute_query.return_value = [
        {
            "id": "imp-1",
            "source_type": "twitter_list",
            "source_name": "Russian Trolls",
            "imported_at": "2024-01-01T00:00:00Z",
            "user_count": 100,
            "credibility_score": 0.8,
        },
        {
            "id": "imp-2",
            "source_type": "botometer",
            "source_name": "Bot Detection",
            "imported_at": "2024-01-02T00:00:00Z",
            "user_count": 25,
            "credibility_score": 0.9,
        },
    ]

    response = await async_client.get("/api/import/history")

    assert response.status_code == 200
    data = response.json()
    assert "imports" in data or isinstance(data, list)


@pytest.mark.asyncio
async def test_import_history_empty(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test import history when no imports exist."""
    mock_neo4j_driver.execute_query.return_value = []

    response = await async_client.get("/api/import/history")

    assert response.status_code == 200


@pytest.mark.asyncio
async def test_revert_import_success(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test reverting an import."""
    mock_neo4j_driver.execute_write.return_value = [
        {"deleted_users": 50, "deleted_relationships": 100}
    ]

    response = await async_client.delete("/api/import/imp-123")

    assert response.status_code == 200
    data = response.json()
    assert "deleted" in data or "reverted" in data or "success" in data


@pytest.mark.asyncio
async def test_revert_import_not_found(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test reverting non-existent import."""
    mock_neo4j_driver.execute_write.return_value = []

    response = await async_client.delete("/api/import/nonexistent")

    # Should return 404 or success with 0 deleted
    assert response.status_code in [200, 404]


class TestBotHeuristics:
    """Unit tests for local bot detection heuristics."""

    def test_follower_ratio_suspicious(self) -> None:
        """Test detection of suspicious follower/following ratio."""
        from src.api.routes.imports import calculate_follower_ratio_score

        # Very low ratio (following >> followers)
        score = calculate_follower_ratio_score(10, 10000)
        assert score > 0.5  # Should be flagged

    def test_follower_ratio_normal(self) -> None:
        """Test normal follower/following ratio."""
        from src.api.routes.imports import calculate_follower_ratio_score

        # Normal ratio
        score = calculate_follower_ratio_score(1000, 500)
        assert score < 0.3  # Should not be flagged

    def test_tweet_volume_suspicious(self) -> None:
        """Test detection of suspicious tweet volume."""
        from src.api.routes.imports import calculate_tweet_volume_score

        # Very high volume for new account (30 days)
        score = calculate_tweet_volume_score(10000, 30)
        assert score > 0.5  # Should be flagged

    def test_default_profile_image(self) -> None:
        """Test detection of default profile image."""
        from src.api.routes.imports import calculate_profile_image_score

        score = calculate_profile_image_score(is_default=True)
        assert score > 0  # Should add to bot score

    def test_numeric_username_suffix(self) -> None:
        """Test detection of numeric username suffix."""
        from src.api.routes.imports import calculate_username_score

        score_numeric = calculate_username_score("user123456789")
        score_normal = calculate_username_score("real_person")

        assert score_numeric > score_normal
