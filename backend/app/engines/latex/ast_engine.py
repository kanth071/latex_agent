import re
from typing import List, Dict, Optional, Any
from pydantic import BaseModel, Field

class ParsedLaTeXSection(BaseModel):
    id: str
    heading: str
    level: str = "section"  # section, subsection, subsubsection
    raw_content: str
    editable_paragraphs: List[str] = Field(default_factory=list)

class LaTeXDocumentAST(BaseModel):
    preamble: str = ""
    title: Optional[str] = None
    authors: Optional[str] = None
    abstract: Optional[str] = None
    sections: List[ParsedLaTeXSection] = Field(default_factory=list)
    bibliography: Optional[str] = None
    postamble: str = r"\end{document}"

class LaTeXASTEngine:
    """
    LaTeX-Aware Abstract Syntax Tree Parser.
    Divides documents into structure, shielding sensitive regions and extracting editable prose.
    """

    @staticmethod
    def extract_macro_argument(text: str, macro_name: str) -> Optional[str]:
        pattern = rf'\\{macro_name}\s*\{{((?:[^{{}}]|\\{{|\\}}|{{[^{{}}]*}})*)\}}'
        match = re.search(pattern, text)
        if match:
            return match.group(1).strip()
        return None

    def parse(self, latex_code: str) -> LaTeXDocumentAST:
        ast = LaTeXDocumentAST()
        
        # 1. Preamble & Document Body Division
        doc_begin = latex_code.find(r"\begin{document}")
        if doc_begin != -1:
            ast.preamble = latex_code[:doc_begin + len(r"\begin{document}")].strip()
            body = latex_code[doc_begin + len(r"\begin{document}"):]
        else:
            ast.preamble = ""
            body = latex_code

        doc_end = body.rfind(r"\end{document}")
        if doc_end != -1:
            ast.postamble = body[doc_end:].strip()
            body = body[:doc_end]

        # 2. Extract Title & Authors
        ast.title = self.extract_macro_argument(latex_code, "title")
        ast.authors = self.extract_macro_argument(latex_code, "author")

        # 3. Extract Abstract
        abs_match = re.search(r'\\begin\{abstract\}([\s\S]*?)\\end\{abstract\}', body)
        if abs_match:
            ast.abstract = abs_match.group(1).strip()
            body = body.replace(abs_match.group(0), "")

        # 4. Extract Bibliography
        bib_match = re.search(r'(\\begin\{thebibliography\}[\s\S]*?\\end\{thebibliography\}|\\bibliography\{[^}]*\})', body)
        if bib_match:
            ast.bibliography = bib_match.group(0).strip()
            body = body.replace(bib_match.group(0), "")

        # 5. Extract Section Hierarchy
        section_pattern = r'(\\((?:sub)*section)\*?\{([^}]*)\})'
        splits = list(re.finditer(section_pattern, body))

        if not splits:
            # Entire body is a single section
            ast.sections.append(ParsedLaTeXSection(
                id="sec_0",
                heading="Main Content",
                level="section",
                raw_content=body.strip(),
                editable_paragraphs=[p.strip() for p in re.split(r'\n\s*\n', body) if p.strip()]
            ))
            return ast

        # Capture leading body content before first section
        if splits[0].start() > 0:
            lead = body[:splits[0].start()].strip()
            # Clean pure formatting/macros like \maketitle
            lead_clean = re.sub(r'\\maketitle', '', lead).strip()
            if lead_clean and len(lead_clean) > 10:
                ast.sections.append(ParsedLaTeXSection(
                    id="sec_lead",
                    heading="Overview",
                    level="section",
                    raw_content=lead_clean,
                    editable_paragraphs=[p.strip() for p in re.split(r'\n\s*\n', lead_clean) if p.strip()]
                ))

        for idx, match in enumerate(splits):
            sec_macro = match.group(2) # e.g. section, subsection
            sec_title = match.group(3) # e.g. "Related Work"
            
            content_start = match.end()
            content_end = splits[idx + 1].start() if idx + 1 < len(splits) else len(body)
            raw_sec_body = body[content_start:content_end].strip()

            paras = [p.strip() for p in re.split(r'\n\s*\n', raw_sec_body) if p.strip()]

            ast.sections.append(ParsedLaTeXSection(
                id=f"sec_{idx + 1}",
                heading=sec_title,
                level=sec_macro,
                raw_content=raw_sec_body,
                editable_paragraphs=paras
            ))

        return ast

    def reconstruct(self, ast: LaTeXDocumentAST, revised_paragraphs_map: Optional[Dict[str, str]] = None) -> str:
        """
        Reconstructs the full LaTeX document, replacing only revised paragraphs while leaving preamble,
        environments, and bibliography structure untouched.
        """
        parts = []
        if ast.preamble:
            parts.append(ast.preamble)
            parts.append("\n\n")

        if ast.abstract:
            parts.append(r"\begin{abstract}")
            parts.append("\n")
            parts.append(ast.abstract)
            parts.append("\n")
            parts.append(r"\end{abstract}")
            parts.append("\n\n")

        for sec in ast.sections:
            if sec.id != "sec_lead":
                parts.append(f"\\{sec.level}{{{sec.heading}}}\n\n")

            if revised_paragraphs_map and sec.id in revised_paragraphs_map:
                parts.append(revised_paragraphs_map[sec.id])
            else:
                parts.append(sec.raw_content)
            
            parts.append("\n\n")

        if ast.bibliography:
            parts.append(ast.bibliography)
            parts.append("\n\n")

        parts.append(ast.postamble)
        return "".join(parts).strip()

latex_ast_engine = LaTeXASTEngine()
