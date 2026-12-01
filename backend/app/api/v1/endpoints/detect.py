from typing import List, Dict, Any, Optional
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from backend.app.engines.ai_evaluator.paragraph_detector import (
    paragraph_ai_detector,
    DocumentDetectionSummary
)

router = APIRouter()


class DocumentDetectRequest(BaseModel):
    title: str = "Research Document"
    paragraphs: List[Dict[str, Any]]
    completeness: str = "100% complete"


@router.post("/document", response_model=DocumentDetectionSummary)
async def detect_document_paragraphs(req: DocumentDetectRequest):
    """
    Evaluates complete document paragraph-by-paragraph with multi-signal detection
    (burstiness, perplexity, clichés) and deduplication caching.
    """
    if not req.paragraphs:
        raise HTTPException(status_code=400, detail="No paragraphs provided for evaluation.")

    summary = paragraph_ai_detector.evaluate_document(
        title=req.title,
        paragraphs=req.paragraphs,
        completeness=req.completeness
    )
    return summary
