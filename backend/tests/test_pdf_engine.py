import os
import pytest
from backend.app.engines.pdf.pdfium_extractor import pdf_extractor

PDF_PATH = "C:/Users/kanth/.gemini/antigravity/brain/703e333b-54fa-41f4-a22c-91029e7347e4/.user_uploaded/media_1793875005431_66024f1d.pdf"

def test_pdfium_extractor_sample_document():
    if not os.path.exists(PDF_PATH):
        pytest.skip("Sample PDF not present in environment.")

    with open(PDF_PATH, "rb") as f:
        pdf_bytes = f.read()

    structure = pdf_extractor.extract(pdf_bytes)
    
    assert structure.page_count == 13
    assert len(structure.paragraphs) > 10
    assert len(structure.sections) > 0
    assert len(structure.full_text) > 1000

    # Verify normalized coordinates
    first_p = structure.paragraphs[0]
    assert 0.0 <= first_p.normalized_bbox.left_pct <= 100.0
    assert 0.0 <= first_p.normalized_bbox.top_pct <= 100.0
    assert first_p.normalized_bbox.width_pct > 0.0
    assert first_p.normalized_bbox.height_pct > 0.0

def test_pdfium_phrase_locator():
    if not os.path.exists(PDF_PATH):
        pytest.skip("Sample PDF not present.")

    with open(PDF_PATH, "rb") as f:
        pdf_bytes = f.read()

    # Search for an known phrase in the report
    res = pdf_extractor.locate_phrase_bbox(pdf_bytes, "Submission ID")
    assert res is not None
    assert res["page"] == 1
    assert "normalized_bbox" in res
    assert res["normalized_bbox"]["width_pct"] > 0
