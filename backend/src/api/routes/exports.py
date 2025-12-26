"""
Export-related API endpoints.
"""
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from src.db.neo4j import neo4j_driver

router = APIRouter()


class ExportFilters(BaseModel):
    """Filters for export."""

    min_score: float = 0.0
    max_score: float = 1.0
    status: list[str] | None = None
    source: list[str] | None = None


@router.get("/users")
async def export_users(
    format: str = Query("json", enum=["json", "csv"]),
    min_score: float = Query(0.0, ge=0.0, le=1.0),
    max_score: float = Query(1.0, ge=0.0, le=1.0),
    status: str | None = Query(None),
    source: str | None = Query(None),
    limit: int = Query(1000, ge=1, le=10000),
    offset: int = Query(0, ge=0),
) -> Any:
    """Export users with filters."""
    # Build query with filters
    conditions = ["u.troll_score >= $min_score", "u.troll_score <= $max_score"]

    if status:
        status_list = status.split(",")
        conditions.append("u.classification_status IN $status_list")
    else:
        status_list = None

    if source:
        source_list = source.split(",")
        conditions.append("u.classified_by IN $source_list")
    else:
        source_list = None

    where_clause = " AND ".join(conditions)

    query = f"""
    MATCH (u:User)
    WHERE {where_clause}
    RETURN u.twitter_id AS twitter_id,
           u.username AS username,
           u.display_name AS display_name,
           u.troll_score AS troll_score,
           u.classification_status AS classification_status,
           u.classified_by AS source,
           toString(u.classified_at) AS classified_at,
           u.whitelist_reason AS reason
    ORDER BY u.troll_score DESC
    SKIP $offset
    LIMIT $limit
    """

    params = {
        "min_score": min_score,
        "max_score": max_score,
        "status_list": status_list,
        "source_list": source_list,
        "offset": offset,
        "limit": limit,
    }

    results = await neo4j_driver.execute_query(query, params)

    # Get total count
    count_query = f"""
    MATCH (u:User)
    WHERE {where_clause}
    RETURN count(u) AS total
    """
    count_result = await neo4j_driver.execute_query(
        count_query,
        {
            "min_score": min_score,
            "max_score": max_score,
            "status_list": status_list,
            "source_list": source_list,
        },
    )
    total = count_result[0]["total"] if count_result else 0

    if format == "csv":
        # Generate CSV
        def generate_csv():
            yield "twitter_id,username,display_name,troll_score,classification_status,source,classified_at,reason\n"
            for user in results:
                row = [
                    str(user.get("twitter_id", "")),
                    str(user.get("username", "")),
                    str(user.get("display_name", "")).replace('"', '""'),
                    str(user.get("troll_score", "")),
                    str(user.get("classification_status", "")),
                    str(user.get("source", "")),
                    str(user.get("classified_at", "")),
                    str(user.get("reason", "")).replace('"', '""'),
                ]
                yield ",".join(f'"{v}"' for v in row) + "\n"

        filename = f"trollhunter_export_{datetime.utcnow().strftime('%Y-%m-%d')}.csv"
        return StreamingResponse(
            generate_csv(),
            media_type="text/csv",
            headers={"Content-Disposition": f"attachment; filename={filename}"},
        )

    # Return JSON
    return {
        "export_info": {
            "exported_at": datetime.utcnow().isoformat(),
            "total_users": total,
            "filters_applied": {
                "min_score": min_score,
                "max_score": max_score,
                "status": status_list,
                "source": source_list,
            },
        },
        "total": total,
        "limit": limit,
        "offset": offset,
        "users": results,
    }


@router.get("/user/{twitter_id}/history")
async def export_user_history(twitter_id: str) -> dict[str, Any]:
    """Export full history for a single user."""
    query = """
    MATCH (u:User {twitter_id: $twitter_id})
    OPTIONAL MATCH (u)-[:CLASSIFIED_AS]->(c:Classification)
    OPTIONAL MATCH (u)-[:IMPORTED_FROM]->(tl:TrollList)
    RETURN u.username AS username,
           u.troll_score AS current_score,
           u.classification_status AS current_status,
           collect(DISTINCT {
               type: 'classification',
               timestamp: toString(c.timestamp),
               source: c.source,
               reason: c.reason,
               confidence: c.confidence
           }) AS classifications,
           collect(DISTINCT {
               type: 'import',
               timestamp: toString(tl.imported_at),
               source_name: tl.source_name,
               source_type: tl.source_type
           }) AS imports
    """

    results = await neo4j_driver.execute_query(query, {"twitter_id": twitter_id})

    if not results:
        return {"error": "User not found"}

    result = results[0]

    # Combine and sort history
    history = []
    for c in result["classifications"]:
        if c["timestamp"]:
            history.append(c)
    for i in result["imports"]:
        if i["timestamp"]:
            history.append(i)

    history.sort(key=lambda x: x["timestamp"] or "", reverse=True)

    return {
        "user": {"twitter_id": twitter_id, "username": result["username"]},
        "current_status": result["current_status"],
        "current_score": result["current_score"],
        "history": history,
    }
