import time
from fastapi import APIRouter, HTTPException, Depends
from backend.app.schemas.document import AnalysisRequest, AnalysisResponse, KeyFinding
from backend.app.services.groq_service import groq_service, clean_api_key

router = APIRouter()

@router.post("/analyze", response_model=AnalysisResponse)
async def analyze_document(request: AnalysisRequest):
    t0 = time.time()
    
    text = request.document.raw_text.strip()
    if len(text) < 20:
        raise HTTPException(
            status_code=400,
            detail="Document text is too short to analyze. Ensure accessible content is extracted."
        )

    api_key = clean_api_key(request.api_key)
    if not api_key:
        raise HTTPException(
            status_code=401,
            detail="Groq API key is missing. Please provide your key in request or settings."
        )

    title = request.document.source.title or "Academic Manuscript"
    warnings = []

    try:
        analysis_data = await groq_service.analyze_research_document(
            text=text,
            title=title,
            api_key=api_key,
            operations=request.operations
        )

        findings = []
        for raw_finding in analysis_data.get("key_findings", []):
            if isinstance(raw_finding, dict):
                findings.append(KeyFinding(
                    finding=raw_finding.get("finding", ""),
                    category=raw_finding.get("category", "Contribution"),
                    confidence=float(raw_finding.get("confidence", 0.95))
                ))
            elif isinstance(raw_finding, str):
                findings.append(KeyFinding(finding=raw_finding))

        elapsed_ms = round((time.time() - t0) * 1000, 2)

        return AnalysisResponse(
            paper_title=title,
            document_type=request.document.source.document_type,
            summary=analysis_data.get("summary", ""),
            key_findings=findings,
            methodology=analysis_data.get("methodology", ""),
            limitations=analysis_data.get("limitations", []),
            execution_time_ms=elapsed_ms,
            model_used=analysis_data.get("model_used", "llama-3.3-70b-versatile"),
            warnings=warnings
        )

    except ValueError as val_err:
        raise HTTPException(status_code=400, detail=str(val_err))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Analysis pipeline error: {str(e)}")
