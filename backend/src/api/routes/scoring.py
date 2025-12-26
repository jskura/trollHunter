"""
Scoring-related API endpoints.
"""
from datetime import datetime
from typing import Any

from fastapi import APIRouter, BackgroundTasks
from pydantic import BaseModel

from src.db.neo4j import neo4j_driver
from src.scoring.pagerank import run_pagerank_scoring

router = APIRouter()


class RecalculateRequest(BaseModel):
    """Request to recalculate scores."""

    scope: str = "full"  # full | incremental
    seed_user_id: str | None = None  # only for incremental


class RecalculateResponse(BaseModel):
    """Response for recalculate request."""

    job_id: str
    status: str
    estimated_users: int
    started_at: str


class ScoringStatus(BaseModel):
    """Current scoring status."""

    last_calculation: str | None
    users_scored: int
    seed_trolls_count: int
    average_score: float


@router.post("/recalculate", response_model=RecalculateResponse)
async def recalculate_scores(
    request: RecalculateRequest, background_tasks: BackgroundTasks
) -> RecalculateResponse:
    """Trigger PageRank score recalculation."""
    now = datetime.utcnow().isoformat()
    job_id = f"scoring-{now}"

    # Get estimated user count
    count_query = "MATCH (u:User) RETURN count(u) AS count"
    results = await neo4j_driver.execute_query(count_query)
    estimated_users = results[0]["count"] if results else 0

    # Run scoring in background
    background_tasks.add_task(run_pagerank_scoring)

    return RecalculateResponse(
        job_id=job_id,
        status="started",
        estimated_users=estimated_users,
        started_at=now,
    )


@router.get("/status", response_model=ScoringStatus)
async def get_scoring_status() -> ScoringStatus:
    """Get current scoring status."""
    query = """
    MATCH (u:User)
    WITH count(u) AS total,
         avg(u.troll_score) AS avg_score,
         max(u.troll_score_updated_at) AS last_calc
    MATCH (troll:User)
    WHERE troll.is_confirmed_troll = true
    RETURN total, avg_score, toString(last_calc) AS last_calculation, count(troll) AS seed_count
    """

    results = await neo4j_driver.execute_query(query)

    if not results:
        return ScoringStatus(
            last_calculation=None,
            users_scored=0,
            seed_trolls_count=0,
            average_score=0.0,
        )

    result = results[0]
    return ScoringStatus(
        last_calculation=result["last_calculation"],
        users_scored=result["total"],
        seed_trolls_count=result["seed_count"],
        average_score=result["avg_score"] or 0.0,
    )


@router.get("/users/{twitter_id}/explanation")
async def get_score_explanation(twitter_id: str) -> dict[str, Any]:
    """Get explanation for a user's troll score."""
    query = """
    MATCH (u:User {twitter_id: $twitter_id})
    OPTIONAL MATCH (u)-[r:INTERACTS_WITH]->(troll:User)
    WHERE troll.is_confirmed_troll = true OR troll.troll_score > 0.5
    RETURN u.username AS username,
           u.troll_score AS troll_score,
           count(r) AS direct_interactions,
           collect({
               username: troll.username,
               interactions: r.interaction_count,
               weight: r.weight
           })[0..5] AS top_connections
    """

    results = await neo4j_driver.execute_query(query, {"twitter_id": twitter_id})

    if not results:
        return {"error": "User not found"}

    result = results[0]
    return {
        "user_id": twitter_id,
        "username": result["username"],
        "troll_score": result["troll_score"],
        "explanation": {
            "direct_interactions_with_trolls": result["direct_interactions"],
            "top_troll_connections": result["top_connections"],
        },
    }
