"""
TrollHunter Backend API

Main FastAPI application entry point.
"""
from contextlib import asynccontextmanager
from datetime import datetime
from typing import AsyncGenerator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from src.config import settings
from src.db.neo4j import neo4j_driver
from src.api.routes import users, tweets, scoring, imports, exports, interactions, stats
from src.db.neo4j import init_database
from src.jobs.scheduler import start_scheduler, stop_scheduler
from src.logging_config import setup_logging, get_logger

# Initialize logging
setup_logging()
logger = get_logger("main")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Application lifespan manager - handles startup and shutdown."""
    # Startup
    logger.info(f"Starting TrollHunter Backend v{settings.VERSION}")
    logger.info(f"Environment: {settings.ENVIRONMENT}")

    # Verify Neo4j connection and initialize database
    try:
        await neo4j_driver.verify_connectivity()
        logger.info("Neo4j connection established")
        await init_database()
        logger.info("Database schema initialized")
    except Exception as e:
        logger.warning(f"Neo4j connection failed: {e}")

    # Start background scheduler
    try:
        start_scheduler(pagerank_interval_hours=1)
        logger.info("Background scheduler started")
    except Exception as e:
        logger.warning(f"Scheduler failed to start: {e}")

    yield

    # Shutdown
    logger.info("Shutting down TrollHunter Backend")
    stop_scheduler()
    await neo4j_driver.close()
    logger.info("Shutdown complete")


app = FastAPI(
    title="TrollHunter API",
    description="Local API for troll detection and graph analysis",
    version=settings.VERSION,
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

# CORS middleware for Chrome Extension
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "chrome-extension://*",
        "http://localhost:3000",
        "http://localhost:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(users.router, prefix="/api/users", tags=["Users"])
app.include_router(tweets.router, prefix="/api/tweets", tags=["Tweets"])
app.include_router(scoring.router, prefix="/api/scoring", tags=["Scoring"])
app.include_router(imports.router, prefix="/api/import", tags=["Import"])
app.include_router(exports.router, prefix="/api/export", tags=["Export"])
app.include_router(interactions.router, prefix="/api/interactions", tags=["Interactions"])
app.include_router(stats.router, prefix="/api/stats", tags=["Stats"])


@app.get("/api/health")
async def health_check() -> dict:
    """Health check endpoint."""
    neo4j_status = "unknown"
    try:
        await neo4j_driver.verify_connectivity()
        neo4j_status = "connected"
    except Exception:
        neo4j_status = "disconnected"

    return {
        "status": "healthy",
        "version": settings.VERSION,
        "environment": settings.ENVIRONMENT,
        "timestamp": datetime.utcnow().isoformat(),
        "services": {
            "neo4j": neo4j_status,
        },
    }


@app.get("/")
async def root() -> dict:
    """Root endpoint."""
    return {
        "name": "TrollHunter API",
        "version": settings.VERSION,
        "docs": "/docs",
    }
