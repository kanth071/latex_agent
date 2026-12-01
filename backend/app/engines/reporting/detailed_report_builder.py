import io
from datetime import datetime
from typing import Dict, Any, List
from xml.sax.saxutils import escape
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.graphics.shapes import Drawing, Rect, String
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable, KeepTogether


class DetailedReportBuilder:
    """
    Generates publication-grade Research Analysis (RA) Detailed Analysis Report PDFs (Option B)
    including the full extracted site/manuscript content across all pages.
    """

    @staticmethod
    def _build_ra_header_drawing() -> Drawing:
        """Draws the Research Analysis (RA) crest emblem + brand mark."""
        d = Drawing(260, 24)
        # Navy rounded crest badge
        d.add(Rect(0, 3, 24, 18, rx=3, ry=3, fillColor=colors.HexColor('#0a3f7a'), strokeColor=colors.HexColor('#0a3f7a')))
        # Cyan accent bar on badge
        d.add(Rect(0, 3, 4.5, 18, rx=1, ry=1, fillColor=colors.HexColor('#26bad9'), strokeWidth=0))
        # RA monogram
        d.add(String(6.8, 8.2, "RA", fontName="Helvetica-Bold", fontSize=9.5, fillColor=colors.white))
        # Brand name
        d.add(String(32, 8.2, "Research Analysis (RA)", fontName="Helvetica-Bold", fontSize=11.5, fillColor=colors.HexColor('#0f172a')))
        return d

    def generate_pdf(self, report_data: Dict[str, Any]) -> bytes:
        buffer = io.BytesIO()
        doc = SimpleDocTemplate(
            buffer,
            pagesize=letter,
            rightMargin=40,
            leftMargin=40,
            topMargin=40,
            bottomMargin=40
        )

        styles = getSampleStyleSheet()
        normal = styles['Normal']

        title_style = ParagraphStyle(
            'DocTitle',
            parent=normal,
            fontName='Helvetica-Bold',
            fontSize=17,
            leading=21,
            textColor=colors.HexColor('#0f172a')
        )

        h2_style = ParagraphStyle(
            'H2',
            parent=normal,
            fontName='Helvetica-Bold',
            fontSize=12.5,
            leading=16,
            textColor=colors.HexColor('#1e293b'),
            spaceBefore=12,
            spaceAfter=6
        )

        body_style = ParagraphStyle(
            'Body',
            parent=normal,
            fontName='Helvetica',
            fontSize=9,
            leading=12.8,
            textColor=colors.HexColor('#1e293b')
        )

        meta_label = ParagraphStyle(
            'MetaLabel',
            parent=normal,
            fontName='Helvetica-Bold',
            fontSize=8.2,
            leading=11,
            textColor=colors.HexColor('#64748b')
        )

        meta_val = ParagraphStyle(
            'MetaVal',
            parent=normal,
            fontName='Helvetica',
            fontSize=9,
            leading=12,
            textColor=colors.HexColor('#0f172a')
        )

        story = []

        # Brand Header Emblem + Title
        header_row = Table(
            [[self._build_ra_header_drawing(), Paragraph("Document Intelligence &amp; Academic Integrity Audit", meta_label)]],
            colWidths=[270, 260]
        )
        header_row.setStyle(TableStyle([
            ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
            ('ALIGN', (1, 0), (1, 0), 'RIGHT'),
            ('LEFTPADDING', (0, 0), (-1, -1), 0),
            ('RIGHTPADDING', (0, 0), (-1, -1), 0),
        ]))
        story.append(header_row)
        story.append(Spacer(1, 4))
        story.append(HRFlowable(width="100%", thickness=1, color=colors.HexColor('#cbd5e1'), spaceBefore=2, spaceAfter=12))

        # Document Title
        doc_title = escape(str(report_data.get("document_title", "Academic Manuscript Submission")))
        story.append(Paragraph(doc_title, title_style))
        story.append(Spacer(1, 10))

        # Metadata Grid
        source_url = escape(str(report_data.get("source_url", "Active Research Window")))
        date_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S UTC")
        total_p = int(report_data.get("total_paragraphs", 0) or 0)
        analyzed_p = int(report_data.get("analyzed_paragraphs", total_p) or 0)
        completeness = escape(str(report_data.get("extraction_completeness", "100% complete")))
        overall_score = report_data.get("overall_ai_indicator_percent", 0.0)

        meta_data = [
            [
                Paragraph("<b>SOURCE:</b>", meta_label), Paragraph(source_url[:65], meta_val),
                Paragraph("<b>DATE:</b>", meta_label), Paragraph(date_str, meta_val)
            ],
            [
                Paragraph("<b>EXTRACTED:</b>", meta_label), Paragraph(f"{total_p} paragraphs", meta_val),
                Paragraph("<b>COMPLETENESS:</b>", meta_label), Paragraph(completeness, meta_val)
            ],
            [
                Paragraph("<b>EVALUATED:</b>", meta_label), Paragraph(f"{analyzed_p} prose paragraphs", meta_val),
                Paragraph("<b>OVERALL AI SCORE:</b>", meta_label), Paragraph(f"<b>{overall_score}%</b> (Pattern Index)", meta_val)
            ]
        ]

        t_meta = Table(meta_data, colWidths=[85, 185, 110, 150])
        t_meta.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor('#f8fafc')),
            ('BOX', (0, 0), (-1, -1), 0.5, colors.HexColor('#e2e8f0')),
            ('INNERGRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#f1f5f9')),
            ('TOPPADDING', (0, 0), (-1, -1), 5),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
        ]))
        story.append(t_meta)
        story.append(Spacer(1, 14))

        # Category Breakdown Table
        story.append(Paragraph("Detection Category Breakdown", h2_style))
        breakdown = report_data.get("category_breakdown", {})
        red_cnt = int(breakdown.get("strong_ai", 0) or 0)
        yel_cnt = int(breakdown.get("mixed_uncertain", 0) or 0)
        grn_cnt = int(breakdown.get("human_like", 0) or 0)
        exm_cnt = int(breakdown.get("exempt", 0) or 0)

        breakdown_rows = [
            ["Indicator Category", "Color Key", "Paragraph Count", "Proportion"],
            ["Strong AI-Like Indicators", "Red / Cyan", str(red_cnt), f"{round((red_cnt / max(1, total_p)) * 100, 1)}%"],
            ["Mixed / Uncertain Indicators", "Yellow", str(yel_cnt), f"{round((yel_cnt / max(1, total_p)) * 100, 1)}%"],
            ["Human Scholar Writing Style", "Green", str(grn_cnt), f"{round((grn_cnt / max(1, total_p)) * 100, 1)}%"],
            ["Structural / Equations / References", "Exempt", str(exm_cnt), f"{round((exm_cnt / max(1, total_p)) * 100, 1)}%"]
        ]

        t_breakdown = Table(breakdown_rows, colWidths=[190, 90, 115, 135])
        t_breakdown.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#0f172a')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, -1), 9),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
            ('TOPPADDING', (0, 0), (-1, -1), 5),
            ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#e2e8f0')),
            ('TEXTCOLOR', (1, 1), (1, 1), colors.HexColor('#dc2626')),
            ('TEXTCOLOR', (1, 2), (1, 2), colors.HexColor('#d97706')),
            ('TEXTCOLOR', (1, 3), (1, 3), colors.HexColor('#059669')),
        ]))
        story.append(t_breakdown)
        story.append(Spacer(1, 14))

        # Section 1: Flagged Excerpts Summary
        story.append(Paragraph("Flagged Paragraph Excerpts &amp; Explanations", h2_style))
        paragraphs_list = report_data.get("paragraphs", [])
        flagged = [p for p in paragraphs_list if p.get("category") in ["strong_ai", "mixed_uncertain", "red", "yellow"]]

        if not flagged:
            story.append(Paragraph("<i>No paragraphs exhibited strong or mixed AI-writing indicators. Document matches authentic scholarly human variance.</i>", body_style))
        else:
            for p in flagged:
                cat = p.get("category", "")
                cat_label = "STRONG AI-LIKE PATTERN" if cat in ("strong_ai", "red") else "UNCERTAIN / MIXED"
                cat_color = "#dc2626" if cat in ("strong_ai", "red") else "#d97706"
                sec = escape(str(p.get("section", "General Section")))
                pid = escape(str(p.get("paragraph_id", "p")))
                expl = escape(str(p.get("explanation", "")))
                raw_txt = str(p.get("original_text", ""))
                txt = escape(raw_txt[:500] + ("..." if len(raw_txt) > 500 else ""))

                p_box = [
                    [Paragraph(f"<font color='{cat_color}'><b>[{cat_label}]</b></font> &nbsp; <b>ID:</b> {pid} &nbsp;|&nbsp; <b>Section:</b> {sec}", meta_label)],
                    [Paragraph(f"<i>&ldquo;{txt}&rdquo;</i>", body_style)],
                    [Paragraph(f"<b>Audit Diagnosis:</b> {expl}", ParagraphStyle('Diag', parent=body_style, fontSize=8.5, textColor=colors.HexColor('#475569')))]
                ]
                t_box = Table(p_box, colWidths=[530])
                t_box.setStyle(TableStyle([
                    ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor('#f8fafc')),
                    ('BOX', (0, 0), (-1, -1), 0.5, colors.HexColor(cat_color)),
                    ('TOPPADDING', (0, 0), (-1, -1), 4),
                    ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
                    ('LEFTPADDING', (0, 0), (-1, -1), 8),
                    ('RIGHTPADDING', (0, 0), (-1, -1), 8),
                ]))
                story.append(KeepTogether([t_box, Spacer(1, 6)]))

        story.append(Spacer(1, 12))

        # Section 2: Complete Extracted Site / Manuscript Content (ALL readable pages/paragraphs)
        story.append(Paragraph("Complete Extracted Site / Manuscript Text", h2_style))
        for idx, p in enumerate(paragraphs_list):
            raw_txt = str(p.get("original_text", "") or p.get("text", "")).strip()
            if not raw_txt:
                continue
            safe_txt = escape(raw_txt)
            cat = p.get("category", "human_like")
            bg = "#e0f7fa" if cat in ("strong_ai", "red") else ("#fef9c3" if cat in ("mixed_uncertain", "yellow") else "#ffffff")
            p_para = Paragraph(f"<b>[{idx + 1}]</b> {safe_txt}", body_style)
            if bg != "#ffffff":
                tbl = Table([[p_para]], colWidths=[530])
                tbl.setStyle(TableStyle([
                    ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor(bg)),
                    ('TOPPADDING', (0, 0), (-1, -1), 3),
                    ('BOTTOMPADDING', (0, 0), (-1, -1), 3),
                    ('LEFTPADDING', (0, 0), (-1, -1), 5),
                    ('RIGHTPADDING', (0, 0), (-1, -1), 5),
                ]))
                story.append(tbl)
            else:
                story.append(p_para)
            story.append(Spacer(1, 5))

        story.append(Spacer(1, 10))

        # Limitations & Disclaimer
        story.append(Paragraph("Evaluation Scope &amp; Methodological Limitations", h2_style))
        disclaimer_text = (
            "<b>Research Analysis (RA) Notice:</b> This audit provides automated stylistic pattern recognition across the full extracted document. "
            "Signals represent statistical indicators rather than conclusive proof of authorship. Properly cited technical descriptions, "
            "equations, and domain terminology should always be reviewed with holistic human academic judgment."
        )
        story.append(Paragraph(disclaimer_text, ParagraphStyle('Disc', parent=body_style, fontSize=8, leading=11, textColor=colors.HexColor('#64748b'))))

        doc.build(story)
        return buffer.getvalue()


detailed_report_builder = DetailedReportBuilder()
