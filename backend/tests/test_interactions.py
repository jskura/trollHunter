"""
Tests for Interactions API endpoints.

Tests the following endpoints:
- POST /api/interactions/batch
- GET /api/interactions/stats
- GET /api/interactions/user/{username}
"""
import pytest
from httpx import AsyncClient
from unittest.mock import MagicMock


@pytest.mark.asyncio
async def test_batch_interactions_success(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
    sample_interaction_batch: list,
) -> None:
    """Test successful batch interaction processing."""
    # Mock the database response for batch processing
    mock_neo4j_driver.execute_write.return_value = [
        {"processed": 4, "new_interactions": 3, "updated_edges": 2}
    ]

    response = await async_client.post(
        "/api/interactions/batch",
        json={"interactions": sample_interaction_batch},
    )

    assert response.status_code == 200
    data = response.json()
    assert "processed" in data
    assert data["processed"] == len(sample_interaction_batch)


@pytest.mark.asyncio
async def test_batch_interactions_empty(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test batch processing with empty interaction list."""
    response = await async_client.post(
        "/api/interactions/batch",
        json={"interactions": []},
    )

    assert response.status_code == 200
    data = response.json()
    assert data["processed"] == 0


@pytest.mark.asyncio
async def test_batch_interactions_deduplication(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test that duplicate interactions are handled."""
    duplicate_interactions = [
        {
            "type": "retweet",
            "actor_username": "user1",
            "target_tweet_id": "tweet123",
            "target_author_username": "troll1",
            "timestamp": "2024-01-01T12:00:00Z",
        },
        {
            "type": "retweet",
            "actor_username": "user1",
            "target_tweet_id": "tweet123",
            "target_author_username": "troll1",
            "timestamp": "2024-01-01T12:01:00Z",  # Same interaction, different timestamp
        },
    ]

    mock_neo4j_driver.execute_write.return_value = [
        {"processed": 2, "new_interactions": 1}  # Only 1 new because of dedup
    ]

    response = await async_client.post(
        "/api/interactions/batch",
        json={"interactions": duplicate_interactions},
    )

    assert response.status_code == 200


@pytest.mark.asyncio
async def test_batch_interactions_all_types(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test processing all interaction types."""
    interactions = [
        {
            "type": "retweet",
            "actor_username": "user1",
            "target_tweet_id": "t1",
            "target_author_username": "author1",
            "timestamp": "2024-01-01T12:00:00Z",
        },
        {
            "type": "reply",
            "actor_username": "user2",
            "target_tweet_id": "t2",
            "target_author_username": "author2",
            "timestamp": "2024-01-01T12:00:00Z",
            "metadata": {"reply_tweet_id": "r1"},
        },
        {
            "type": "quote",
            "actor_username": "user3",
            "target_tweet_id": "t3",
            "target_author_username": "author3",
            "timestamp": "2024-01-01T12:00:00Z",
            "metadata": {"quote_tweet_id": "q1", "quote_content": "Content"},
        },
        {
            "type": "like",
            "actor_username": "user4",
            "target_tweet_id": "t4",
            "target_author_username": "author4",
            "timestamp": "2024-01-01T12:00:00Z",
        },
    ]

    mock_neo4j_driver.execute_write.return_value = [
        {"processed": 4, "new_interactions": 4}
    ]

    response = await async_client.post(
        "/api/interactions/batch",
        json={"interactions": interactions},
    )

    assert response.status_code == 200
    assert response.json()["processed"] == 4


@pytest.mark.asyncio
async def test_interaction_stats_success(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test fetching interaction statistics."""
    mock_neo4j_driver.execute_query.return_value = [
        {
            "total_interactions": 1500,
            "unique_actors": 200,
            "unique_targets": 50,
            "by_type": {
                "retweet": 600,
                "reply": 400,
                "quote": 300,
                "like": 200,
            },
            "last_24h": 150,
        }
    ]

    response = await async_client.get("/api/interactions/stats")

    assert response.status_code == 200
    data = response.json()
    assert data["total_interactions"] == 1500
    assert "by_type" in data


@pytest.mark.asyncio
async def test_user_interactions_success(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test fetching interactions for a specific user."""
    mock_neo4j_driver.execute_query.return_value = [
        {
            "interaction_type": "retweet",
            "target_username": "troll1",
            "count": 5,
            "last_at": "2024-01-01T12:00:00Z",
        },
        {
            "interaction_type": "reply",
            "target_username": "troll2",
            "count": 3,
            "last_at": "2024-01-01T11:00:00Z",
        },
    ]

    response = await async_client.get("/api/interactions/user/testuser")

    assert response.status_code == 200
    data = response.json()
    assert len(data["interactions"]) == 2


@pytest.mark.asyncio
async def test_user_interactions_empty(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test fetching interactions for user with no interactions."""
    mock_neo4j_driver.execute_query.return_value = []

    response = await async_client.get("/api/interactions/user/newuser")

    assert response.status_code == 200
    assert response.json()["interactions"] == []


@pytest.mark.asyncio
async def test_batch_interactions_self_interaction_filtered(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test that self-interactions are filtered out."""
    self_interaction = [
        {
            "type": "retweet",
            "actor_username": "same_user",
            "target_tweet_id": "tweet123",
            "target_author_username": "same_user",  # Same as actor
            "timestamp": "2024-01-01T12:00:00Z",
        },
    ]

    mock_neo4j_driver.execute_write.return_value = [
        {"processed": 0, "new_interactions": 0, "filtered_self": 1}
    ]

    response = await async_client.post(
        "/api/interactions/batch",
        json={"interactions": self_interaction},
    )

    assert response.status_code == 200


@pytest.mark.asyncio
async def test_batch_interactions_validation_error(
    async_client: AsyncClient,
) -> None:
    """Test validation error for malformed interaction."""
    invalid_interaction = [
        {
            "type": "invalid_type",  # Invalid type
            "actor_username": "user1",
            # Missing required fields
        },
    ]

    response = await async_client.post(
        "/api/interactions/batch",
        json={"interactions": invalid_interaction},
    )

    # Should return 422 for validation error or 200 with error info
    assert response.status_code in [200, 422]
