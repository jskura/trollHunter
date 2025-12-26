"""
PageRank scoring implementation using NetworkX.
"""
import math
from datetime import datetime

import networkx as nx

from src.config import settings
from src.db.neo4j import neo4j_driver


async def export_graph_from_neo4j() -> tuple[nx.DiGraph, set[str]]:
    """
    Export interaction graph from Neo4j.

    Returns:
        Tuple of (graph, seed_trolls)
    """
    # Get all users
    users_query = """
    MATCH (u:User)
    RETURN u.twitter_id AS id, u.is_confirmed_troll AS is_troll
    """
    users = await neo4j_driver.execute_query(users_query)

    # Get interactions
    interactions_query = """
    MATCH (a:User)-[r:INTERACTS_WITH]->(b:User)
    RETURN a.twitter_id AS source,
           b.twitter_id AS target,
           r.weight AS weight,
           r.last_interaction AS timestamp
    """
    interactions = await neo4j_driver.execute_query(interactions_query)

    # Build graph
    graph = nx.DiGraph()

    # Add nodes
    seed_trolls = set()
    for user in users:
        graph.add_node(user["id"])
        if user["is_troll"]:
            seed_trolls.add(user["id"])

    # Add edges with time decay
    now = datetime.utcnow()
    for interaction in interactions:
        weight = interaction["weight"] or 1.0

        # Apply time decay if timestamp available
        if interaction["timestamp"]:
            try:
                timestamp = interaction["timestamp"]
                if isinstance(timestamp, str):
                    timestamp = datetime.fromisoformat(timestamp.replace("Z", "+00:00"))
                days = (now - timestamp.replace(tzinfo=None)).days
                decay = math.exp(-settings.TIME_DECAY_LAMBDA * days)
                weight *= decay
            except Exception:
                pass

        graph.add_edge(interaction["source"], interaction["target"], weight=weight)

    return graph, seed_trolls


def calculate_pagerank(graph: nx.DiGraph, seed_trolls: set[str]) -> dict[str, float]:
    """
    Calculate Personalized PageRank scores.

    Args:
        graph: NetworkX directed graph
        seed_trolls: Set of confirmed troll user IDs

    Returns:
        Dictionary mapping user_id to troll_score
    """
    if not graph.nodes():
        return {}

    # Build personalization vector
    personalization = {}
    for node in graph.nodes():
        personalization[node] = 1.0 if node in seed_trolls else 0.0

    # Normalize
    total = sum(personalization.values())
    if total > 0:
        personalization = {k: v / total for k, v in personalization.items()}
    else:
        # No seed trolls - equal distribution
        n = len(personalization)
        personalization = {k: 1.0 / n for k in personalization}

    # Calculate PageRank
    try:
        scores = nx.pagerank(
            graph,
            alpha=settings.PAGERANK_DAMPING_FACTOR,
            personalization=personalization,
            max_iter=settings.PAGERANK_MAX_ITERATIONS,
            tol=settings.PAGERANK_CONVERGENCE_THRESHOLD,
            weight="weight",
        )
    except nx.PowerIterationFailedConvergence:
        # Fallback to simpler calculation
        scores = nx.pagerank(graph, alpha=settings.PAGERANK_DAMPING_FACTOR, weight="weight")

    # Normalize scores to 0-1 range
    if scores:
        max_score = max(scores.values())
        if max_score > 0:
            scores = {k: v / max_score for k, v in scores.items()}

    return scores


async def save_scores_to_neo4j(scores: dict[str, float]) -> int:
    """
    Save calculated scores back to Neo4j.

    Args:
        scores: Dictionary mapping user_id to troll_score

    Returns:
        Number of users updated
    """
    now = datetime.utcnow().isoformat()
    updated = 0

    # Batch update
    batch_size = 100
    user_ids = list(scores.keys())

    for i in range(0, len(user_ids), batch_size):
        batch = user_ids[i : i + batch_size]
        batch_scores = [(uid, scores[uid]) for uid in batch]

        query = """
        UNWIND $batch AS item
        MATCH (u:User {twitter_id: item[0]})
        SET u.troll_score = item[1],
            u.troll_score_updated_at = datetime($now)
        RETURN count(u) AS count
        """

        results = await neo4j_driver.execute_write(
            query, {"batch": batch_scores, "now": now}
        )

        if results:
            updated += results[0]["count"]

    return updated


async def run_pagerank_scoring() -> dict[str, int]:
    """
    Run full PageRank scoring pipeline.

    Returns:
        Summary of scoring run
    """
    print("Starting PageRank scoring...")

    # Export graph
    graph, seed_trolls = await export_graph_from_neo4j()
    print(f"Exported graph: {graph.number_of_nodes()} nodes, {graph.number_of_edges()} edges")
    print(f"Seed trolls: {len(seed_trolls)}")

    if not seed_trolls:
        print("Warning: No seed trolls found. Scoring may not be meaningful.")

    # Calculate PageRank
    scores = calculate_pagerank(graph, seed_trolls)
    print(f"Calculated scores for {len(scores)} users")

    # Save scores
    updated = await save_scores_to_neo4j(scores)
    print(f"Updated {updated} users in Neo4j")

    return {
        "nodes": graph.number_of_nodes(),
        "edges": graph.number_of_edges(),
        "seed_trolls": len(seed_trolls),
        "users_scored": len(scores),
        "users_updated": updated,
    }
