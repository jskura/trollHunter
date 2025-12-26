# TrollHunter Docker Configuration

> **Status**: Development
> **Services**: Neo4j, Backend (optional)

## Overview

Docker configuration for running TrollHunter services in containers. Primarily used for:

- **Neo4j Database** - Graph database for storing user/tweet data
- **Backend** - FastAPI application (optional, can run locally)

## Directory Structure

```
docker/
├── docker-compose.yml      # Service definitions
├── neo4j/
│   └── import/             # Data import directory for Neo4j
└── README.md               # This file
```

## Services

### Neo4j

Graph database running Neo4j Community Edition 5.x.

| Port | Purpose |
|------|---------|
| 7474 | HTTP (Browser UI) |
| 7687 | Bolt (Driver connection) |

**Plugins included**:
- APOC (utility procedures)
- Graph Data Science (PageRank, etc.)

### Backend (Optional)

FastAPI backend can be run in Docker instead of locally.

| Port | Purpose |
|------|---------|
| 8000 | REST API |

## Quick Start

### Start Neo4j Only

```bash
cd docker
docker-compose up -d neo4j
```

Access Neo4j Browser: http://localhost:7474
- Username: `neo4j`
- Password: `trollhunter123`

### Start All Services

```bash
cd docker
docker-compose up -d
```

### Stop Services

```bash
docker-compose down
```

### Stop and Remove Volumes (reset data)

```bash
docker-compose down -v
```

## Configuration

### Environment Variables

Neo4j:
```yaml
NEO4J_AUTH: neo4j/trollhunter123
NEO4J_PLUGINS: '["apoc", "graph-data-science"]'
NEO4J_dbms_memory_heap_max__size: 1G
```

Backend:
```yaml
NEO4J_URI: bolt://neo4j:7687
NEO4J_USER: neo4j
NEO4J_PASSWORD: trollhunter123
```

### Volumes

| Volume | Purpose |
|--------|---------|
| `neo4j_data` | Database data |
| `neo4j_logs` | Log files |
| `neo4j_plugins` | Plugins |

### Networks

All services connect via `trollhunter-network` bridge network.

## Common Commands

```bash
# View logs
docker-compose logs -f neo4j
docker-compose logs -f backend

# Restart a service
docker-compose restart neo4j

# Execute Cypher query
docker exec -it trollhunter-neo4j cypher-shell -u neo4j -p trollhunter123

# Check service health
docker-compose ps
```

## Troubleshooting

### Neo4j won't start
- Check if port 7474/7687 is already in use
- Ensure Docker has enough memory allocated

### Backend can't connect to Neo4j
- Wait for Neo4j health check to pass
- Check network connectivity: `docker network inspect docker_trollhunter-network`

### Reset everything
```bash
docker-compose down -v
docker-compose up -d
```

## Related Documentation

- [ADR-001: Database Neo4j](../docs/decisions/ADR-001-database-neo4j.md)
- [System Overview](../docs/architecture/system-overview.md)
