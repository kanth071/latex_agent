from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field

class DocumentSourceInfo(BaseModel):
    title: str = Field(..., description="Document or Paper Title")
    url: Optional[str] = Field(None, description="Active browser URL")
    document_type: str = Field("html", description="Document type: html, pdf, overleaf, arxiv, ieee, etc.")
    page_count: Optional[int] = Field(None, description="Page count if PDF")
    authors: Optional[List[str]] = Field(default_factory=list, description="Extracted author names")
    abstract: Optional[str] = Field(None, description="Extracted paper abstract")

class DocumentSection(BaseModel):
    heading: str
    content: str
    page_number: Optional[int] = None
    level: int = 1

class BrowserDocumentPayload(BaseModel):
    source: DocumentSourceInfo
    raw_text: str = Field(..., description="Extracted academic text from browser")
    sections: Optional[List[DocumentSection]] = Field(default_factory=list)
    pdf_binary_base64: Optional[str] = Field(None, description="Raw PDF binary if tab was PDF")

class KeyFinding(BaseModel):
    finding: str
    category: str = Field("Contribution", description="Methodology, Result, Contribution, Architecture")
    page_number: Optional[int] = None
    section: Optional[str] = None
    confidence: float = 0.95

class AnalysisRequest(BaseModel):
    model_config = {"protected_namespaces": ()}
    document: BrowserDocumentPayload
    operations: List[str] = Field(
        default=["summary", "key_findings", "methodology", "limitations"],
        description="Operations to run on the document"
    )
    academic_style: str = Field("formal", description="IEEE Formal, Concise, Technical, Natural")
    api_key: Optional[str] = Field(None, description="User Groq API key")
    model_override: Optional[str] = Field(None, description="Optional custom model override")

class LaTeXRewriteRequest(BaseModel):
    latex_code: str
    style: str = "formal"
    target_section: Optional[str] = None
    api_key: Optional[str] = None

class LaTeXRewriteResponse(BaseModel):
    model_config = {"protected_namespaces": ()}
    original_text: str
    revised_text: str
    protected_tokens_count: int
    missing_tokens: List[str] = []
    delimiters_balanced: bool = True
    section_detected: str = "general"
    model_used: str

class AnalysisResponse(BaseModel):
    model_config = {"protected_namespaces": ()}
    paper_title: str
    document_type: str
    summary: Optional[str] = None
    key_findings: Optional[List[KeyFinding]] = None
    methodology: Optional[str] = None
    limitations: Optional[List[str]] = None
    ai_writing_indicator: Optional[Dict[str, Any]] = None
    similarity_screening: Optional[Dict[str, Any]] = None
    latex_rewrite: Optional[LaTeXRewriteResponse] = None
    execution_time_ms: float
    model_used: str
    warnings: List[str] = Field(default_factory=list)
