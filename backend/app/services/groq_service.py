import re
import json
import time
from typing import List, Dict, Any, Optional
import httpx
from groq import Groq
from backend.app.core.config import settings

POPULAR_CHAT_MODELS = [
    "llama-3.3-70b-versatile",
    "llama-3.1-8b-instant",
    "qwen-2.5-32b",
    "deepseek-r1-distill-llama-70b",
    "gemma2-9b-it",
    "mixtral-8x7b-32768"
]

def clean_api_key(key: Optional[str]) -> str:
    if not key:
        return settings.GROQ_API_KEY.strip()
    return key.strip().strip('"\'`').strip()

class GroqService:
    def __init__(self):
        self._cached_models: Optional[List[str]] = None
        self._cache_time: float = 0.0

    async def get_available_chat_models(self, api_key: str) -> List[str]:
        cleaned = clean_api_key(api_key)
        if not cleaned:
            return POPULAR_CHAT_MODELS

        now = time.time()
        if self._cached_models and (now - self._cache_time < 300):
            return self._cached_models

        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(
                    f"{settings.GROQ_API_BASE}/models",
                    headers={"Authorization": f"Bearer {cleaned}"}
                )
                if resp.status_code == 200:
                    data = resp.json()
                    raw_models = [m["id"] for m in data.get("data", [])]
                    
                    # Filter out non-chat / guard / whisper / vision
                    filtered = [
                        m for m in raw_models
                        if not any(x in m.lower() for x in ["whisper", "embed", "tts", "guard", "vision", "specdec"])
                    ]
                    
                    if filtered:
                        # Prioritize 70b and 8b instant
                        filtered.sort(key=lambda m: (
                            100 if "llama-3.3-70b" in m.lower() else
                            90 if "llama-3.1-8b-instant" in m.lower() else
                            80 if "70b" in m.lower() else
                            70 if "8b" in m.lower() else 10
                        ), reverse=True)
                        
                        self._cached_models = filtered
                        self._cache_time = now
                        return filtered
                elif resp.status_code == 401:
                    raise ValueError("Invalid Groq API Key. Please verify in Settings.")
        except ValueError:
            raise
        except Exception:
            pass

        return POPULAR_CHAT_MODELS

    async def call_groq_with_fallback(
        self,
        api_key: str,
        messages: List[Dict[str, str]],
        temperature: float = 0.15,
        response_json: bool = False,
        max_tokens: int = 4096
    ) -> Dict[str, Any]:
        cleaned = clean_api_key(api_key)
        if not cleaned:
            raise ValueError("Groq API key is not configured. Please supply a valid key.")

        models = await self.get_available_chat_models(cleaned)
        last_error = ""

        for model in models:
            try:
                client = Groq(api_key=cleaned, timeout=settings.REQUEST_TIMEOUT_SECONDS)
                
                kwargs: Dict[str, Any] = {
                    "model": model,
                    "messages": messages,
                    "temperature": temperature,
                    "max_tokens": max_tokens,
                }
                
                if response_json:
                    kwargs["response_format"] = {"type": "json_object"}

                response = client.chat.completions.create(**kwargs)
                content = response.choices[0].message.content or ""
                
                return {
                    "content": content.strip(),
                    "model_used": model
                }
            except Exception as e:
                err_str = str(e)
                last_error = err_str
                
                if "401" in err_str or "invalid api key" in err_str.lower():
                    raise ValueError("Invalid Groq API key. Please check your credentials.")
                
                # If rate limited (429), try next model in tier
                if "429" in err_str or "rate limit" in err_str.lower():
                    continue
                
                # If model deprecated/not found, continue
                continue

        raise RuntimeError(f"All Groq inference models failed: {last_error}")

    async def analyze_research_document(
        self,
        text: str,
        title: str,
        api_key: str,
        operations: List[str]
    ) -> Dict[str, Any]:
        """
        Executes structured academic extraction and synthesis.
        Guarantees structured JSON output adhering to scholarly standards.
        """
        truncated_text = text[:18000] # Safe token window
        
        system_prompt = (
            "You are a Senior Principal Research Scientist and Peer Reviewer for IEEE, ACM, and Nature. "
            "Analyze the following research document rigorously. "
            "Never invent claims, experimental metrics, or citations. "
            "You MUST respond ONLY with a valid JSON object matching the requested schema."
        )

        user_prompt = f"""DOCUMENT TITLE: {title}

DOCUMENT CONTENT:
\"\"\"
{truncated_text}
\"\"\"

Produce a comprehensive research analysis JSON object with these EXACT keys:
{{
  "summary": "A cohesive 2-3 paragraph academic synthesis of the core contribution, problem addressed, and empirical findings.",
  "key_findings": [
    {{
      "finding": "Specific technical discovery or novelty with exact metric if available",
      "category": "Methodology or Result or Architecture",
      "confidence": 0.98
    }}
  ],
  "methodology": "Detailed overview of the research framework, experimental setup, datasets, and baseline comparisons.",
  "limitations": [
    "Identified limitation or open research question mentioned in the paper"
  ]
}}"""

        res = await self.call_groq_with_fallback(
            api_key=api_key,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt}
            ],
            temperature=0.15,
            response_json=True
        )

        try:
            parsed = json.loads(res["content"])
            parsed["model_used"] = res["model_used"]
            return parsed
        except json.JSONDecodeError:
            # Fallback regex extraction
            match = re.search(r'\{[\s\S]*\}', res["content"])
            if match:
                parsed = json.loads(match.group(0))
                parsed["model_used"] = res["model_used"]
                return parsed
            raise ValueError("Failed to parse structured JSON from Groq response.")

groq_service = GroqService()
