"""
User-related API endpoints.
"""
from datetime import datetime
from typing import Any
from uuid import uuid4

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from src.db.neo4j import neo4j_driver

router = APIRouter()


class UserData(BaseModel):
    """User profile data."""

    twitter_id: str
    username: str
    display_name: str | None = None
    bio: str | None = None
    followers_count: int | None = None
    following_count: int | None = None


class ClassificationData(BaseModel):
    """Classification details."""

    source: str = "manual"  # manual | import | algorithm | botometer
    reason: str | None = None
    evidence: list[str] | None = None
    confidence: float = 1.0


class ClassifyUserRequest(BaseModel):
    """Request to classify a user as troll."""

    twitter_id: str
    username: str
    classification: ClassificationData
    user_data: UserData | None = None


class ClassifyUserResponse(BaseModel):
    """Response after classifying a user."""

    user_id: str
    classification_id: str
    troll_score: float
    status: str


class BatchLookupRequest(BaseModel):
    """Request for batch user lookup."""

    usernames: list[str]


class UserScore(BaseModel):
    """User score info."""

    troll_score: float
    status: str
    source: str | None
    classified_at: str | None


class BatchLookupResponse(BaseModel):
    """Response for batch lookup."""

    users: dict[str, UserScore | None]


class WhitelistRequest(BaseModel):
    """Request to whitelist a user."""

    reason: str


@router.post("/classify", response_model=ClassifyUserResponse)
async def classify_user(request: ClassifyUserRequest) -> ClassifyUserResponse:
    """Classify a user as a troll."""
    now = datetime.utcnow().isoformat()
    classification_id = str(uuid4())

    # Create or update user and classification
    query = """
    MERGE (u:User {twitter_id: $twitter_id})
    ON CREATE SET
        u.username = $username,
        u.first_seen_at = datetime($now),
        u.classification_status = 'unknown'
    SET
        u.username = $username,
        u.display_name = $display_name,
        u.bio = $bio,
        u.followers_count = $followers_count,
        u.following_count = $following_count,
        u.last_seen_at = datetime($now),
        u.troll_score = CASE WHEN $source = 'manual' THEN 1.0 ELSE coalesce(u.troll_score, $confidence) END,
        u.classification_status = CASE WHEN $source = 'manual' THEN 'confirmed' ELSE 'suspected' END,
        u.is_confirmed_troll = CASE WHEN $source = 'manual' THEN true ELSE false END,
        u.classified_at = datetime($now),
        u.classified_by = $source

    CREATE (c:Classification {
        id: $classification_id,
        timestamp: datetime($now),
        source: $source,
        reason: $reason,
        evidence: $evidence,
        confidence: $confidence
    })

    CREATE (u)-[:CLASSIFIED_AS {at: datetime($now), is_active: true}]->(c)

    RETURN u.twitter_id AS user_id, u.troll_score AS troll_score, u.classification_status AS status
    """

    user_data = request.user_data or UserData(
        twitter_id=request.twitter_id, username=request.username
    )

    params = {
        "twitter_id": request.twitter_id,
        "username": request.username,
        "display_name": user_data.display_name,
        "bio": user_data.bio,
        "followers_count": user_data.followers_count,
        "following_count": user_data.following_count,
        "now": now,
        "classification_id": classification_id,
        "source": request.classification.source,
        "reason": request.classification.reason,
        "evidence": request.classification.evidence,
        "confidence": request.classification.confidence,
    }

    results = await neo4j_driver.execute_write(query, params)

    if not results:
        raise HTTPException(status_code=500, detail="Failed to classify user")

    result = results[0]
    return ClassifyUserResponse(
        user_id=result["user_id"],
        classification_id=classification_id,
        troll_score=result["troll_score"],
        status=result["status"],
    )


@router.post("/batch-lookup", response_model=BatchLookupResponse)
async def batch_lookup(request: BatchLookupRequest) -> BatchLookupResponse:
    """Get troll scores for multiple users."""
    if not request.usernames:
        return BatchLookupResponse(users={})

    query = """
    UNWIND $usernames AS username
    OPTIONAL MATCH (u:User {username: username})
    RETURN username,
           u.troll_score AS troll_score,
           u.classification_status AS status,
           u.classified_by AS source,
           toString(u.classified_at) AS classified_at,
           u.is_whitelisted AS is_whitelisted
    """

    results = await neo4j_driver.execute_query(query, {"usernames": request.usernames})

    users: dict[str, UserScore | None] = {}
    for record in results:
        username = record["username"]
        if record["troll_score"] is not None:
            if record["is_whitelisted"]:
                users[username] = UserScore(
                    troll_score=0.0,
                    status="whitelisted",
                    source=None,
                    classified_at=None,
                )
            else:
                users[username] = UserScore(
                    troll_score=record["troll_score"],
                    status=record["status"] or "unknown",
                    source=record["source"],
                    classified_at=record["classified_at"],
                )
        else:
            users[username] = None

    return BatchLookupResponse(users=users)


@router.put("/{twitter_id}/whitelist")
async def whitelist_user(twitter_id: str, request: WhitelistRequest) -> dict[str, Any]:
    """Add a user to whitelist."""
    now = datetime.utcnow().isoformat()

    query = """
    MATCH (u:User {twitter_id: $twitter_id})
    SET u.is_whitelisted = true,
        u.whitelisted_at = datetime($now),
        u.whitelist_reason = $reason
    RETURN u.twitter_id AS user_id, u.is_whitelisted AS is_whitelisted
    """

    results = await neo4j_driver.execute_write(
        query, {"twitter_id": twitter_id, "now": now, "reason": request.reason}
    )

    if not results:
        raise HTTPException(status_code=404, detail="User not found")

    return {
        "user_id": twitter_id,
        "is_whitelisted": True,
        "whitelisted_at": now,
    }


class RecentTrollsResponse(BaseModel):
    """Response for recent trolls list."""

    users: list[dict[str, Any]]


@router.get("/recent-trolls", response_model=RecentTrollsResponse)
async def get_recent_trolls(limit: int = 20) -> RecentTrollsResponse:
    """Get recently flagged trolls."""
    query = """
    MATCH (u:User)
    WHERE u.is_confirmed_troll = true OR u.troll_score >= 0.5
    RETURN u.username AS username,
           u.troll_score AS troll_score,
           toString(u.classified_at) AS classified_at,
           u.classification_status AS status
    ORDER BY u.classified_at DESC
    LIMIT $limit
    """

    results = await neo4j_driver.execute_query(query, {"limit": limit})

    users = []
    for record in results:
        users.append({
            "username": record["username"],
            "troll_score": record["troll_score"] or 0.0,
            "classified_at": record["classified_at"],
            "status": record["status"] or "unknown",
        })

    return RecentTrollsResponse(users=users)


@router.get("/{twitter_id}/history")
async def get_user_history(twitter_id: str) -> dict[str, Any]:
    """Get classification history for a user."""
    query = """
    MATCH (u:User {twitter_id: $twitter_id})
    OPTIONAL MATCH (u)-[r:CLASSIFIED_AS]->(c:Classification)
    RETURN u.username AS username,
           u.troll_score AS current_score,
           u.classification_status AS current_status,
           collect({
               timestamp: toString(c.timestamp),
               source: c.source,
               reason: c.reason,
               confidence: c.confidence,
               is_active: r.is_active
           }) AS history
    """

    results = await neo4j_driver.execute_query(query, {"twitter_id": twitter_id})

    if not results:
        raise HTTPException(status_code=404, detail="User not found")

    result = results[0]
    return {
        "user_id": twitter_id,
        "username": result["username"],
        "current_status": result["current_status"],
        "current_score": result["current_score"],
        "history": [h for h in result["history"] if h["timestamp"] is not None],
    }
