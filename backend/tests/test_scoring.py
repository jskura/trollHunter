"""
Tests for Scoring API endpoints and PageRank algorithm.

Tests the following endpoints:
- POST /api/scoring/recalculate
- GET /api/scoring/status
- GET /api/scoring/users/{twitter_id}/explanation
"""
import pytest
from httpx import AsyncClient
from unittest.mock import MagicMock, AsyncMock, patch


@pytest.mark.asyncio
async def test_recalculate_scores_success(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test triggering PageRank recalculation."""
    # Mock count of users to process
    mock_neo4j_driver.execute_query.return_value = [{"count": 100}]

    response = await async_client.post("/api/scoring/recalculate")

    assert response.status_code == 200
    data = response.json()
    assert "job_id" in data or "status" in data


@pytest.mark.asyncio
async def test_scoring_status_success(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test fetching scoring status."""
    mock_neo4j_driver.execute_query.return_value = [
        {
            "last_run": "2024-01-01T12:00:00Z",
            "users_scored": 500,
            "avg_score": 0.35,
        }
    ]

    response = await async_client.get("/api/scoring/status")

    assert response.status_code == 200
    data = response.json()
    assert "last_run" in data or "status" in data


@pytest.mark.asyncio
async def test_score_explanation_success(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test fetching score explanation for a user."""
    mock_neo4j_driver.execute_query.return_value = [
        {
            "username": "test_user",
            "troll_score": 0.75,
            "troll_connections": [
                {"username": "troll1", "weight": 0.5, "interaction_count": 10},
                {"username": "troll2", "weight": 0.3, "interaction_count": 5},
            ],
            "total_interactions": 50,
            "classification_source": "algorithm",
        }
    ]

    response = await async_client.get("/api/scoring/users/123/explanation")

    assert response.status_code == 200
    data = response.json()
    assert "troll_score" in data or "score" in data


@pytest.mark.asyncio
async def test_score_explanation_user_not_found(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test explanation for non-existent user."""
    mock_neo4j_driver.execute_query.return_value = []

    response = await async_client.get("/api/scoring/users/nonexistent/explanation")

    # Should return 404 or empty explanation
    assert response.status_code in [200, 404]


@pytest.mark.asyncio
async def test_recalculate_with_background_task(
    async_client: AsyncClient,
    mock_neo4j_driver: MagicMock,
) -> None:
    """Test that recalculation can run as background task."""
    mock_neo4j_driver.execute_query.return_value = [{"count": 1000}]

    response = await async_client.post(
        "/api/scoring/recalculate",
        params={"background": "true"},
    )

    assert response.status_code == 200
    # Should return immediately with job info
    data = response.json()
    assert "status" in data or "job_id" in data


class TestPageRankAlgorithm:
    """Unit tests for PageRank algorithm logic."""

    @pytest.mark.asyncio
    async def test_pagerank_with_seed_trolls(self) -> None:
        """Test personalized PageRank with seed trolls."""
        # This tests the algorithm logic, not the API
        from src.scoring.pagerank import calculate_pagerank
        import networkx as nx

        # Create test graph
        G = nx.DiGraph()
        G.add_edge("user1", "troll1", weight=1.0)
        G.add_edge("user2", "troll1", weight=0.5)
        G.add_edge("user1", "user2", weight=0.3)
        G.add_edge("user3", "user1", weight=0.2)

        seed_trolls = ["troll1"]

        scores = calculate_pagerank(G, seed_trolls)

        # Seed troll should have high score
        assert scores.get("troll1", 0) > 0
        # Users connected to troll should have non-zero scores
        assert scores.get("user1", 0) > 0
        assert scores.get("user2", 0) > 0

    @pytest.mark.asyncio
    async def test_pagerank_empty_graph(self) -> None:
        """Test PageRank with empty graph."""
        from src.scoring.pagerank import calculate_pagerank
        import networkx as nx

        G = nx.DiGraph()
        scores = calculate_pagerank(G, [])

        assert scores == {}

    @pytest.mark.asyncio
    async def test_pagerank_no_seed_trolls(self) -> None:
        """Test PageRank without seed trolls (fallback to regular PageRank)."""
        from src.scoring.pagerank import calculate_pagerank
        import networkx as nx

        G = nx.DiGraph()
        G.add_edge("user1", "user2", weight=1.0)
        G.add_edge("user2", "user3", weight=1.0)

        scores = calculate_pagerank(G, [])

        # Should still compute scores
        assert len(scores) == 3

    @pytest.mark.asyncio
    async def test_time_decay_factor(self) -> None:
        """Test that time decay reduces edge weights."""
        from src.scoring.pagerank import apply_time_decay
        import math

        # Weight for an interaction 100 days ago
        original_weight = 1.0
        days_old = 100
        lambda_decay = 0.01  # From config

        decayed_weight = apply_time_decay(original_weight, days_old, lambda_decay)

        expected = original_weight * math.exp(-lambda_decay * days_old)
        assert abs(decayed_weight - expected) < 0.001

    @pytest.mark.asyncio
    async def test_score_normalization(self) -> None:
        """Test that scores are normalized to 0-1 range."""
        from src.scoring.pagerank import normalize_scores

        raw_scores = {"user1": 0.5, "user2": 0.2, "user3": 0.1}

        normalized = normalize_scores(raw_scores)

        # All scores should be in 0-1 range
        for score in normalized.values():
            assert 0 <= score <= 1

        # Highest raw score should have highest normalized score
        assert normalized["user1"] >= normalized["user2"] >= normalized["user3"]
