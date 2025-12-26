"""
Pytest configuration and fixtures for TrollHunter backend tests.

Provides:
- AsyncClient for testing FastAPI endpoints
- Neo4j mock/test fixtures
- Common test data factories
"""
import asyncio
from collections.abc import AsyncGenerator, Generator
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from httpx import ASGITransport, AsyncClient

from src.main import app
from src.db.neo4j import neo4j_driver


# Configure pytest-asyncio
pytest_plugins = ("pytest_asyncio",)


@pytest.fixture(scope="session")
def event_loop() -> Generator[asyncio.AbstractEventLoop, None, None]:
    """Create an event loop for the test session."""
    loop = asyncio.new_event_loop()
    yield loop
    loop.close()


@pytest.fixture
def mock_neo4j_driver() -> Generator[MagicMock, None, None]:
    """Mock the Neo4j driver for unit tests."""
    with patch.object(neo4j_driver, "execute_query", new_callable=AsyncMock) as mock_query, \
         patch.object(neo4j_driver, "execute_write", new_callable=AsyncMock) as mock_write, \
         patch.object(neo4j_driver, "verify_connectivity", new_callable=AsyncMock) as mock_verify:

        # Create a mock object that holds all mocks
        mock = MagicMock()
        mock.execute_query = mock_query
        mock.execute_write = mock_write
        mock.verify_connectivity = mock_verify

        yield mock


@pytest.fixture
async def async_client(mock_neo4j_driver: MagicMock) -> AsyncGenerator[AsyncClient, None]:
    """Create an async test client for the FastAPI app."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        yield client


@pytest.fixture
def sample_user_data() -> dict[str, Any]:
    """Sample user data for testing."""
    return {
        "twitter_id": "123456789",
        "username": "test_troll",
        "display_name": "Test Troll Account",
        "bio": "Suspicious account for testing",
        "followers_count": 10,
        "following_count": 1000,
    }


@pytest.fixture
def sample_classification() -> dict[str, Any]:
    """Sample classification data for testing."""
    return {
        "source": "manual",
        "reason": "Spreading disinformation",
        "evidence": ["Tweet 1 link", "Tweet 2 link"],
        "confidence": 0.9,
    }


@pytest.fixture
def sample_classify_request(
    sample_user_data: dict[str, Any],
    sample_classification: dict[str, Any],
) -> dict[str, Any]:
    """Sample classify user request."""
    return {
        "twitter_id": sample_user_data["twitter_id"],
        "username": sample_user_data["username"],
        "classification": sample_classification,
        "user_data": sample_user_data,
    }


@pytest.fixture
def sample_interaction_batch() -> list[dict[str, Any]]:
    """Sample batch of interactions for testing."""
    return [
        {
            "type": "retweet",
            "actor_username": "user1",
            "target_tweet_id": "tweet123",
            "target_author_username": "troll1",
            "timestamp": "2024-01-01T12:00:00Z",
        },
        {
            "type": "reply",
            "actor_username": "user2",
            "target_tweet_id": "tweet456",
            "target_author_username": "troll1",
            "timestamp": "2024-01-01T12:05:00Z",
            "metadata": {"reply_tweet_id": "tweet789"},
        },
        {
            "type": "quote",
            "actor_username": "user1",
            "target_tweet_id": "tweet456",
            "target_author_username": "troll2",
            "timestamp": "2024-01-01T12:10:00Z",
            "metadata": {
                "quote_tweet_id": "tweet999",
                "quote_content": "Look at this nonsense",
            },
        },
        {
            "type": "like",
            "actor_username": "user3",
            "target_tweet_id": "tweet123",
            "target_author_username": "troll1",
            "timestamp": "2024-01-01T12:15:00Z",
        },
    ]


@pytest.fixture
def mock_user_lookup_response() -> list[dict[str, Any]]:
    """Mock response from Neo4j for user lookup."""
    return [
        {
            "username": "troll1",
            "troll_score": 0.85,
            "status": "confirmed",
            "source": "manual",
            "classified_at": "2024-01-01T10:00:00Z",
            "is_whitelisted": False,
        },
        {
            "username": "troll2",
            "troll_score": 0.45,
            "status": "suspected",
            "source": "algorithm",
            "classified_at": "2024-01-01T11:00:00Z",
            "is_whitelisted": False,
        },
        {
            "username": "clean_user",
            "troll_score": None,
            "status": None,
            "source": None,
            "classified_at": None,
            "is_whitelisted": None,
        },
    ]


class Neo4jTestHelper:
    """Helper class for Neo4j test operations."""

    @staticmethod
    def mock_classify_response(
        twitter_id: str,
        troll_score: float = 1.0,
        status: str = "confirmed",
    ) -> list[dict[str, Any]]:
        """Create a mock response for classify user query."""
        return [
            {
                "user_id": twitter_id,
                "troll_score": troll_score,
                "status": status,
            }
        ]

    @staticmethod
    def mock_batch_lookup_response(
        usernames: list[str],
        scores: dict[str, float] | None = None,
    ) -> list[dict[str, Any]]:
        """Create a mock response for batch lookup query."""
        scores = scores or {}
        return [
            {
                "username": username,
                "troll_score": scores.get(username),
                "status": "confirmed" if username in scores else None,
                "source": "manual" if username in scores else None,
                "classified_at": "2024-01-01T00:00:00Z" if username in scores else None,
                "is_whitelisted": False,
            }
            for username in usernames
        ]

    @staticmethod
    def mock_recent_trolls_response(count: int = 5) -> list[dict[str, Any]]:
        """Create a mock response for recent trolls query."""
        return [
            {
                "username": f"troll{i}",
                "troll_score": 0.9 - (i * 0.1),
                "classified_at": f"2024-01-0{i+1}T00:00:00Z",
                "status": "confirmed" if i < 3 else "suspected",
            }
            for i in range(count)
        ]


@pytest.fixture
def neo4j_helper() -> Neo4jTestHelper:
    """Provide Neo4j test helper."""
    return Neo4jTestHelper()
