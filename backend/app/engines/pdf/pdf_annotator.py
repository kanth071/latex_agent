import io
import os
import re
import random
import textwrap
from datetime import datetime
from typing import List, Dict, Any, Optional
import pymupdf


# Unicode -> Latin-1/WinAnsi safe replacements for PyMuPDF base fonts (helv / hebo)
_UNICODE_REPLACEMENTS = {
    "\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"',
    "\u2013": "-", "\u2014": "--", "\u2212": "-", "\u2026": "...",
    "\u00a0": " ", "\u200b": "", "\ufeff": "",
    "\u2264": "<=", "\u2265": ">=", "\u2260": "!=", "\u2248": "~=",
    "\u00d7": "x", "\u2192": "->", "\u2190": "<-", "\u21d2": "=>",
    "\u2211": "Sum", "\u220f": "Prod", "\u221e": "inf", "\u00b1": "+/-",
    "\u03b1": "alpha", "\u03b2": "beta", "\u03b3": "gamma", "\u03b4": "delta",
    "\u03b5": "epsilon", "\u03b8": "theta", "\u03bb": "lambda", "\u03bc": "mu",
    "\u03c0": "pi", "\u03c3": "sigma", "\u03c4": "tau", "\u03c6": "phi",
    "\u03c9": "omega", "\u0394": "Delta", "\u03a3": "Sigma", "\u03a9": "Omega",
    "\u2022": "*", "\u25aa": "*", "\u25cf": "*",
}


def _safe_pdf_text(text: str) -> str:
    """Normalizes Unicode punctuation & math symbols for crisp PDF Type1 rendering."""
    if not text:
        return ""
    for k, v in _UNICODE_REPLACEMENTS.items():
        text = text.replace(k, v)
    return text.encode("latin-1", errors="replace").decode("latin-1")


class PDFAnnotator:
    """
    Applies publication-grade, non-destructive Research Analysis (RA) transparent highlights
    to research PDFs, prepending official Cover & AI Writing Overview pages, and synthesizing
    multi-page academic PDFs from full extracted webpage / LaTeX manuscripts.
    """

    # Cyan / light-blue for strong AI indicators, Yellow for uncertain, Green for human
    RA_CYAN_COLOR = (0.3203125, 0.77734375, 0.85546875)
    RA_YELLOW_COLOR = (1.0, 0.85, 0.15)
    RA_GREEN_COLOR = (0.18, 0.82, 0.35)

    COLOR_MAP = {
        "strong_ai": (0.3203125, 0.77734375, 0.85546875),
        "mixed_uncertain": (1.0, 0.85, 0.15),
        "human_like": (0.18, 0.82, 0.35),
        "cyan": (0.3203125, 0.77734375, 0.85546875),
        "red": (0.3203125, 0.77734375, 0.85546875),
        "yellow": (1.0, 0.85, 0.15),
        "green": (0.18, 0.82, 0.35),
    }

    def __init__(self):
        base_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        self.assets_dir = os.path.join(base_dir, "assets")
        self.ai_icon_path = os.path.join(self.assets_dir, "ai_icon.png")
        self.user_icon_path = os.path.join(self.assets_dir, "user_icon.png")

    def _draw_ra_emblem(self, page: pymupdf.Page, x: float, y: float):
        """
        Draws the vector Research Analysis (RA) shield/monogram symbol + brand text.
        """
        # Shield / Crest badge box (18 x 16 pt)
        badge_rect = pymupdf.Rect(x, y, x + 20, y + 15)
        page.draw_rect(
            badge_rect,
            color=(0.04, 0.25, 0.48),
            fill=(0.04, 0.25, 0.48),
            width=0.6,
            radius=0.22
        )
        # Inner bright cyan accent bar on left edge of badge
        accent_bar = pymupdf.Rect(x, y, x + 3.5, y + 15)
        page.draw_rect(
            accent_bar,
            color=(0.15, 0.73, 0.85),
            fill=(0.15, 0.73, 0.85),
            width=0
        )
        # Monogram "RA" inside badge
        page.insert_text(
            pymupdf.Point(x + 5.2, y + 10.8),
            "RA",
            fontsize=7.8,
            fontname="hebo",
            color=(1.0, 1.0, 1.0)
        )
        # Brand name: Research Analysis (RA)
        page.insert_text(
            pymupdf.Point(x + 25, y + 10.8),
            "Research Analysis (RA)",
            fontsize=9.2,
            fontname="hebo",
            color=(0.06, 0.15, 0.28)
        )

    def _insert_header_footer(
        self,
        page: pymupdf.Page,
        page_num: int,
        total_pages: int,
        stage: str,
        submission_id: str
    ):
        """
        Stamps uniform Research Analysis (RA) header & footer on a page.
        """
        p_w = page.rect.width
        p_h = page.rect.height

        # Header emblem + metadata
        self._draw_ra_emblem(page, 36, 22)

        header_text = _safe_pdf_text(f"Page {page_num} of {total_pages} - {stage}")
        sub_text = _safe_pdf_text(f"Report ID: {submission_id}")

        page.insert_text(pymupdf.Point(175, 32.8), header_text, fontsize=8, fontname="helv", color=(0.22, 0.27, 0.36))
        page.insert_text(pymupdf.Point(p_w - 175, 32.8), sub_text, fontsize=7.5, fontname="helv", color=(0.35, 0.40, 0.50))
        page.draw_line(pymupdf.Point(36, 44), pymupdf.Point(p_w - 36, 44), color=(0.86, 0.88, 0.92), width=0.5)

        # Footer emblem + metadata
        page.draw_line(pymupdf.Point(36, p_h - 42), pymupdf.Point(p_w - 36, p_h - 42), color=(0.86, 0.88, 0.92), width=0.5)
        self._draw_ra_emblem(page, 36, p_h - 36)
        page.insert_text(pymupdf.Point(175, p_h - 25.2), header_text, fontsize=8, fontname="helv", color=(0.22, 0.27, 0.36))
        page.insert_text(pymupdf.Point(p_w - 175, p_h - 25.2), sub_text, fontsize=7.5, fontname="helv", color=(0.35, 0.40, 0.50))

    def _create_ra_cover_and_overview(
        self,
        title: str,
        total_pages: int,
        word_count: int,
        char_count: int,
        ai_percentage: float,
        submission_id: str,
        flagged_count: int = 0,
        author_name: str = "Research Author",
        institution: str = "Academic Research Center"
    ) -> pymupdf.Document:
        """
        Creates the 2-page Research Analysis (RA) front matter (Cover Page + AI Writing Overview).
        """
        front_doc = pymupdf.open()
        date_str = datetime.now().strftime("%b %d, %Y, %I:%M %p")
        clean_title = _safe_pdf_text(title or "Academic Manuscript")
        filename_display = f"{clean_title.replace(' ', '_')}.pdf" if not clean_title.lower().endswith(".pdf") else clean_title

        # --- PAGE 1: COVER PAGE ---
        p1 = front_doc.new_page(width=595.28, height=841.89)
        w = p1.rect.width

        # Top large emblem on cover
        crest_rect = pymupdf.Rect(36, 150, 86, 194)
        p1.draw_rect(crest_rect, color=(0.04, 0.25, 0.48), fill=(0.04, 0.25, 0.48), width=0.8, radius=0.18)
        p1.draw_rect(pymupdf.Rect(36, 150, 44, 194), color=(0.15, 0.73, 0.85), fill=(0.15, 0.73, 0.85), width=0)
        p1.insert_text(pymupdf.Point(49, 178), "RA", fontsize=20, fontname="hebo", color=(1.0, 1.0, 1.0))
        p1.insert_text(pymupdf.Point(98, 171), "Research Analysis (RA)", fontsize=20, fontname="hebo", color=(0.06, 0.15, 0.28))
        p1.insert_text(pymupdf.Point(98, 189), "Document Intelligence & Academic Integrity Report", fontsize=10, fontname="helv", color=(0.35, 0.42, 0.52))

        p1.insert_text(pymupdf.Point(36, 290), _safe_pdf_text(institution), fontsize=12, fontname="helv", color=(0.35, 0.42, 0.52))
        p1.insert_text(pymupdf.Point(36, 320), filename_display[:65], fontsize=16, fontname="hebo", color=(0.08, 0.12, 0.20))

        if os.path.exists(self.user_icon_path):
            try:
                p1.insert_image(pymupdf.Rect(36, 344, 48, 356), filename=self.user_icon_path)
                p1.insert_text(pymupdf.Point(54, 354), _safe_pdf_text(author_name), fontsize=10, fontname="helv", color=(0.20, 0.25, 0.35))
            except Exception:
                p1.insert_text(pymupdf.Point(36, 354), _safe_pdf_text(author_name), fontsize=10, fontname="helv", color=(0.20, 0.25, 0.35))
        else:
            p1.insert_text(pymupdf.Point(36, 354), _safe_pdf_text(author_name), fontsize=10, fontname="helv", color=(0.20, 0.25, 0.35))

        p1.draw_line(pymupdf.Point(36, 382), pymupdf.Point(w - 36, 382), color=(0.80, 0.82, 0.86), width=0.8)
        p1.insert_text(pymupdf.Point(36, 412), "Document Details", fontsize=13, fontname="hebo", color=(0.10, 0.14, 0.22))

        labels = [
            ("Report ID", submission_id),
            ("Analysis Date", date_str),
            ("Download Date", date_str),
            ("Document Name", filename_display[:52]),
            ("Estimated Size", f"{round(max(0.2, word_count * 0.0006), 2)} MB")
        ]
        curr_y = 444
        for lbl, val in labels:
            p1.insert_text(pymupdf.Point(36, curr_y), lbl, fontsize=8, fontname="helv", color=(0.45, 0.50, 0.60))
            p1.insert_text(pymupdf.Point(36, curr_y + 13), _safe_pdf_text(val), fontsize=9, fontname="helv", color=(0.10, 0.14, 0.22))
            curr_y += 36

        stat_box = pymupdf.Rect(w - 205, 434, w - 36, 520)
        p1.draw_rect(stat_box, color=(0.94, 0.96, 0.98), fill=(0.96, 0.97, 0.99), width=0.6)

        orig_pages = max(1, total_pages - 2)
        p1.insert_text(pymupdf.Point(w - 190, 456), f"{orig_pages} Content Pages", fontsize=9.5, fontname="hebo", color=(0.08, 0.14, 0.24))
        p1.insert_text(pymupdf.Point(w - 190, 480), f"{word_count:,} Words", fontsize=9.5, fontname="helv", color=(0.12, 0.15, 0.22))
        p1.insert_text(pymupdf.Point(w - 190, 504), f"{char_count:,} Characters", fontsize=9.5, fontname="helv", color=(0.12, 0.15, 0.22))

        # --- PAGE 2: AI WRITING OVERVIEW ---
        p2 = front_doc.new_page(width=595.28, height=841.89)
        p2.draw_line(pymupdf.Point(36, 62), pymupdf.Point(w - 36, 62), color=(0.80, 0.80, 0.80), width=0.8)

        ai_display = int(round(ai_percentage))
        p2.insert_text(pymupdf.Point(36, 98), f"{ai_display}% detected as AI", fontsize=22, fontname="hebo", color=(0.08, 0.12, 0.20))

        desc_text = "The percentage reflects the combined proportion of passages exhibiting\nhigh-probability AI generation indicators across the entire document."
        p2.insert_text(pymupdf.Point(36, 118), desc_text, fontsize=8, fontname="helv", color=(0.35, 0.40, 0.50))

        caution_rect = pymupdf.Rect(w - 295, 76, w - 36, 136)
        p2.draw_rect(caution_rect, color=(0.816, 0.910, 0.976), fill=(0.816, 0.910, 0.976), width=0)
        p2.insert_text(pymupdf.Point(w - 283, 92), "Caution: Review required.", fontsize=8.5, fontname="hebo", color=(0.08, 0.18, 0.34))
        caution_msg = (
            "It is essential to understand the statistical limitations of AI detection\n"
            "before making decisions about an author's work. Research Analysis (RA)\n"
            "provides indicators alongside human scholarly review."
        )
        p2.insert_text(pymupdf.Point(w - 283, 106), caution_msg, fontsize=7.2, fontname="helv", color=(0.18, 0.28, 0.42))

        p2.draw_line(pymupdf.Point(36, 152), pymupdf.Point(w - 36, 152), color=(0.80, 0.80, 0.80), width=0.8)

        badge_count = flagged_count if flagged_count > 0 else (max(1, int(round(orig_pages * 2))) if ai_display > 5 else 0)
        p2.draw_rect(pymupdf.Rect(36, 168, 46, 178), color=self.RA_CYAN_COLOR, fill=self.RA_CYAN_COLOR, width=0)
        p2.insert_text(pymupdf.Point(54, 177), f"{badge_count} Flagged Passages ({ai_display}% AI Score)", fontsize=9.5, fontname="hebo", color=(0.10, 0.42, 0.72))
        p2.insert_text(pymupdf.Point(54, 192), "Color legend: Cyan/Light-Blue = Strong AI indicators  |  Yellow = Mixed/Uncertain  |  Clean = Human-like.", fontsize=7.8, fontname="helv", color=(0.35, 0.40, 0.50))

        p2.draw_line(pymupdf.Point(36, 206), pymupdf.Point(w - 36, 206), color=(0.80, 0.80, 0.80), width=0.8)

        p2.insert_text(pymupdf.Point(36, 228), "Methodology & Integrity Disclaimer", fontsize=8.5, fontname="hebo", color=(0.12, 0.15, 0.22))
        disc_text = (
            "Research Analysis (RA) evaluates complete extracted documents section by section using neural AI probability "
            "classifiers and statistical cadence metrics (burstiness, perplexity, and formulaic phrasing). Automated detection results "
            "reflect statistical patterns rather than definitive proof of authorship. Technical definitions, equations, and structured "
            "academic conventions should always be evaluated alongside human expert judgment."
        )
        y_disc = 242
        for ln in textwrap.wrap(disc_text, width=108):
            p2.insert_text(pymupdf.Point(36, y_disc), ln, fontsize=7.5, fontname="helv", color=(0.35, 0.40, 0.50))
            y_disc += 11

        p2.draw_line(pymupdf.Point(36, y_disc + 8), pymupdf.Point(w - 36, y_disc + 8), color=(0.80, 0.80, 0.80), width=0.8)

        return front_doc

    def _synthesize_academic_document(
        self,
        title: str,
        paragraphs: List[Dict[str, Any]]
    ) -> pymupdf.Document:
        """
        Builds a complete, multi-page readable PDF preserving ALL sections & paragraphs
        extracted from any website, article, or LaTeX manuscript.
        """
        doc = pymupdf.open()
        page_w, page_h = 595.28, 841.89  # A4
        margin_x = 46.0
        usable_w = page_w - (margin_x * 2)
        top_y = 64.0
        bottom_y = page_h - 58.0

        page = doc.new_page(width=page_w, height=page_h)
        curr_y = top_y

        # Render full document Title on first content page
        safe_title = _safe_pdf_text(title or "Extracted Research Document")
        for t_line in textwrap.wrap(safe_title, width=62):
            page.insert_text(pymupdf.Point(margin_x, curr_y + 8), t_line, fontsize=14, fontname="hebo", color=(0.08, 0.12, 0.20))
            curr_y += 18
        curr_y += 4
        page.draw_line(pymupdf.Point(margin_x, curr_y), pymupdf.Point(page_w - margin_x, curr_y), color=(0.75, 0.78, 0.85), width=0.6)
        curr_y += 16

        for p in paragraphs:
            raw_text = p.get("text") or p.get("original_text", "")
            clean = _safe_pdf_text(re.sub(r"\s+", " ", raw_text).strip())
            if not clean:
                continue

            is_head = bool(p.get("is_heading")) or (len(clean) < 75 and clean.startswith("\\section"))
            f_size = 10.5 if is_head else 9.2
            f_name = "hebo" if is_head else "helv"
            line_h = 14.0 if is_head else 12.2
            wrap_cols = 82 if is_head else 96

            lines = textwrap.wrap(clean, width=wrap_cols, break_long_words=True, break_on_hyphens=False)
            if not lines:
                continue

            if is_head:
                curr_y += 4

            p_rects = []
            # Draw line by line, flowing seamlessly onto new pages when reaching bottom_y
            for ln in lines:
                if curr_y + line_h > bottom_y:
                    page = doc.new_page(width=page_w, height=page_h)
                    curr_y = top_y

                page.insert_text(pymupdf.Point(margin_x, curr_y + f_size), ln, fontsize=f_size, fontname=f_name, color=(0.10, 0.13, 0.20))
                p_rects.append((len(doc) - 1, pymupdf.Rect(margin_x - 2, curr_y + 1, page_w - margin_x + 2, curr_y + line_h)))
                curr_y += line_h

            # Track exact synthesized page/rect tuples for multi-page highlighting
            p["synthesized_locations"] = p_rects
            curr_y += 7.0

        # Ensure at least 1 page exists even on empty input
        if len(doc) == 0:
            doc.new_page(width=page_w, height=page_h)

        return doc

    def annotate(
        self,
        pdf_bytes: Optional[bytes],
        annotations: List[Dict[str, Any]],
        title: str = "Research Paper",
        ai_percentage: float = 14.0,
        word_count: int = 4500,
        char_count: int = 28000
    ) -> bytes:
        """
        Builds the complete Research Analysis (RA) annotated PDF:
        - Inserts Page 1 (Cover Page) and Page 2 (AI Writing Overview)
        - Preserves ALL original PDF pages OR synthesizes ALL pages of extracted site content
        - Highlights detected AI passages across ALL pages cleanly in RA cyan / yellow
        - Stamps Research Analysis (RA) emblem headers and footers across every page
        """
        is_synthesized = False
        if not pdf_bytes or len(pdf_bytes) < 100:
            doc = self._synthesize_academic_document(title, annotations)
            is_synthesized = True
        else:
            doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")

        orig_page_count = len(doc)
        total_final_pages = orig_page_count + 2
        submission_id = f"RA-{random.randint(1000, 9999)}-{random.randint(100000, 999999)}"

        flagged_count = sum(1 for a in annotations if a.get("category") in ("strong_ai", "mixed_uncertain", "red", "yellow"))

        # 1. Apply line-by-line transparent highlights across ALL pages
        for ann in annotations:
            cat = str(ann.get("category", "strong_ai")).lower()
            if cat not in ("strong_ai", "mixed_uncertain", "red", "yellow"):
                continue

            fill_color = self.COLOR_MAP.get(cat, self.RA_CYAN_COLOR)
            text = ann.get("text") or ann.get("original_text", "")

            if is_synthesized:
                # Use multi-page synthesized rects so cross-page paragraphs highlight accurately
                for page_idx, r in ann.get("synthesized_locations", []):
                    if 0 <= page_idx < len(doc):
                        doc[page_idx].draw_rect(r, fill=fill_color, fill_opacity=0.38, stroke_opacity=0.0)
                continue

            # For original PDFs: prioritize specified page, else search across ALL pages
            preferred_page = int(ann.get("page", 0) or 0) - 1
            pages_to_search = []
            if 0 <= preferred_page < len(doc):
                pages_to_search.append(preferred_page)
            # Also search remaining pages if exact page was unknown or match wraps across pages
            for idx in range(len(doc)):
                if idx not in pages_to_search:
                    pages_to_search.append(idx)

            highlighted_lines = False
            if text and len(text.strip()) > 10:
                sentences = [s.strip() for s in re.split(r'(?<=[.!?])\s+', text) if len(s.strip()) > 10]
                if not sentences:
                    sentences = [text.strip()]

                for p_idx in pages_to_search:
                    page = doc[p_idx]
                    page_hits = False
                    for sent in sentences:
                        clean_sent = re.sub(r'\s+', ' ', sent).replace('"', '').replace("'", "").strip()
                        words = clean_sent.split()
                        # Try phrase chunks (full 10-word start, middle chunk) for robust multi-line matching
                        candidates = []
                        if len(words) >= 5:
                            candidates.append(" ".join(words[:9]))
                            if len(words) > 12:
                                candidates.append(" ".join(words[5:13]))
                        elif len(clean_sent) > 10:
                            candidates.append(clean_sent[:80])

                        for query in candidates:
                            try:
                                line_rects = page.search_for(query)
                                if line_rects:
                                    page_hits = True
                                    highlighted_lines = True
                                    for r in line_rects:
                                        page.draw_rect(r, fill=fill_color, fill_opacity=0.38, stroke_opacity=0.0)
                                        try:
                                            annot = page.add_highlight_annot(r)
                                            annot.set_colors(stroke=fill_color)
                                            annot.set_opacity(0.38)
                                            annot.update()
                                        except Exception:
                                            pass
                            except Exception:
                                pass
                    # Once we find hits for this paragraph on a page, stop searching unrelated pages
                    if page_hits and preferred_page >= 0:
                        break

            # Fallback to bounding box if provided and text search had no hits
            if not highlighted_lines and 0 <= preferred_page < len(doc):
                x0 = float(ann.get("x0", 0) or 0)
                y0 = float(ann.get("y0", 0) or 0)
                x1 = float(ann.get("x1", 0) or 0)
                y1 = float(ann.get("y1", 0) or 0)
                if x1 > x0 and y1 > y0:
                    rect = pymupdf.Rect(x0, y0, x1, y1)
                    page = doc[preferred_page]
                    page.draw_rect(rect, fill=fill_color, fill_opacity=0.38, stroke_opacity=0.0)
                    try:
                        annot = page.add_highlight_annot(rect)
                        annot.set_colors(stroke=fill_color)
                        annot.set_opacity(0.38)
                        annot.update()
                    except Exception:
                        pass

        # 2. Build Front Matter Document (Page 1 Cover, Page 2 AI Writing Overview)
        front_doc = self._create_ra_cover_and_overview(
            title=title,
            total_pages=total_final_pages,
            word_count=word_count,
            char_count=char_count,
            ai_percentage=ai_percentage,
            submission_id=submission_id,
            flagged_count=flagged_count
        )

        # 3. Prepend front matter
        doc.insert_pdf(front_doc, start_at=0)
        front_doc.close()

        # 4. Stamp Research Analysis (RA) Header & Footer across ALL pages
        total_p = len(doc)
        for idx in range(total_p):
            page = doc[idx]
            p_num = idx + 1
            if p_num == 1:
                stage = "Cover Page"
            elif p_num == 2:
                stage = "AI Writing Overview"
            else:
                stage = "Document Analysis"
            self._insert_header_footer(page, p_num, total_p, stage, submission_id)

        return doc.tobytes(garbage=3, deflate=True)


pdf_annotator = PDFAnnotator()
