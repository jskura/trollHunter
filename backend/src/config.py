"""
Application configuration settings.
"""
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    # App
    VERSION: str = "0.1.0"
    ENVIRONMENT: str = "development"
    LOG_LEVEL: str = "DEBUG"

    # Neo4j
    NEO4J_URI: str = "bolt://localhost:7687"
    NEO4J_USER: str = "neo4j"
    NEO4J_PASSWORD: str = "trollhunter123"

    # Scoring
    PAGERANK_DAMPING_FACTOR: float = 0.85
    PAGERANK_MAX_ITERATIONS: int = 100
    PAGERANK_CONVERGENCE_THRESHOLD: float = 1e-6
    TIME_DECAY_LAMBDA: float = 0.01
    MIN_INTERACTIONS_FOR_SCORE: int = 3

    # Thresholds
    SUSPECTED_THRESHOLD: float = 0.3
    CONFIRMED_THRESHOLD: float = 0.7

    # Edge weights
    WEIGHT_RETWEET: float = 1.0
    WEIGHT_QUOTE: float = 0.7
    WEIGHT_REPLY: float = 0.5
    WEIGHT_LIKE: float = 0.2
    WEIGHT_FOLLOW: float = 0.3

    # External APIs
    RAPIDAPI_KEY: str = ""  # For Botometer

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"


settings = Settings()
