import os
from typing import List
from pydantic import BaseModel, Field

class Settings(BaseModel):
    PROJECT_NAME: str = "Research AI Assistant Backend"
    API_V1_STR: str = "/api/v1"
    
    # Groq Inference Settings
    GROQ_API_KEY: str = Field(default_factory=lambda: os.getenv("GROQ_API_KEY", ""))
    GROQ_API_BASE: str = "https://api.groq.com/openai/v1"
    DEFAULT_MODEL: str = "llama-3.3-70b-versatile"
    FALLBACK_MODEL: str = "llama-3.1-8b-instant"
    TEMPERATURE: float = 0.15
    MAX_TOKENS: int = 4096
    REQUEST_TIMEOUT_SECONDS: float = 60.0
    
    # CORS
    CORS_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
        "*"
    ]
    
    # Preservation & Integrity Thresholds
    SEMANTIC_SIMILARITY_THRESHOLD: float = 0.88
    MAX_DOCUMENT_LENGTH_CHARS: int = 250000

settings = Settings()
