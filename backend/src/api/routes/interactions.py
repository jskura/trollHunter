"""
Interaction-related API endpoints.

Handles batch ingestion of user interactions (retweets, replies, quotes, likes)
captured by the Chrome extension's content script.
"""
import logging
from datetime import datetime
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from src.config import settings
from src.db.neo4j import neo4j_driver

logger = logging.getLogger("trollhunter.interactions")

router = APIRouter()


class InteractionData(BaseModel):
    """Single interaction between users."""

    type: str  # retweet | reply | quote | like
    actor_username: str
    target_tweet_id: str
    target_author_username: str
    timestamp: str
    metadata: dict[str, Any] | None = None


class BatchInteractionsRequest(BaseModel):
    """Request to process batch of interactions."""

    interactions: list[InteractionData]


class BatchInteractionsResponse(BaseModel):
    """Response after processing interactions."""

    processed: int
    new_interactions: int
    updated_interacts_with: int
    errors: int


# Map interaction types to their weights
WEIGHT_MAP = {
    "retweet": settings.WEIGHT_RETWEET,
    "quote": settings.WEIGHT_QUOTE,
    "reply": settings.WEIGHT_REPLY,
    "like": settings.WEIGHT_LIKE,
}

# Map interaction types to relationship names
RELATIONSHIP_MAP = {
    "retweet": "RETWEETED",
    "quote": "QUOTED",
    "reply": "REPLIED_TO",
    "like": "LIKES",
}


@router.post("/batch", response_model=BatchInteractionsResponse)
async def batch_interactions(request: BatchInteractionsRequest) -> BatchInteractionsResponse:
    """
    Process a batch of interactions captured by the extension.

    This endpoint:
    1. Creates/updates User nodes for actors and targets
    2. Creates specific interaction relationships (RETWEETED, REPLIED_TO, etc.)
    3. Updates the aggregate INTERACTS_WITH relationship for PageRank

    Interactions are idempotent - duplicates are ignored.
    """
    if not request.interactions:
        return BatchInteractionsResponse(
            processed=0, new_interactions=0, updated_interacts_with=0, errors=0
        )

    now = datetime.utcnow().isoformat()
    processed = 0
    new_interactions = 0
    updated_interacts_with = 0
    errors = 0

    # Group interactions by type for more efficient batch processing
    for interaction in request.interactions:
        try:
            # Validate interaction type
            if interaction.type not in WEIGHT_MAP:
                errors += 1
                continue

            # Skip self-interactions
            if interaction.actor_username.lower() == interaction.target_author_username.lower():
                processed += 1
                continue

            weight = WEIGHT_MAP[interaction.type]
            relationship = RELATIONSHIP_MAP[interaction.type]

            # Create/update users and relationships
            result = await _process_single_interaction(
                actor_username=interaction.actor_username,
                target_username=interaction.target_author_username,
                target_tweet_id=interaction.target_tweet_id,
                interaction_type=interaction.type,
                relationship=relationship,
                weight=weight,
                timestamp=interaction.timestamp,
                metadata=interaction.metadata,
                now=now,
            )

            processed += 1
            if result.get("new_interaction"):
                new_interactions += 1
            if result.get("updated_interacts_with"):
                updated_interacts_with += 1

        except Exception as e:
            logger.error(f"Error processing interaction: {e}")
            errors += 1

    return BatchInteractionsResponse(
        processed=processed,
        new_interactions=new_interactions,
        updated_interacts_with=updated_interacts_with,
        errors=errors,
    )


async def _process_single_interaction(
    actor_username: str,
    target_username: str,
    target_tweet_id: str,
    interaction_type: str,
    relationship: str,
    weight: float,
    timestamp: str,
    metadata: dict | None,
    now: str,
) -> dict[str, Any]:
    """Process a single interaction and update the graph."""

    # This query:
    # 1. MERGEs both User nodes (creates if not exists)
    # 2. MERGEs the specific interaction relationship
    # 3. MERGEs the aggregate INTERACTS_WITH relationship
    # 4. Increments counters on INTERACTS_WITH
    query = f"""
    // Ensure actor user exists (MERGE on twitter_id which has unique constraint)
    MERGE (actor:User {{twitter_id: $actor_username}})
    ON CREATE SET
        actor.username = $actor_username,
        actor.first_seen_at = datetime($now),
        actor.troll_score = 0.0,
        actor.classification_status = 'unknown'
    SET
        actor.username = $actor_username,
        actor.last_seen_at = datetime($now)

    // Ensure target user exists (MERGE on twitter_id which has unique constraint)
    MERGE (target:User {{twitter_id: $target_username}})
    ON CREATE SET
        target.username = $target_username,
        target.first_seen_at = datetime($now),
        target.troll_score = 0.0,
        target.classification_status = 'unknown'
    SET
        target.username = $target_username,
        target.last_seen_at = datetime($now)

    // Create specific interaction relationship (idempotent by tweet_id)
    MERGE (actor)-[specific:{relationship} {{tweet_id: $target_tweet_id}}]->(target)
    ON CREATE SET
        specific.at = datetime($timestamp),
        specific.created_at = datetime($now)
    WITH actor, target, specific,
         CASE WHEN specific.created_at = datetime($now) THEN true ELSE false END AS is_new

    // Update aggregate INTERACTS_WITH relationship
    MERGE (actor)-[iw:INTERACTS_WITH]->(target)
    ON CREATE SET
        iw.weight = $weight,
        iw.interaction_count = 1,
        iw.retweet_count = CASE WHEN $type = 'retweet' THEN 1 ELSE 0 END,
        iw.reply_count = CASE WHEN $type = 'reply' THEN 1 ELSE 0 END,
        iw.quote_count = CASE WHEN $type = 'quote' THEN 1 ELSE 0 END,
        iw.like_count = CASE WHEN $type = 'like' THEN 1 ELSE 0 END,
        iw.first_interaction = datetime($timestamp),
        iw.last_interaction = datetime($timestamp),
        iw.created_at = datetime($now)
    ON MATCH SET
        iw.weight = CASE WHEN is_new THEN iw.weight + $weight ELSE iw.weight END,
        iw.interaction_count = CASE WHEN is_new THEN iw.interaction_count + 1 ELSE iw.interaction_count END,
        iw.retweet_count = CASE WHEN is_new AND $type = 'retweet' THEN coalesce(iw.retweet_count, 0) + 1 ELSE coalesce(iw.retweet_count, 0) END,
        iw.reply_count = CASE WHEN is_new AND $type = 'reply' THEN coalesce(iw.reply_count, 0) + 1 ELSE coalesce(iw.reply_count, 0) END,
        iw.quote_count = CASE WHEN is_new AND $type = 'quote' THEN coalesce(iw.quote_count, 0) + 1 ELSE coalesce(iw.quote_count, 0) END,
        iw.like_count = CASE WHEN is_new AND $type = 'like' THEN coalesce(iw.like_count, 0) + 1 ELSE coalesce(iw.like_count, 0) END,
        iw.last_interaction = CASE WHEN datetime($timestamp) > iw.last_interaction THEN datetime($timestamp) ELSE iw.last_interaction END

    RETURN is_new AS new_interaction,
           CASE WHEN iw.created_at = datetime($now) OR is_new THEN true ELSE false END AS updated_interacts_with
    """

    params = {
        "actor_username": actor_username.lower(),
        "target_username": target_username.lower(),
        "target_tweet_id": target_tweet_id,
        "type": interaction_type,
        "weight": weight,
        "timestamp": timestamp,
        "now": now,
    }

    results = await neo4j_driver.execute_write(query, params)

    if results:
        return {
            "new_interaction": results[0].get("new_interaction", False),
            "updated_interacts_with": results[0].get("updated_interacts_with", False),
        }

    return {"new_interaction": False, "updated_interacts_with": False}


@router.get("/stats")
async def get_interaction_stats() -> dict[str, Any]:
    """Get statistics about captured interactions."""
    query = """
    MATCH ()-[r:INTERACTS_WITH]->()
    RETURN
        count(r) AS total_edges,
        sum(r.interaction_count) AS total_interactions,
        avg(r.weight) AS avg_weight,
        sum(coalesce(r.retweet_count, 0)) AS total_retweets,
        sum(coalesce(r.reply_count, 0)) AS total_replies,
        sum(coalesce(r.quote_count, 0)) AS total_quotes,
        sum(coalesce(r.like_count, 0)) AS total_likes
    """

    results = await neo4j_driver.execute_query(query)

    if results and results[0]:
        r = results[0]
        return {
            "total_edges": r["total_edges"] or 0,
            "total_interactions": r["total_interactions"] or 0,
            "avg_weight": round(r["avg_weight"] or 0, 4),
            "breakdown": {
                "retweets": r["total_retweets"] or 0,
                "replies": r["total_replies"] or 0,
                "quotes": r["total_quotes"] or 0,
                "likes": r["total_likes"] or 0,
            },
        }

    return {
        "total_edges": 0,
        "total_interactions": 0,
        "avg_weight": 0,
        "breakdown": {"retweets": 0, "replies": 0, "quotes": 0, "likes": 0},
    }


@router.get("/user/{username}")
async def get_user_interactions(username: str, limit: int = 50) -> dict[str, Any]:
    """Get interaction details for a specific user."""
    query = """
    MATCH (u:User {username: $username})

    // Outgoing interactions (user interacts with others)
    OPTIONAL MATCH (u)-[out:INTERACTS_WITH]->(target:User)

    // Incoming interactions (others interact with user)
    OPTIONAL MATCH (source:User)-[inc:INTERACTS_WITH]->(u)

    WITH u,
         collect(DISTINCT {
             username: target.username,
             weight: out.weight,
             count: out.interaction_count,
             retweets: out.retweet_count,
             replies: out.reply_count,
             quotes: out.quote_count,
             likes: out.like_count
         })[0..$limit] AS outgoing,
         collect(DISTINCT {
             username: source.username,
             weight: inc.weight,
             count: inc.interaction_count,
             retweets: inc.retweet_count,
             replies: inc.reply_count,
             quotes: inc.quote_count,
             likes: inc.like_count
         })[0..$limit] AS incoming

    RETURN u.username AS username,
           u.troll_score AS troll_score,
           outgoing,
           incoming
    """

    results = await neo4j_driver.execute_query(
        query, {"username": username.lower(), "limit": limit}
    )

    if not results:
        raise HTTPException(status_code=404, detail="User not found")

    r = results[0]
    return {
        "username": r["username"],
        "troll_score": r["troll_score"] or 0,
        "outgoing_interactions": [
            i for i in r["outgoing"] if i["username"] is not None
        ],
        "incoming_interactions": [
            i for i in r["incoming"] if i["username"] is not None
        ],
    }
