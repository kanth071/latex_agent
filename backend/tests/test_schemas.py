import pytest
from backend.app.schemas.document import (
    DocumentSourceInfo,
    BrowserDocumentPayload,
    AnalysisRequest,
    AnalysisResponse,
    KeyFinding
)

def test_document_source_info():
    source = DocumentSourceInfo(
        title="Attention Is All You Need",
        url="https://arxiv.org/abs/1706.03762",
        document_type="arxiv",
        authors=["Vaswani et al."],
        page_count=15
    )
    assert source.title == "Attention Is All You Need"
    assert source.document_type == "arxiv"
    assert len(source.authors) == 1

def test_browser_document_payload():
    source = DocumentSourceInfo(title="Equilibria in Marketplaces", document_type="pdf")
    payload = BrowserDocumentPayload(
        source=source,
        raw_text="In this paper we demonstrate that modular APIs provide stable market equilibrium."
    )
    assert payload.source.title == "Equilibria in Marketplaces"
    assert "modular APIs" in payload.raw_text

def test_analysis_request_and_response():
    source = DocumentSourceInfo(title="Test Paper", document_type="html")
    payload = BrowserDocumentPayload(source=source, raw_text="Sample text for evaluation.")
    
    req = AnalysisRequest(
        document=payload,
        operations=["summary", "key_findings"],
        academic_style="formal",
        api_key="gsk_sample123"
    )
    assert req.academic_style == "formal"
    assert req.api_key == "gsk_sample123"

    finding = KeyFinding(
        finding="92% accuracy on long-form synthesis",
        category="Result",
        confidence=0.98
    )

    resp = AnalysisResponse(
        paper_title="Test Paper",
        document_type="html",
        summary="A concise overview.",
        key_findings=[finding],
        execution_time_ms=124.5,
        model_used="llama-3.3-70b-versatile"
    )
    assert resp.key_findings[0].confidence == 0.98
    assert resp.model_used == "llama-3.3-70b-versatile"
