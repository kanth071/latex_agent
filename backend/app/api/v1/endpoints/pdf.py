import base64
from fastapi import APIRouter, HTTPException, UploadFile, File, Form
from typing import Optional
from pydantic import BaseModel
from backend.app.engines.pdf.pdfium_extractor import pdf_extractor, PDFDocumentStructure
from backend.app.engines.pdf.mupdf_extractor import pdf_mupdf_extractor, StructuredPDFDocument

router = APIRouter()

class PDFBase64Payload(BaseModel):
    title: Optional[str] = "Uploaded Research Document"
    pdf_base64: str

class LocatePhraseRequest(BaseModel):
    pdf_base64: str
    phrase: str

@router.post("/extract", response_model=PDFDocumentStructure)
async def extract_pdf_structure(
    file: Optional[UploadFile] = File(None),
    payload: Optional[PDFBase64Payload] = None
):
    """
    Extracts text, section hierarchy, and page-level bounding boxes using Chrome's native PDFium engine.
    """
    pdf_bytes = None

    if file:
        pdf_bytes = await file.read()
    elif payload and payload.pdf_base64:
        try:
            # Handle potential data URL scheme
            clean_b64 = payload.pdf_base64.split(",")[-1]
            pdf_bytes = base64.b64decode(clean_b64)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Invalid base64 PDF stream: {str(e)}")

    if not pdf_bytes or len(pdf_bytes) < 50:
        raise HTTPException(status_code=400, detail="No valid PDF file provided.")

    try:
        structure = pdf_extractor.extract(pdf_bytes)
        return structure
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"PDF extraction error: {str(e)}")

@router.post("/extract-full", response_model=StructuredPDFDocument)
async def extract_pdf_full(
    file: Optional[UploadFile] = File(None),
    payload: Optional[PDFBase64Payload] = None
):
    """
    Extracts complete multi-column text, exact block coordinates, and detects scanned pages via PyMuPDF.
    """
    pdf_bytes = None

    if file:
        pdf_bytes = await file.read()
    elif payload and payload.pdf_base64:
        try:
            clean_b64 = payload.pdf_base64.split(",")[-1]
            pdf_bytes = base64.b64decode(clean_b64)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Invalid base64 PDF stream: {str(e)}")

    if not pdf_bytes or len(pdf_bytes) < 50:
        raise HTTPException(status_code=400, detail="No valid PDF file provided.")

    try:
        structured_doc = pdf_mupdf_extractor.extract(pdf_bytes)
        return structured_doc
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"MuPDF extraction error: {str(e)}")


@router.post("/locate-phrase")
async def locate_phrase_in_pdf(request: LocatePhraseRequest):
    """
    Locates an empirical finding or statement in the PDF and returns its normalized bounding box for UI highlighting.
    """
    try:
        clean_b64 = request.phrase_base64.split(",")[-1] if hasattr(request, "phrase_base64") else request.pdf_base64.split(",")[-1]
        pdf_bytes = base64.b64decode(clean_b64)
    except Exception as e:
        raise HTTPException(status_code=400, detail="Invalid base64 payload")

    location = pdf_extractor.locate_phrase_bbox(pdf_bytes, request.phrase)
    if not location:
        return {"found": False, "message": "Phrase not located on visual text layer."}

    return {"found": True, "location": location}
