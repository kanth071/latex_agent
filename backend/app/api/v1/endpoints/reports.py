import base64
from typing import List, Dict, Any, Optional
from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, Field
from backend.app.engines.pdf.pdf_annotator import pdf_annotator
from backend.app.engines.reporting.detailed_report_builder import detailed_report_builder

router = APIRouter()


class PDFAnnotateRequest(BaseModel):
    pdf_base64: Optional[str] = Field(None, description="Base64 encoded original PDF bytes (optional, synthesizes academic paper if omitted)")
    annotations: List[Dict[str, Any]] = Field(..., description="Paragraph annotations with page, x0, y0, x1, y1, category, text")
    title: str = "Research AI Assistant Audit"
    ai_percentage: Optional[float] = 14.0
    word_count: Optional[int] = 4500
    char_count: Optional[int] = 28000


@router.post("/annotate-pdf")
async def annotate_original_pdf(req: PDFAnnotateRequest):
    """
    Option A: Returns original or full synthesized PDF with non-destructive Research Analysis (RA)
    transparent highlight annotations, Cover Page, and AI Writing Overview.
    """
    pdf_bytes = None
    if req.pdf_base64 and len(req.pdf_base64.strip()) > 20:
        try:
            clean_b64 = req.pdf_base64.split(",")[-1]
            pdf_bytes = base64.b64decode(clean_b64)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Invalid base64 PDF stream: {str(e)}")

    try:
        annotated_bytes = pdf_annotator.annotate(
            pdf_bytes=pdf_bytes,
            annotations=req.annotations,
            title=req.title,
            ai_percentage=req.ai_percentage or 14.0,
            word_count=req.word_count or 4500,
            char_count=req.char_count or 28000
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"PDF annotation failed: {str(e)}")

    safe_title = "".join(c if c.isalnum() or c in "-_" else "_" for c in req.title)[:40]
    return Response(
        content=annotated_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="RA_Report_of_{safe_title}.pdf"'}
    )


class DetailedReportRequest(BaseModel):
    report_data: Dict[str, Any] = Field(..., description="Full audit summary data")


@router.post("/detailed-pdf")
async def generate_detailed_report_pdf(req: DetailedReportRequest):
    """
    Option B: Returns Research Analysis (RA) publication-grade detailed audit report PDF
    with complete extracted site/manuscript pages, breakdown, and highlighted excerpts.
    """
    try:
        pdf_bytes = detailed_report_builder.generate_pdf(req.report_data)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Detailed report generation failed: {str(e)}")

    title = req.report_data.get("document_title", "Research_Analysis")
    safe_title = "".join(c if c.isalnum() or c in "-_" else "_" for c in title)[:40]
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="RA_Detailed_Report_{safe_title}.pdf"'}
    )
