"""
Import-related API endpoints.

Includes Twitter list imports and bot detection (local heuristics + Botometer X fallback).
"""
from datetime import datetime
from typing import Any
from uuid import uuid4

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from src.config import settings
from src.db.neo4j import neo4j_driver

router = APIRouter()


def calculate_local_bot_score(user_data: dict[str, Any]) -> dict[str, Any]:
    """
    Calculate bot likelihood from profile signals using local heuristics.

    Returns a dict with score and breakdown of signals detected.
    This is used when Botometer API is unavailable or as a supplement.
    """
    score = 0.0
    signals: list[str] = []

    # Get profile data
    followers = user_data.get("followers_count", 0)
    following = user_data.get("following_count", 0)
    tweets_count = user_data.get("tweets_count", 0)
    bio = user_data.get("bio", "")
    display_name = user_data.get("display_name", "")
    profile_image = user_data.get("profile_image_url", "")
    account_created = user_data.get("account_created_at")

    # 1. Default profile image (often indicates bot or new account)
    if profile_image and ("default_profile" in profile_image or "default_" in profile_image):
        score += 0.2
        signals.append("default_profile_image")

    # 2. Extreme follower/following ratio
    if following > 0:
        ratio = followers / following
        if ratio < 0.05:  # Following many more than followers
            score += 0.25
            signals.append("low_follower_ratio")
        elif ratio > 100:  # Suspiciously high followers to following
            score += 0.15
            signals.append("very_high_follower_ratio")

    # 3. Very high tweet volume
    if tweets_count > 10000:
        score += 0.1
        signals.append("high_tweet_volume")

    # 4. No bio or very short bio
    if not bio or len(bio.strip()) < 10:
        score += 0.1
        signals.append("missing_or_short_bio")

    # 5. Numeric sequences in username (often auto-generated)
    username = user_data.get("username", "")
    if any(username.endswith(str(i)) for i in range(10)):
        # Check for patterns like "user12345"
        import re
        if re.search(r"\d{4,}$", username):
            score += 0.2
            signals.append("numeric_username_suffix")

    # 6. Display name matches username exactly (lazy bot setup)
    if display_name and display_name.lower().replace(" ", "") == username.lower():
        score += 0.1
        signals.append("display_name_matches_username")

    # 7. Suspiciously new account with high activity
    if account_created:
        try:
            created_date = datetime.fromisoformat(account_created.replace("Z", "+00:00"))
            account_age_days = (datetime.utcnow() - created_date.replace(tzinfo=None)).days
            if account_age_days < 30 and tweets_count > 500:
                score += 0.3
                signals.append("new_account_high_activity")
            elif account_age_days < 90 and tweets_count > 2000:
                score += 0.2
                signals.append("young_account_very_high_activity")
        except (ValueError, TypeError):
            pass

    return {
        "score": min(score, 1.0),
        "signals": signals,
        "method": "local_heuristics",
    }


class ImportUser(BaseModel):
    """User to import."""

    username: str
    twitter_id: str | None = None


class ImportSource(BaseModel):
    """Source of import."""

    type: str  # twitter_list | botometer | csv
    name: str
    url: str | None = None
    credibility: float = 0.7


class TwitterListImportRequest(BaseModel):
    """Request to import from Twitter list."""

    users: list[ImportUser]
    source: ImportSource


class TwitterListImportResponse(BaseModel):
    """Response after importing from Twitter list."""

    import_id: str
    total_users: int
    new_users: int
    duplicates: int
    troll_list_id: str


class BotometerRequest(BaseModel):
    """Request to check user with Botometer."""

    username: str


class BotometerResponse(BaseModel):
    """Response from Botometer check."""

    username: str
    twitter_id: str | None
    botometer_result: dict[str, Any] | None
    added_to_trolls: bool
    troll_score: float


@router.post("/twitter-list", response_model=TwitterListImportResponse)
async def import_twitter_list(request: TwitterListImportRequest) -> TwitterListImportResponse:
    """Import users from a Twitter list."""
    now = datetime.utcnow().isoformat()
    import_id = str(uuid4())
    troll_list_id = str(uuid4())

    # Create TrollList node
    create_list_query = """
    CREATE (tl:TrollList {
        id: $troll_list_id,
        source_type: $source_type,
        source_name: $source_name,
        source_url: $source_url,
        imported_at: datetime($now),
        user_count: $user_count,
        credibility_score: $credibility
    })
    RETURN tl.id AS id
    """

    await neo4j_driver.execute_write(
        create_list_query,
        {
            "troll_list_id": troll_list_id,
            "source_type": request.source.type,
            "source_name": request.source.name,
            "source_url": request.source.url,
            "now": now,
            "user_count": len(request.users),
            "credibility": request.source.credibility,
        },
    )

    # Import users
    new_users = 0
    duplicates = 0

    for user in request.users:
        twitter_id = user.twitter_id or user.username

        # Check if user exists
        check_query = "MATCH (u:User {username: $username}) RETURN u"
        existing = await neo4j_driver.execute_query(check_query, {"username": user.username})

        if existing:
            duplicates += 1
            # Add IMPORTED_FROM relationship
            link_query = """
            MATCH (u:User {username: $username})
            MATCH (tl:TrollList {id: $troll_list_id})
            MERGE (u)-[:IMPORTED_FROM {imported_at: datetime($now)}]->(tl)
            """
            await neo4j_driver.execute_write(
                link_query,
                {"username": user.username, "troll_list_id": troll_list_id, "now": now},
            )
        else:
            new_users += 1
            # Create user with import
            create_query = """
            CREATE (u:User {
                twitter_id: $twitter_id,
                username: $username,
                first_seen_at: datetime($now),
                troll_score: $credibility,
                classification_status: 'suspected',
                classified_by: 'import',
                classified_at: datetime($now)
            })
            WITH u
            MATCH (tl:TrollList {id: $troll_list_id})
            CREATE (u)-[:IMPORTED_FROM {imported_at: datetime($now)}]->(tl)
            """
            await neo4j_driver.execute_write(
                create_query,
                {
                    "twitter_id": twitter_id,
                    "username": user.username,
                    "now": now,
                    "credibility": request.source.credibility,
                    "troll_list_id": troll_list_id,
                },
            )

    return TwitterListImportResponse(
        import_id=import_id,
        total_users=len(request.users),
        new_users=new_users,
        duplicates=duplicates,
        troll_list_id=troll_list_id,
    )


class BotCheckRequest(BaseModel):
    """Request to check user for bot signals."""

    username: str
    user_data: dict[str, Any] | None = None  # Optional profile data for local heuristics


class BotCheckResponse(BaseModel):
    """Response from bot check."""

    username: str
    twitter_id: str | None
    score: float
    method: str  # 'botometer_x' | 'local_heuristics' | 'combined'
    signals: list[str]
    botometer_result: dict[str, Any] | None
    added_to_trolls: bool


async def check_botometer_x(username: str) -> dict[str, Any] | None:
    """
    Check user against Botometer X API via RapidAPI.

    Note: Botometer X only has data for accounts created before June 2023.
    Returns None if API call fails or no data available.
    """
    if not settings.RAPIDAPI_KEY:
        return None

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(
                "https://botometer-pro.p.rapidapi.com/4/check_account",
                params={"screen_name": username},
                headers={
                    "X-RapidAPI-Key": settings.RAPIDAPI_KEY,
                    "X-RapidAPI-Host": "botometer-pro.p.rapidapi.com",
                },
            )

            if response.status_code == 200:
                data = response.json()
                # Extract the overall bot score
                cap = data.get("cap", {}).get("universal", 0.5)
                return {
                    "cap": cap,
                    "raw_scores": data.get("raw_scores", {}),
                    "display_scores": data.get("display_scores", {}),
                    "user_id": data.get("user", {}).get("id_str"),
                }
            elif response.status_code == 404:
                # User not found or no data available
                return None
            else:
                print(f"Botometer X API error: {response.status_code}")
                return None

    except Exception as e:
        print(f"Botometer X API exception: {e}")
        return None


@router.post("/botometer", response_model=BotometerResponse)
async def check_botometer(request: BotometerRequest) -> BotometerResponse:
    """Check a user with Botometer API (legacy endpoint, use /bot-check instead)."""
    # Redirect to new endpoint logic
    result = await check_bot(BotCheckRequest(username=request.username))
    return BotometerResponse(
        username=result.username,
        twitter_id=result.twitter_id,
        botometer_result=result.botometer_result,
        added_to_trolls=result.added_to_trolls,
        troll_score=result.score,
    )


@router.post("/bot-check", response_model=BotCheckResponse)
async def check_bot(request: BotCheckRequest) -> BotCheckResponse:
    """
    Check a user for bot signals using Botometer X API and/or local heuristics.

    If RAPIDAPI_KEY is configured, attempts Botometer X first.
    Falls back to local heuristics if API unavailable or fails.
    If both are available, uses combined score.
    """
    username = request.username.lstrip("@")
    twitter_id: str | None = None
    botometer_result: dict[str, Any] | None = None
    local_result: dict[str, Any] | None = None
    final_score = 0.0
    method = "local_heuristics"
    signals: list[str] = []

    # Try Botometer X API first
    if settings.RAPIDAPI_KEY:
        botometer_result = await check_botometer_x(username)
        if botometer_result:
            method = "botometer_x"
            final_score = botometer_result.get("cap", 0.5)
            twitter_id = botometer_result.get("user_id")
            signals.append(f"botometer_cap_{final_score:.2f}")

    # Apply local heuristics if we have user data
    if request.user_data:
        local_result = calculate_local_bot_score(request.user_data)
        local_score = local_result["score"]
        local_signals = local_result["signals"]

        if botometer_result:
            # Combine scores: weight Botometer higher (0.6) vs local (0.4)
            final_score = (final_score * 0.6) + (local_score * 0.4)
            method = "combined"
            signals.extend(local_signals)
        else:
            # Use local heuristics only
            final_score = local_score
            signals = local_signals

    # Determine if we should add to trolls (score > 0.7 is suspicious)
    added_to_trolls = False
    if final_score >= 0.7:
        # Automatically flag as suspected
        now = datetime.utcnow().isoformat()
        try:
            query = """
            MERGE (u:User {username: $username})
            ON CREATE SET
                u.twitter_id = coalesce($twitter_id, $username),
                u.first_seen_at = datetime($now),
                u.troll_score = $score,
                u.classification_status = 'suspected',
                u.classified_by = 'botometer',
                u.classified_at = datetime($now)
            ON MATCH SET
                u.troll_score = CASE WHEN u.troll_score < $score THEN $score ELSE u.troll_score END,
                u.classification_status = CASE WHEN u.classification_status = 'unknown' THEN 'suspected' ELSE u.classification_status END,
                u.last_seen_at = datetime($now)
            RETURN u.username AS username
            """
            await neo4j_driver.execute_write(
                query,
                {"username": username, "twitter_id": twitter_id, "score": final_score, "now": now},
            )
            added_to_trolls = True
        except Exception as e:
            print(f"Failed to add user to database: {e}")

    return BotCheckResponse(
        username=username,
        twitter_id=twitter_id,
        score=round(final_score, 3),
        method=method,
        signals=signals,
        botometer_result=botometer_result,
        added_to_trolls=added_to_trolls,
    )


@router.get("/history")
async def get_import_history() -> dict[str, Any]:
    """Get import history."""
    query = """
    MATCH (tl:TrollList)
    OPTIONAL MATCH (u:User)-[:IMPORTED_FROM]->(tl)
    RETURN tl.id AS id,
           tl.source_type AS source_type,
           tl.source_name AS source_name,
           toString(tl.imported_at) AS imported_at,
           count(u) AS user_count,
           tl.credibility_score AS credibility
    ORDER BY tl.imported_at DESC
    """

    results = await neo4j_driver.execute_query(query)

    return {"imports": results}


@router.delete("/{import_id}")
async def delete_import(import_id: str) -> dict[str, Any]:
    """Revert an import (soft delete)."""
    now = datetime.utcnow().isoformat()

    query = """
    MATCH (tl:TrollList {id: $import_id})
    SET tl.is_active = false,
        tl.deactivated_at = datetime($now)

    WITH tl
    OPTIONAL MATCH (u:User)-[r:IMPORTED_FROM]->(tl)
    WHERE NOT exists((u)-[:IMPORTED_FROM]->(:TrollList {is_active: true}))
      AND NOT exists((u)-[:CLASSIFIED_AS]->(:Classification {source: 'manual'}))
    DELETE r

    RETURN tl.source_name AS name, count(u) AS users_affected
    """

    results = await neo4j_driver.execute_write(query, {"import_id": import_id, "now": now})

    if not results:
        raise HTTPException(status_code=404, detail="Import not found")

    return {
        "import_id": import_id,
        "message": f"Import reverted. {results[0]['users_affected']} users affected.",
    }
