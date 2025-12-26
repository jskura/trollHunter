# TrollHunter Scripts

> **Purpose**: Utility and setup scripts for development and maintenance

## Overview

This directory contains helper scripts for setting up and maintaining the TrollHunter project.

## Directory Structure

```
scripts/
├── init-neo4j.cypher       # Neo4j schema initialization (Cypher)
├── init_db.py              # Database initialization (Python)
└── README.md               # This file
```

## Scripts

### `init-neo4j.cypher`

**Purpose**: Initialize Neo4j database schema with constraints and indexes.

**Usage**:
```bash
# Via Neo4j Browser
# Copy and paste contents into Neo4j Browser query box

# Via cypher-shell
cat scripts/init-neo4j.cypher | docker exec -i trollhunter-neo4j cypher-shell -u neo4j -p trollhunter123
```

**Creates**:
- Constraints: unique twitter_id for User, Tweet, TrollList, Classification
- Indexes: username, troll_score, classification_status, timestamps

### `init_db.py`

**Purpose**: Python script to initialize database schema programmatically.

**Usage**:
```bash
cd backend
source venv/bin/activate  # or .\venv\Scripts\activate on Windows
python ../scripts/init_db.py
```

**Note**: This is also called automatically when the backend starts.

## Adding New Scripts

When adding new scripts:

1. Use descriptive names: `verb-noun.ext` (e.g., `export-data.py`)
2. Add documentation header in the script
3. Update this README with usage instructions
4. Make scripts executable on Unix: `chmod +x script.sh`

## Related Documentation

- [Backend README](../backend/README.md)
- [Docker README](../docker/README.md)
