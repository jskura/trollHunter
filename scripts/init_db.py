#!/usr/bin/env python3
"""
Initialize Neo4j database schema for TrollHunter.

Usage:
    python scripts/init_db.py

Requires:
    - Neo4j running on localhost:7687
    - neo4j Python driver installed
"""

import asyncio
import sys
from pathlib import Path

# Add backend to path
sys.path.insert(0, str(Path(__file__).parent.parent / "backend"))

from src.db.neo4j import neo4j_driver, init_database


async def main():
    print("TrollHunter Database Initialization")
    print("=" * 40)

    try:
        # Verify connection
        print("\n1. Connecting to Neo4j...")
        await neo4j_driver.verify_connectivity()
        print("   ✓ Connected successfully")

        # Initialize schema
        print("\n2. Creating constraints and indexes...")
        await init_database()
        print("   ✓ Schema initialized")

        # Verify
        print("\n3. Verifying schema...")
        constraints = await neo4j_driver.execute_query("SHOW CONSTRAINTS")
        indexes = await neo4j_driver.execute_query("SHOW INDEXES")
        print(f"   ✓ {len(constraints)} constraints created")
        print(f"   ✓ {len(indexes)} indexes created")

        print("\n" + "=" * 40)
        print("Database initialization complete!")

    except Exception as e:
        print(f"\n✗ Error: {e}")
        print("\nMake sure Neo4j is running:")
        print("  cd docker && docker-compose up -d neo4j")
        sys.exit(1)

    finally:
        await neo4j_driver.close()


if __name__ == "__main__":
    asyncio.run(main())
