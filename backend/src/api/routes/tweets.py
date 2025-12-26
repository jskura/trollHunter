"""
Tweet-related API endpoints.
"""
from datetime import datetime
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from src.db.neo4j import neo4j_driver

router = APIRouter()


class TweetStats(BaseModel):
    """Tweet engagement stats."""

    likes: int = 0
    retweets: int = 0
    replies: int = 0


class FlagClassification(BaseModel):
    """Classification for flagged tweet."""

    type: str = "tweet_flag"
    reason: str | None = None
    evidence: str | None = None


class FlagTweetRequest(BaseModel):
    """Request to flag a tweet."""

    tweet_id: str
    author_username: str
    author_id: str | None = None
    content: str | None = None
    created_at: str | None = None
    stats: TweetStats | None = None
    classification: FlagClassification | None = None


class FlagTweetResponse(BaseModel):
    """Response after flagging a tweet."""

    tweet_id: str
    flagged: bool
    user_troll_score: float | None
    message: str


@router.post("/flag", response_model=FlagTweetResponse)
async def flag_tweet(request: FlagTweetRequest) -> FlagTweetResponse:
    """Flag a tweet as suspicious."""
    now = datetime.utcnow().isoformat()
    stats = request.stats or TweetStats()
    classification = request.classification or FlagClassification()

    # Use twitter_id for MERGE (matches unique constraint)
    # Fall back to username if author_id not provided
    twitter_id = request.author_id or request.author_username

    query = """
    // Create or get user by twitter_id (unique constraint)
    MERGE (u:User {twitter_id: $twitter_id})
    ON CREATE SET
        u.username = $author_username,
        u.first_seen_at = datetime($now)
    SET
        u.username = $author_username,
        u.last_seen_at = datetime($now)

    // Create tweet
    MERGE (t:Tweet {tweet_id: $tweet_id})
    ON CREATE SET
        t.content = $content,
        t.created_at = datetime($created_at),
        t.first_seen_at = datetime($now)
    SET
        t.likes_count = $likes,
        t.retweets_count = $retweets,
        t.replies_count = $replies,
        t.is_flagged = true,
        t.flagged_at = datetime($now),
        t.flag_reason = $reason

    // Create POSTED relationship
    MERGE (u)-[:POSTED]->(t)

    RETURN u.troll_score AS troll_score
    """

    params = {
        "tweet_id": request.tweet_id,
        "twitter_id": twitter_id,
        "author_username": request.author_username,
        "content": request.content,
        "created_at": request.created_at or now,
        "now": now,
        "likes": stats.likes,
        "retweets": stats.retweets,
        "replies": stats.replies,
        "reason": classification.reason,
    }

    results = await neo4j_driver.execute_write(query, params)

    troll_score = results[0]["troll_score"] if results else None

    return FlagTweetResponse(
        tweet_id=request.tweet_id,
        flagged=True,
        user_troll_score=troll_score,
        message="Tweet flagged successfully",
    )


@router.get("/{tweet_id}")
async def get_tweet(tweet_id: str) -> dict[str, Any]:
    """Get tweet details."""
    query = """
    MATCH (t:Tweet {tweet_id: $tweet_id})
    OPTIONAL MATCH (u:User)-[:POSTED]->(t)
    RETURN t.tweet_id AS tweet_id,
           t.content AS content,
           toString(t.created_at) AS created_at,
           t.is_flagged AS is_flagged,
           t.flag_reason AS flag_reason,
           t.likes_count AS likes,
           t.retweets_count AS retweets,
           t.replies_count AS replies,
           u.username AS author_username,
           u.troll_score AS author_troll_score
    """

    results = await neo4j_driver.execute_query(query, {"tweet_id": tweet_id})

    if not results:
        raise HTTPException(status_code=404, detail="Tweet not found")

    return results[0]
