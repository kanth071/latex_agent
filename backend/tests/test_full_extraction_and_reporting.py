import io
import pytest
import pymupdf
from fastapi.testclient import TestClient
from backend.app.main import app
from backend.app.engines.pdf.mupdf_extractor import pdf_mupdf_extractor
from backend.app.engines.pdf.pdf_annotator import pdf_annotator
from backend.app.engines.ai_evaluator.paragraph_detector import paragraph_ai_detector
from backend.app.engines.reporting.detailed_report_builder import detailed_report_builder

client = TestClient(app)


def create_sample_academic_pdf() -> bytes:
    """Creates a synthetic 2-page academic paper PDF in memory with title, headings, and columns."""
    doc = pymupdf.open()
    
    # Page 1
    page1 = doc.new_page(width=612, height=792)
    page1.insert_text((72, 72), "Deep Learning Architectures for Academic Document Intelligence", fontsize=14)
    page1.insert_text((72, 96), "Abstract: We present an autonomous document intelligence assistant.", fontsize=10)
    page1.insert_text((72, 130), "1. INTRODUCTION", fontsize=11)
    page1.insert_text((72, 150), "Scientific paper comprehension requires analyzing complete text hierarchy.", fontsize=10)
    page1.insert_text((72, 170), "Equation 1: E = mc^2 + \\sum_{i=1}^n x_i", fontsize=10)
    
    # Left column vs Right column
    page1.insert_text((72, 220), "Left column paragraph detailing methodology protocols.", fontsize=9)
    page1.insert_text((330, 220), "Right column paragraph presenting empirical evaluations.", fontsize=9)

    # Page 2
    page2 = doc.new_page(width=612, height=792)
    page2.insert_text((72, 72), "2. RESULTS AND BENCHMARKS", fontsize=11)
    page2.insert_text((72, 96), "The model achieves 94.2% accuracy on long-form scholarly extraction.", fontsize=10)
    page2.insert_text((72, 130), "[1] Vaswani et al., Attention is all you need, NeurIPS 2017.", fontsize=9)

    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


def test_mupdf_extraction():
    pdf_bytes = create_sample_academic_pdf()
    doc = pdf_mupdf_extractor.extract(pdf_bytes)

    assert doc.page_count == 2
    assert "Deep Learning" in doc.title
    assert doc.document_type == "normal_pdf"
    assert doc.is_scanned is False
    assert doc.total_paragraphs > 0
    assert len(doc.paragraphs) >= 5

    # Verify paragraph coordinates
    p1 = doc.paragraphs[0]
    assert p1.bbox.left_pct >= 0.0
    assert p1.bbox.top_pct >= 0.0
    assert p1.content_hash is not None


def test_paragraph_ai_detector_and_caching():
    detector = paragraph_ai_detector

    # Human-like paragraph (diverse sentence lengths)
    human_p = (
        "We observed surprising variance in training dynamics across epochs. "
        "Short runs failed. "
        "However, when scaled up with carefully tuned warmup schedules and adaptive decay, convergence accelerated significantly."
    )
    res_human = detector.evaluate_paragraph(
        paragraph_id="p_1",
        section="Observations",
        text=human_p
    )
    assert res_human.category == "human_like"
    assert res_human.color == "green"
    assert res_human.confidence_percent < 45.0

    # Strong AI-like paragraph (repetitive cliches, uniform sentence length)
    ai_p = (
        "It is important to emphasize that this framework plays a pivotal role in modern science. "
        "Furthermore, it is worth noting that our methodology delves into the fundamental mechanisms. "
        "In summary, this demonstrates a testament to our novel and robust architecture."
    )
    res_ai = detector.evaluate_paragraph(
        paragraph_id="p_2",
        section="Discussion",
        text=ai_p
    )
    assert res_ai.category in ["strong_ai", "mixed_uncertain"]
    assert res_ai.color in ["red", "yellow"]
    assert res_ai.cliche_count >= 2

    # Verify Caching: Second call with identical text reuses cached result
    cached_res = detector.evaluate_paragraph(
        paragraph_id="p_2_dup",
        section="Discussion",
        text=ai_p
    )
    assert cached_res.content_hash == res_ai.content_hash


def test_pdf_annotator_preserves_layout():
    pdf_bytes = create_sample_academic_pdf()
    annotations = [
        {"page": 1, "x0": 72, "y0": 130, "x1": 300, "y1": 150, "category": "strong_ai", "label": "AI Pattern 85%"},
        {"page": 1, "x0": 72, "y0": 220, "x1": 250, "y1": 240, "category": "human_like"},
    ]
    annotated = pdf_annotator.annotate(pdf_bytes, annotations, title="Test Audit")
    assert len(annotated) > 100
    
    # Open annotated document and verify annotations and iThenticate front matter were added
    doc = pymupdf.open(stream=annotated, filetype="pdf")
    # 2 original pages + 2 iThenticate front-matter pages (Cover Page + AI Overview) = 4 pages
    assert len(doc) == 4
    # The original first page is now at page index 2 (Page 3 of 4)
    annots = list(doc[2].annots())
    assert len(annots) >= 1
    doc.close()


def test_detailed_report_builder_pdf():
    report_data = {
        "document_title": "Deep Learning Architectures for Document Intelligence",
        "source_url": "https://arxiv.org/abs/2502.99999",
        "total_paragraphs": 12,
        "analyzed_paragraphs": 10,
        "overall_ai_indicator_percent": 12.5,
        "extraction_completeness": "100% complete",
        "category_breakdown": {
            "strong_ai": 1,
            "mixed_uncertain": 1,
            "human_like": 8,
            "exempt": 2
        },
        "paragraphs": [
            {
                "paragraph_id": "p_0",
                "section": "Abstract",
                "category": "human_like",
                "original_text": "We present an autonomous document intelligence assistant.",
                "explanation": "Natural academic sentence structure."
            },
            {
                "paragraph_id": "p_5",
                "section": "Discussion",
                "category": "strong_ai",
                "original_text": "Furthermore, it is worth noting that our framework plays a pivotal role.",
                "explanation": "Low burstiness with 2 formulaic clichés."
            }
        ]
    }
    pdf_bytes = detailed_report_builder.generate_pdf(report_data)
    assert len(pdf_bytes) > 1000
    assert pdf_bytes.startswith(b"%PDF")


def test_api_detect_document_endpoint():
    payload = {
        "title": "OralGrade: Histopathological Classification",
        "paragraphs": [
            {"id": "p_1", "section": "Abstract", "text": "Oral cancer remains a burden on public health with challenging diagnostic criteria."},
            {"id": "p_2", "section": "Intro", "text": "It is important to emphasize that this framework plays a pivotal role in modern classification."}
        ],
        "completeness": "100% complete"
    }
    resp = client.post("/api/v1/detect/document", json=payload)
    assert resp.status_code == 200
    data = resp.json()
    assert data["document_title"] == payload["title"]
    assert len(data["paragraphs"]) == 2
    assert "overall_ai_indicator_percent" in data


def test_api_reports_detailed_pdf_endpoint():
    payload = {
        "report_data": {
            "document_title": "Cancer Diagnosis Review",
            "source_url": "https://doi.org/10.1109/sample",
            "total_paragraphs": 4,
            "category_breakdown": {"strong_ai": 0, "mixed_uncertain": 1, "human_like": 3, "exempt": 0},
            "paragraphs": []
        }
    }
    resp = client.post("/api/v1/reports/detailed-pdf", json=payload)
    assert resp.status_code == 200
    assert resp.headers["content-type"] == "application/pdf"
    assert resp.content.startswith(b"%PDF")


def test_pdf_annotator_synthesizes_academic_paper_from_html():
    annotations = [
        {
            "id": "p_0",
            "text": "Deep neural networks have revolutionized scholarly literature analysis across diverse disciplines.",
            "category": "human_like"
        },
        {
            "id": "p_1",
            "text": "Furthermore, it is worth noting that this architecture plays a pivotal role in accelerating scientific discovery.",
            "category": "strong_ai"
        }
    ]
    # No source PDF passed (synthesized from HTML)
    pdf_bytes = pdf_annotator.annotate(
        pdf_bytes=None,
        annotations=annotations,
        title="Automated Literature Analysis",
        ai_percentage=50.0
    )
    assert len(pdf_bytes) > 500
    doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    # At least Cover Page (1) + Overview Page (2) + Synthesized Academic Paper (3)
    assert len(doc) >= 3
    doc.close()


def test_api_annotate_pdf_endpoint_supports_optional_pdf_bytes():
    payload = {
        "title": "ClinicTrack Portable Clinics",
        "annotations": [
            {
                "page": 1,
                "x0": 100,
                "y0": 150,
                "x1": 400,
                "y1": 200,
                "category": "strong_ai",
                "text": "Doctor recognition SCRFD finds faces, keypoints align them."
            }
        ],
        "ai_percentage": 18.5,
        "word_count": 5200,
        "char_count": 32000
    }
    resp = client.post("/api/v1/reports/annotate-pdf", json=payload)
    assert resp.status_code == 200
    assert resp.headers["content-type"] == "application/pdf"
    assert "RA_Report_of_ClinicTrack" in resp.headers["content-disposition"]
    assert resp.content.startswith(b"%PDF")

    doc = pymupdf.open(stream=resp.content, filetype="pdf")
    cover_text = doc[0].get_text()
    assert "Research Analysis (RA)" in cover_text
    assert "iThenticate" not in cover_text
    doc.close()


def test_multi_page_site_synthesis_preserves_all_pages_and_escapes_xml():
    # Generate 45 long paragraphs so synthesized document must spill onto multiple pages
    paragraphs = [
        {
            "paragraph_id": f"p_{i}",
            "id": f"p_{i}",
            "section": "Experiments",
            "category": "strong_ai" if i % 5 == 0 else "human_like",
            "original_text": (
                f"Paragraph {i}: Empirical validation with x < y & variance alpha <= 0.05 demonstrates "
                "consistent convergence across all training epochs on multi-center hospital cohorts."
            ),
            "explanation": "Statistical pattern verification."
        }
        for i in range(45)
    ]

    # Option A annotated multi-page synthesis
    ann_bytes = pdf_annotator.annotate(
        pdf_bytes=None,
        annotations=paragraphs,
        title="Multi-Page Web Site Research Paper",
        ai_percentage=20.0,
        word_count=900,
        char_count=6000
    )
    ann_doc = pymupdf.open(stream=ann_bytes, filetype="pdf")
    # 2 front pages + at least 2 content pages = >= 4 pages
    assert len(ann_doc) >= 4
    full_pdf_text = "\n".join(page.get_text() for page in ann_doc)
    assert "Paragraph 44:" in full_pdf_text
    assert "Research Analysis (RA)" in full_pdf_text
    assert "iThenticate" not in full_pdf_text
    ann_doc.close()

    # Option B detailed report with XML characters (<, >, &) & full content
    det_bytes = detailed_report_builder.generate_pdf({
        "document_title": "Multi-Page Site Audit & Validation",
        "source_url": "https://example.org/paper",
        "total_paragraphs": len(paragraphs),
        "analyzed_paragraphs": len(paragraphs),
        "overall_ai_indicator_percent": 20.0,
        "category_breakdown": {"strong_ai": 9, "mixed_uncertain": 0, "human_like": 36, "exempt": 0},
        "paragraphs": paragraphs
    })
    det_doc = pymupdf.open(stream=det_bytes, filetype="pdf")
    assert len(det_doc) >= 3
    det_text = "\n".join(page.get_text() for page in det_doc)
    assert "Paragraph 44:" in det_text
    assert "Research Analysis (RA)" in det_text
    assert "iThenticate" not in det_text
    det_doc.close()
