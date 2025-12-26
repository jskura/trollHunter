"""
Statistics API endpoints for dashboard.
"""
from datetime import datetime
from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel

from src.db.neo4j import neo4j_driver

router = APIRouter()


class ScoreDistribution(BaseModel):
    """Distribution of troll scores."""

    clean: int  # 0.0 - 0.3
    suspicious: int  # 0.3 - 0.5
    likely_troll: int  # 0.5 - 0.7
    confirmed_troll: int  # 0.7 - 1.0


class TopTroll(BaseModel):
    """Top troll info."""

    username: str
    score: float
    interactions: int


class DashboardStats(BaseModel):
    """Complete dashboard statistics."""

    total_users_tracked: int
    confirmed_trolls: int
    suspected_trolls: int
    whitelisted_users: int
    interactions_captured: int
    last_pagerank_run: str | None
    score_distribution: ScoreDistribution
    top_trolls: list[TopTroll]


@router.get("/dashboard", response_model=DashboardStats)
async def get_dashboard_stats() -> DashboardStats:
    """Get comprehensive dashboard statistics."""

    # Get user counts and score distribution
    user_stats_query = """
    MATCH (u:User)
    WITH u,
         CASE
             WHEN u.troll_score IS NULL OR u.troll_score < 0.3 THEN 'clean'
             WHEN u.troll_score < 0.5 THEN 'suspicious'
             WHEN u.troll_score < 0.7 THEN 'likely_troll'
             ELSE 'confirmed_troll'
         END AS score_bucket
    RETURN
        count(u) AS total_users,
        sum(CASE WHEN u.is_confirmed_troll = true THEN 1 ELSE 0 END) AS confirmed_trolls,
        sum(CASE WHEN u.classification_status = 'suspected' THEN 1 ELSE 0 END) AS suspected_trolls,
        sum(CASE WHEN u.is_whitelisted = true THEN 1 ELSE 0 END) AS whitelisted_users,
        sum(CASE WHEN score_bucket = 'clean' THEN 1 ELSE 0 END) AS clean_count,
        sum(CASE WHEN score_bucket = 'suspicious' THEN 1 ELSE 0 END) AS suspicious_count,
        sum(CASE WHEN score_bucket = 'likely_troll' THEN 1 ELSE 0 END) AS likely_count,
        sum(CASE WHEN score_bucket = 'confirmed_troll' THEN 1 ELSE 0 END) AS confirmed_count
    """

    user_stats = await neo4j_driver.execute_query(user_stats_query)

    # Get interaction counts
    interaction_query = """
    MATCH ()-[r:INTERACTS_WITH]->()
    RETURN sum(r.interaction_count) AS total_interactions
    """

    interaction_stats = await neo4j_driver.execute_query(interaction_query)

    # Get last PageRank run
    pagerank_query = """
    MATCH (u:User)
    WHERE u.troll_score_updated_at IS NOT NULL
    RETURN max(toString(u.troll_score_updated_at)) AS last_run
    """

    pagerank_stats = await neo4j_driver.execute_query(pagerank_query)

    # Get top trolls
    top_trolls_query = """
    MATCH (u:User)
    WHERE u.troll_score >= 0.5
    OPTIONAL MATCH (u)-[r:INTERACTS_WITH]->()
    RETURN u.username AS username,
           u.troll_score AS score,
           sum(coalesce(r.interaction_count, 0)) AS interactions
    ORDER BY u.troll_score DESC
    LIMIT 10
    """

    top_trolls_result = await neo4j_driver.execute_query(top_trolls_query)

    # Build response
    u = user_stats[0] if user_stats else {}
    i = interaction_stats[0] if interaction_stats else {}
    p = pagerank_stats[0] if pagerank_stats else {}

    return DashboardStats(
        total_users_tracked=u.get("total_users", 0) or 0,
        confirmed_trolls=u.get("confirmed_trolls", 0) or 0,
        suspected_trolls=u.get("suspected_trolls", 0) or 0,
        whitelisted_users=u.get("whitelisted_users", 0) or 0,
        interactions_captured=i.get("total_interactions", 0) or 0,
        last_pagerank_run=p.get("last_run"),
        score_distribution=ScoreDistribution(
            clean=u.get("clean_count", 0) or 0,
            suspicious=u.get("suspicious_count", 0) or 0,
            likely_troll=u.get("likely_count", 0) or 0,
            confirmed_troll=u.get("confirmed_count", 0) or 0,
        ),
        top_trolls=[
            TopTroll(
                username=t["username"],
                score=t["score"] or 0,
                interactions=t["interactions"] or 0,
            )
            for t in top_trolls_result
            if t["username"]
        ],
    )


@router.get("/summary")
async def get_quick_summary() -> dict[str, Any]:
    """Get a quick summary for popup display."""
    query = """
    MATCH (u:User)
    RETURN
        count(u) AS total_users,
        sum(CASE WHEN u.is_confirmed_troll = true THEN 1 ELSE 0 END) AS confirmed_trolls,
        sum(CASE WHEN u.troll_score >= 0.5 THEN 1 ELSE 0 END) AS suspected_trolls,
        avg(CASE WHEN u.troll_score IS NOT NULL THEN u.troll_score ELSE 0 END) AS avg_score
    """

    result = await neo4j_driver.execute_query(query)
    r = result[0] if result else {}

    return {
        "total_users": r.get("total_users", 0) or 0,
        "confirmed_trolls": r.get("confirmed_trolls", 0) or 0,
        "suspected_trolls": r.get("suspected_trolls", 0) or 0,
        "average_score": round((r.get("avg_score", 0) or 0) * 100, 1),
    }


@router.get("/activity")
async def get_recent_activity(limit: int = 20) -> dict[str, Any]:
    """Get recent classification activity."""
    query = """
    MATCH (u:User)-[r:CLASSIFIED_AS]->(c:Classification)
    RETURN u.username AS username,
           c.source AS source,
           c.reason AS reason,
           toString(c.timestamp) AS timestamp,
           c.confidence AS confidence
    ORDER BY c.timestamp DESC
    LIMIT $limit
    """

    result = await neo4j_driver.execute_query(query, {"limit": limit})

    return {
        "activities": [
            {
                "username": r["username"],
                "source": r["source"],
                "reason": r["reason"],
                "timestamp": r["timestamp"],
                "confidence": r["confidence"],
            }
            for r in result
        ]
    }
