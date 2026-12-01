import io
import re
from typing import List, Dict, Any, Optional
import pypdfium2 as pdfium
from pydantic import BaseModel, Field

class NormalizedBoundingBox(BaseModel):
    left_pct: float = Field(..., description="Percentage from left (0-100)")
    top_pct: float = Field(..., description="Percentage from top (0-100)")
    width_pct: float = Field(..., description="Width percentage (0-100)")
    height_pct: float = Field(..., description="Height percentage (0-100)")

class ExtractedParagraph(BaseModel):
    text: str
    page: int
    raw_bbox: List[float]  # [left, bottom, right, top] in PDF points
    normalized_bbox: NormalizedBoundingBox
    is_heading: bool = False
    is_table: bool = False
    is_equation: bool = False

class ExtractedSection(BaseModel):
    heading: str
    page_start: int
    paragraphs: List[str] = Field(default_factory=list)

class PDFDocumentStructure(BaseModel):
    title: str
    page_count: int
    paragraphs: List[ExtractedParagraph]
    sections: List[ExtractedSection]
    full_text: str
    tables_count: int = 0
    equations_count: int = 0

class PDFiumExtractor:
    """
    High-precision, coordinate-aware PDF reader utilizing Google Chrome's PDFium engine.
    Extracts complete text, section hierarchies, and page coordinates for in-browser visual overlays.
    """

    @staticmethod
    def _pdf_to_browser_coords(
        left: float, bottom: float, right: float, top: float, page_w: float, page_h: float
    ) -> NormalizedBoundingBox:
        """
        Converts native PDF coordinates (origin bottom-left) to browser DOM percentage coordinates (origin top-left).
        """
        if page_w <= 0: page_w = 612.0
        if page_h <= 0: page_h = 792.0

        # In browser: y=0 is TOP of page
        browser_top = page_h - top
        browser_left = left
        width = max(0.0, right - left)
        height = max(0.0, top - bottom)

        return NormalizedBoundingBox(
            left_pct=round(max(0.0, min(100.0, (browser_left / page_w) * 100)), 2),
            top_pct=round(max(0.0, min(100.0, (browser_top / page_h) * 100)), 2),
            width_pct=round(max(0.0, min(100.0, (width / page_w) * 100)), 2),
            height_pct=round(max(0.0, min(100.0, (height / page_h) * 100)), 2)
        )

    def extract(self, pdf_bytes: bytes) -> PDFDocumentStructure:
        if not pdf_bytes or len(pdf_bytes) < 10:
            raise ValueError("Empty or invalid PDF byte stream.")

        doc = pdfium.PdfDocument(pdf_bytes)
        page_count = len(doc)
        all_paragraphs: List[ExtractedParagraph] = []
        sections: List[ExtractedSection] = []
        full_text_parts: List[str] = []
        
        doc_title = "Research Paper"
        tables_count = 0
        equations_count = 0

        current_section = ExtractedSection(heading="Introduction", page_start=1)

        for page_idx in range(page_count):
            page = doc[page_idx]
            page_w, page_h = page.get_size()
            textpage = page.get_textpage()
            
            raw_page_text = textpage.get_text_range()
            if not raw_page_text.strip():
                continue

            full_text_parts.append(raw_page_text.strip())

            # Detect title from first page
            if page_idx == 0:
                first_lines = [l.strip() for l in raw_page_text.split('\n') if l.strip()]
                if first_lines:
                    # Filter out institution header if possible
                    candidate = first_lines[0]
                    if len(first_lines) > 1 and ("university" in candidate.lower() or "institute" in candidate.lower() or "journal" in candidate.lower()):
                        candidate = first_lines[1]
                    doc_title = candidate[:120]

            # Split into semantic paragraph blocks
            raw_blocks = re.split(r'\n\s*\n', raw_page_text)
            char_offset = 0

            for block in raw_blocks:
                block_clean = block.replace('\n', ' ').strip()
                if len(block_clean) < 15:
                    char_offset += len(block) + 2
                    continue

                # Heuristic: Detect headings
                is_heading = False
                heading_match = re.match(r'^(I{1,3}|IV|V|VI|VII|VIII|IX|X|[0-9]+)\.\s+([A-Z\s]{3,40})', block_clean)
                if heading_match or (len(block_clean) < 60 and block_clean.isupper()):
                    is_heading = True
                    current_section = ExtractedSection(
                        heading=block_clean[:60],
                        page_start=page_idx + 1
                    )
                    sections.append(current_section)
                else:
                    current_section.paragraphs.append(block_clean)

                # Detect table/equation
                is_table = bool(re.search(r'\b(Table\s+[0-9IVX]+|Precision|Recall|F1-Score|Dataset)\b', block_clean, re.I) and '\t' in block)
                is_equation = bool(re.search(r'(=|\\approx|\+|\-|\*|\\sum|\\int|\bargmax\b|\bsoftmax\b)', block_clean) and len(block_clean) < 120)
                
                if is_table: tables_count += 1
                if is_equation: equations_count += 1

                # Find character bounding box for this paragraph block
                block_start = raw_page_text.find(block[:25], char_offset)
                if block_start == -1:
                    block_start = char_offset
                block_end = min(textpage.count_chars() - 1, block_start + len(block_clean))

                try:
                    b_start = textpage.get_charbox(block_start)
                    b_end = textpage.get_charbox(max(block_start, block_end - 1))
                    
                    left = min(b_start[0], b_end[0])
                    bottom = min(b_start[1], b_end[1])
                    right = max(b_start[2], b_end[2])
                    top = max(b_start[3], b_end[3])
                except Exception:
                    # Default margins if glyph lookup fails
                    left, bottom, right, top = 54.0, 72.0, page_w - 54.0, page_h - 72.0

                norm_box = self._pdf_to_browser_coords(left, bottom, right, top, page_w, page_h)

                all_paragraphs.append(ExtractedParagraph(
                    text=block_clean,
                    page=page_idx + 1,
                    raw_bbox=[round(left, 1), round(bottom, 1), round(right, 1), round(top, 1)],
                    normalized_bbox=norm_box,
                    is_heading=is_heading,
                    is_table=is_table,
                    is_equation=is_equation
                ))

                char_offset = block_end + 2

        if not sections and all_paragraphs:
            sections.append(ExtractedSection(
                heading="General Document",
                page_start=1,
                paragraphs=[p.text for p in all_paragraphs if not p.is_heading]
            ))

        return PDFDocumentStructure(
            title=doc_title,
            page_count=page_count,
            paragraphs=all_paragraphs,
            sections=sections,
            full_text="\n\n".join(full_text_parts),
            tables_count=tables_count,
            equations_count=equations_count
        )

    def locate_phrase_bbox(self, pdf_bytes: bytes, phrase: str) -> Optional[Dict[str, Any]]:
        """
        Searches the PDF for a key finding phrase and returns its page number and browser percentage coordinates.
        """
        if not phrase or len(phrase) < 5:
            return None

        doc = pdfium.PdfDocument(pdf_bytes)
        clean_phrase = phrase.strip()[:60] # First 60 chars

        for page_idx in range(len(doc)):
            page = doc[page_idx]
            page_w, page_h = page.get_size()
            textpage = page.get_textpage()
            
            searcher = textpage.search(clean_phrase, match_case=False)
            match_res = searcher.get_next()
            if match_res:
                start_char, char_count = match_res
                end_char = max(start_char, start_char + char_count - 1)
                try:
                    b_start = textpage.get_charbox(start_char)
                    b_end = textpage.get_charbox(end_char)
                    left = min(b_start[0], b_end[0])
                    bottom = min(b_start[1], b_end[1])
                    right = max(b_start[2], b_end[2])
                    top = max(b_start[3], b_end[3])
                except Exception:
                    left, bottom, right, top = 54.0, 72.0, page_w - 54.0, page_h - 72.0

                norm = self._pdf_to_browser_coords(left, bottom, right, top, page_w, page_h)
                return {
                    "page": page_idx + 1,
                    "phrase": phrase,
                    "normalized_bbox": norm.model_dump()
                }

        return None

pdf_extractor = PDFiumExtractor()
