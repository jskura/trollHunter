"""
Neo4j database connection and utilities.
"""
import logging
from typing import Any

from neo4j import AsyncGraphDatabase, AsyncDriver
from src.config import settings

logger = logging.getLogger("trollhunter.db")


class Neo4jDriver:
    """Async Neo4j driver wrapper."""

    def __init__(self) -> None:
        self._driver: AsyncDriver | None = None

    async def _get_driver(self) -> AsyncDriver:
        """Get or create the Neo4j driver."""
        if self._driver is None:
            self._driver = AsyncGraphDatabase.driver(
                settings.NEO4J_URI,
                auth=(settings.NEO4J_USER, settings.NEO4J_PASSWORD),
            )
        return self._driver

    async def verify_connectivity(self) -> None:
        """Verify connection to Neo4j."""
        driver = await self._get_driver()
        await driver.verify_connectivity()

    async def close(self) -> None:
        """Close the driver connection."""
        if self._driver is not None:
            await self._driver.close()
            self._driver = None

    async def execute_query(
        self,
        query: str,
        parameters: dict[str, Any] | None = None,
        database: str = "neo4j",
    ) -> list[dict[str, Any]]:
        """Execute a Cypher query and return results."""
        driver = await self._get_driver()
        async with driver.session(database=database) as session:
            result = await session.run(query, parameters or {})
            records = await result.data()
            return records

    async def execute_write(
        self,
        query: str,
        parameters: dict[str, Any] | None = None,
        database: str = "neo4j",
    ) -> list[dict[str, Any]]:
        """Execute a write query."""
        driver = await self._get_driver()
        async with driver.session(database=database) as session:
            result = await session.run(query, parameters or {})
            records = await result.data()
            return records


# Singleton instance
neo4j_driver = Neo4jDriver()


async def init_database() -> None:
    """Initialize database schema (constraints and indexes)."""
    constraints = [
        # User constraints
        "CREATE CONSTRAINT user_twitter_id IF NOT EXISTS FOR (u:User) REQUIRE u.twitter_id IS UNIQUE",
        # Tweet constraints
        "CREATE CONSTRAINT tweet_id IF NOT EXISTS FOR (t:Tweet) REQUIRE t.tweet_id IS UNIQUE",
        # TrollList constraints
        "CREATE CONSTRAINT trolllist_id IF NOT EXISTS FOR (tl:TrollList) REQUIRE tl.id IS UNIQUE",
        # Classification constraints
        "CREATE CONSTRAINT classification_id IF NOT EXISTS FOR (c:Classification) REQUIRE c.id IS UNIQUE",
    ]

    indexes = [
        # User indexes
        "CREATE INDEX user_username IF NOT EXISTS FOR (u:User) ON (u.username)",
        "CREATE INDEX user_troll_score IF NOT EXISTS FOR (u:User) ON (u.troll_score)",
        "CREATE INDEX user_classification_status IF NOT EXISTS FOR (u:User) ON (u.classification_status)",
        "CREATE INDEX user_is_confirmed_troll IF NOT EXISTS FOR (u:User) ON (u.is_confirmed_troll)",
        # Tweet indexes
        "CREATE INDEX tweet_created_at IF NOT EXISTS FOR (t:Tweet) ON (t.created_at)",
        "CREATE INDEX tweet_is_flagged IF NOT EXISTS FOR (t:Tweet) ON (t.is_flagged)",
        # Classification indexes
        "CREATE INDEX classification_timestamp IF NOT EXISTS FOR (c:Classification) ON (c.timestamp)",
        "CREATE INDEX classification_source IF NOT EXISTS FOR (c:Classification) ON (c.source)",
        # TrollList indexes
        "CREATE INDEX trolllist_source_type IF NOT EXISTS FOR (tl:TrollList) ON (tl.source_type)",
    ]

    # Relationship indexes (Neo4j 5.x+ supports relationship property indexes)
    relationship_indexes = [
        # Interaction relationship indexes for time-based queries
        "CREATE INDEX rel_retweeted_at IF NOT EXISTS FOR ()-[r:RETWEETED]-() ON (r.at)",
        "CREATE INDEX rel_replied_to_at IF NOT EXISTS FOR ()-[r:REPLIED_TO]-() ON (r.at)",
        "CREATE INDEX rel_quoted_at IF NOT EXISTS FOR ()-[r:QUOTED]-() ON (r.at)",
        "CREATE INDEX rel_likes_at IF NOT EXISTS FOR ()-[r:LIKES]-() ON (r.at)",
        # INTERACTS_WITH aggregate relationship for PageRank
        "CREATE INDEX rel_interacts_with_weight IF NOT EXISTS FOR ()-[r:INTERACTS_WITH]-() ON (r.weight)",
        "CREATE INDEX rel_interacts_with_count IF NOT EXISTS FOR ()-[r:INTERACTS_WITH]-() ON (r.interaction_count)",
    ]

    for query in constraints + indexes + relationship_indexes:
        try:
            await neo4j_driver.execute_write(query)
        except Exception as e:
            logger.warning(f"Could not execute schema query: {e}")
