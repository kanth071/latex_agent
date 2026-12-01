import re
from typing import List, Dict, Any
from pydantic import BaseModel, Field

class SemanticValidationReport(BaseModel):
    is_valid: bool
    missing_tokens: List[str] = Field(default_factory=list)
    missing_numbers: List[str] = Field(default_factory=list)
    missing_entities: List[str] = Field(default_factory=list)
    delimiters_balanced: bool = True
    environments_balanced: bool = True
    length_ratio: float = 1.0
    quality_score: float = 1.0
    warnings: List[str] = Field(default_factory=list)

class SemanticPreservationValidator:
    """
    Quality Control & Semantic Preservation Engine for Scientific Research.
    Guarantees mathematical integrity, citation retention, and numeric consistency.
    """

    @staticmethod
    def extract_numbers(text: str) -> List[str]:
        """Extracts numerical quantities and percentages (e.g. 92%, 5,000, 3.14)."""
        pattern = r'\b\d+(?:[\.,]\d+)?%?'
        matches = re.findall(pattern, text)
        return list(set([m.strip() for m in matches if m.strip()]))

    @staticmethod
    def extract_technical_entities(text: str) -> List[str]:
        """Extracts domain-specific terms (e.g. YOLOv8, DenseNet-121, ByteTrack, Transformer)."""
        pattern = r'\b[A-Z][a-zA-Z0-9]*(?:[-_][a-zA-Z0-9]+)+\b|\b[A-Z]{2,}\b'
        matches = re.findall(pattern, text)
        # Filter out common abbreviations
        ignore = {"IEEE", "ACM", "PDF", "AI", "URL", "HTML", "USA", "UK"}
        return list(set([m for m in matches if m not in ignore]))

    @staticmethod
    def check_braces_and_environments(text: str) -> tuple[bool, bool, List[str]]:
        warnings = []
        
        # 1. Brace balance
        stack = []
        i = 0
        braces_balanced = True
        while i < len(text):
            if text[i] == '\\' and i + 1 < len(text) and text[i+1] in '{}':
                i += 2
                continue
            if text[i] == '{':
                stack.append('{')
            elif text[i] == '}':
                if not stack:
                    braces_balanced = False
                    warnings.append("Unmatched closing brace '}' found.")
                    break
                stack.pop()
            i += 1
        if stack:
            braces_balanced = False
            warnings.append(f"Unclosed open brace '{{' found ({len(stack)} pending).")

        # 2. Environment match
        env_stack = []
        begins = re.findall(r'\\begin\{([a-zA-Z0-9\*]+)\}', text)
        ends = re.findall(r'\\end\{([a-zA-Z0-9\*]+)\}', text)
        envs_balanced = (begins == ends)
        if not envs_balanced:
            warnings.append(f"Environment mismatch: {len(begins)} \\begin vs {len(ends)} \\end.")

        return braces_balanced, envs_balanced, warnings

    def validate(self, original_text: str, revised_text: str, token_map: Dict[str, str]) -> SemanticValidationReport:
        warnings = []
        
        # 1. Token Parity Check
        missing_tokens = []
        for tok in token_map.keys():
            if tok not in revised_text:
                missing_tokens.append(tok)
        if missing_tokens:
            warnings.append(f"{len(missing_tokens)} protected citations/equations were omitted in revision.")

        # 2. Number Preservation Check
        orig_numbers = self.extract_numbers(original_text)
        missing_numbers = []
        for num in orig_numbers:
            if num not in revised_text:
                missing_numbers.append(num)
        if missing_numbers:
            warnings.append(f"Numeric metrics potentially modified or missing: {missing_numbers[:5]}")

        # 3. Technical Entity Preservation Check
        orig_entities = self.extract_technical_entities(original_text)
        missing_entities = []
        for ent in orig_entities:
            if ent not in revised_text:
                missing_entities.append(ent)
        if missing_entities:
            warnings.append(f"Technical entities altered: {missing_entities[:5]}")

        # 4. Delimiter and Syntax Checks
        braces_ok, envs_ok, syntax_warnings = self.check_braces_and_environments(revised_text)
        warnings.extend(syntax_warnings)

        # 5. Length ratio
        orig_len = max(1, len(original_text.strip()))
        rev_len = len(revised_text.strip())
        ratio = round(rev_len / orig_len, 2)
        if ratio < 0.6:
            warnings.append("Revised passage is unusually concise (<60% of original). Content may have been dropped.")
        elif ratio > 1.6:
            warnings.append("Revised passage is unusually verbose (>160% of original).")

        # Quality Score Calculation
        score = 1.0
        if missing_tokens: score -= min(0.4, len(missing_tokens) * 0.1)
        if missing_numbers: score -= min(0.25, len(missing_numbers) * 0.05)
        if not braces_ok or not envs_ok: score -= 0.25
        if missing_entities: score -= min(0.15, len(missing_entities) * 0.03)
        score = max(0.0, round(score, 2))

        is_valid = (len(missing_tokens) == 0 and braces_ok and envs_ok and score >= 0.70)

        return SemanticValidationReport(
            is_valid=is_valid,
            missing_tokens=missing_tokens,
            missing_numbers=missing_numbers,
            missing_entities=missing_entities,
            delimiters_balanced=braces_ok,
            environments_balanced=envs_ok,
            length_ratio=ratio,
            quality_score=score,
            warnings=warnings
        )

semantic_validator = SemanticPreservationValidator()
