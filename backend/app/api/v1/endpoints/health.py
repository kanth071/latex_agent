from fastapi import APIRouter, Query
from typing import Optional, List
from backend.app.services.groq_service import groq_service, clean_api_key

router = APIRouter()

@router.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "service": "Research AI Assistant Central Backend",
        "version": "1.0.0"
    }

@router.get("/models")
async def get_active_models(api_key: Optional[str] = Query(None)):
    key = clean_api_key(api_key)
    models = await groq_service.get_available_chat_models(key)
    return {
        "available_chat_models": models,
        "default_model": models[0] if models else "llama-3.1-8b-instant"
    }
