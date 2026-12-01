import pytest
from backend.app.services.groq_service import clean_api_key, GroqService, POPULAR_CHAT_MODELS

def test_clean_api_key():
    assert clean_api_key(' "gsk_12345" ') == "gsk_12345"
    assert clean_api_key("'gsk_abc'") == "gsk_abc"
    assert clean_api_key("`gsk_xyz`") == "gsk_xyz"
    assert clean_api_key(None) == ""

@pytest.mark.asyncio
async def test_fallback_models_list():
    service = GroqService()
    models = await service.get_available_chat_models("")
    assert len(models) >= 4
    assert "llama-3.3-70b-versatile" in models
    assert "llama-3.1-8b-instant" in models
