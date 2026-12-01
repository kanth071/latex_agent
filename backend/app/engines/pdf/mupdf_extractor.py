import hashlib
import re
from typing import List, Dict, Any, Optional
import pymupdf
from pydantic import BaseModel, Field


class PDFBlockCoords(BaseModel):
    x0: float
    y0: float
    x1: float
    y1: float
    left_pct: float
    top_pct: float
    width_pct: float
    height_pct: float


class StructuredPDFParagraph(BaseModel):
    id: str
    page: int
    text: str
    clean_text: str
    section: str = "General"
    is_heading: bool = False
    is_table: bool = False
    is_equation: bool = False
    is_caption: bool = False
    is_reference: bool = False
    bbox: PDFBlockCoords
    content_hash: str


class StructuredPDFDocument(BaseModel):
    title: str
    page_count: int
    document_type: str  # "normal_pdf", "scanned_pdf", "mixed_pdf"
    is_scanned: bool = False
    extraction_completeness: str  # "100% complete", "partial_scanned"
    total_paragraphs: int
    total_words: int
    paragraphs: List[StructuredPDFParagraph]
    sections: List[str]
    inaccessible_content_notes: List[str] = Field(default_factory=list)
    document_hash: str


class MuPDFExtractor:
    """
    Production-grade scholarly PDF extractor powered by PyMuPDF (MuPDF 1.28+).
    Preserves exact multi-column reading order, paragraph coordinates, and detects scanned pages.
    """

    @staticmethod
    def _to_coords(x0: float, y0: float, x1: float, y1: float, page_w: float, page_h: float) -> PDFBlockCoords:
        w = max(0.0, page_w) or 612.0
        h = max(0.0, page_h) or 792.0
        return PDFBlockCoords(
            x0=round(x0, 2),
            y0=round(y0, 2),
            x1=round(x1, 2),
            y1=round(y1, 2),
            left_pct=round(max(0.0, min(100.0, (x0 / w) * 100)), 2),
            top_pct=round(max(0.0, min(100.0, (y0 / h) * 100)), 2),
            width_pct=round(max(0.0, min(100.0, ((x1 - x0) / w) * 100)), 2),
            height_pct=round(max(0.0, min(100.0, ((y1 - y0) / h) * 100)), 2),
        )

    def extract(self, pdf_bytes: bytes) -> StructuredPDFDocument:
        if not pdf_bytes or len(pdf_bytes) < 10:
            raise ValueError("Empty or invalid PDF byte stream.")

        doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
        page_count = len(doc)
        doc_hash = hashlib.sha256(pdf_bytes[:4096]).hexdigest()[:16]

        paragraphs: List[StructuredPDFParagraph] = []
        sections: List[str] = ["Introduction"]
        current_section = "Introduction"
        inaccessible_notes: List[str] = []
        scanned_pages_count = 0
        total_words = 0

        # Try document metadata for title
        meta_title = (doc.metadata.get("title") or "").strip()
        detected_title = meta_title if len(meta_title) > 3 else ""

        for page_idx in range(page_count):
            page_num = page_idx + 1
            page = doc[page_idx]
            page_w = page.rect.width
            page_h = page.rect.height

            # Check if page is image-only / scanned
            images = page.get_images()
            page_text = page.get_text().strip()
            if len(page_text) < 40 and len(images) > 0:
                scanned_pages_count += 1
                inaccessible_notes.append(
                    f"Page {page_num} appears to be a scanned image ({len(images)} images, {len(page_text)} chars). OCR recommended."
                )

            # Extract layout-aware blocks: (x0, y0, x1, y1, text, block_no, block_type)
            # block_type 0 = text, 1 = image
            raw_blocks = page.get_text("blocks")
            text_blocks = [b for b in raw_blocks if b[6] == 0 and b[4].strip()]

            # Determine column structure (e.g. 2-column layout standard in IEEE / ACM)
            # A block belongs to left column if x1 < mid_page, or right column if x0 > mid_page - 20
            mid_x = page_w / 2.0
            is_two_column = False
            if len(text_blocks) >= 4:
                left_count = sum(1 for b in text_blocks if b[2] < mid_x + 30)
                right_count = sum(1 for b in text_blocks if b[0] > mid_x - 30)
                if left_count >= 2 and right_count >= 2:
                    is_two_column = True

            # Sort blocks to respect scholarly reading order:
            # If two columns: full-width headers first (title/abstract), then Left col (top->bottom), then Right col
            def block_sort_key(b):
                x0, y0, x1, y1, text = b[0], b[1], b[2], b[3], b[4]
                # Is it a full-width block spanning across center? (e.g. Paper Title or Abstract)
                is_span = (x1 - x0) > (page_w * 0.65)
                if is_span:
                    return (0, y0, x0)
                if is_two_column:
                    col_idx = 1 if x0 > mid_x - 15 else 0
                    return (col_idx + 1, y0, x0)
                return (0, y0, x0)

            sorted_blocks = sorted(text_blocks, key=block_sort_key)

            for b_idx, b in enumerate(sorted_blocks):
                x0, y0, x1, y1, raw_txt = b[0], b[1], b[2], b[3], b[4]
                clean = re.sub(r'\s+', ' ', raw_txt).strip()
                if len(clean) < 10:
                    continue

                words_in_block = len(clean.split())
                total_words += words_in_block

                # Title detection on Page 1
                if page_idx == 0 and not detected_title and words_in_block >= 3:
                    if not any(k in clean.lower() for k in ["arxiv", "ieee", "springer", "vol.", "issue", "issn"]):
                        detected_title = clean[:120]

                # Heading detection
                is_heading = False
                heading_pattern = r'^(I{1,3}|IV|V|VI|VII|VIII|IX|X|[1-9]\d?)\.\s+([A-Z\s]{3,50})'
                if re.match(heading_pattern, clean) or (len(clean) < 60 and clean.isupper() and words_in_block < 8):
                    is_heading = True
                    current_section = clean[:60]
                    if current_section not in sections:
                        sections.append(current_section)

                is_table = bool(re.search(r'\b(Table\s+[0-9IVX]+|Tab\.)\b', clean, re.I))
                is_caption = bool(re.search(r'\b(Fig\.|Figure\s+[0-9]+)\b', clean, re.I) and len(clean) < 200)
                is_equation = bool(re.search(r'(=|\\approx|\+|\-|\*|\\sum|\bargmax\b|\bsoftmax\b)', clean) and len(clean) < 100)
                is_ref = bool(re.match(r'^\[\d+\]', clean) or "References" in current_section)

                p_id = f"pdf_p{page_num}_{b_idx}_{hashlib.md5(clean.encode()).hexdigest()[:6]}"
                coords = self._to_coords(x0, y0, x1, y1, page_w, page_h)

                paragraphs.append(StructuredPDFParagraph(
                    id=p_id,
                    page=page_num,
                    text=raw_txt.strip(),
                    clean_text=clean,
                    section=current_section,
                    is_heading=is_heading,
                    is_table=is_table,
                    is_equation=is_equation,
                    is_caption=is_caption,
                    is_reference=is_ref,
                    bbox=coords,
                    content_hash=hashlib.sha256(clean.encode()).hexdigest()[:12]
                ))

        # Determine overall document type
        if scanned_pages_count == page_count and page_count > 0:
            doc_type = "scanned_pdf"
            is_scanned_flag = True
            completeness = "Incomplete (100% scanned images - OCR required)"
        elif scanned_pages_count > 0:
            doc_type = "mixed_pdf"
            is_scanned_flag = False
            completeness = f"Partial ({page_count - scanned_pages_count}/{page_count} text pages extractable)"
        else:
            doc_type = "normal_pdf"
            is_scanned_flag = False
            completeness = "100% complete"

        if not detected_title:
            detected_title = "Academic Research Paper"

        return StructuredPDFDocument(
            title=detected_title,
            page_count=page_count,
            document_type=doc_type,
            is_scanned=is_scanned_flag,
            extraction_completeness=completeness,
            total_paragraphs=len(paragraphs),
            total_words=total_words,
            paragraphs=paragraphs,
            sections=sections,
            inaccessible_content_notes=inaccessible_notes,
            document_hash=doc_hash
        )


pdf_mupdf_extractor = MuPDFExtractor()
