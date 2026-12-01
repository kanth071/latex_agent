import pytest
from backend.app.engines.latex.semantic_validator import semantic_validator

def test_semantic_validator_numbers_and_tokens():
    original = "The DenseNet-121 model attained 92.4% accuracy across 5,000 samples __RW_TOK_001__."
    revised = "Our refined DenseNet-121 architecture achieved 92.4% accuracy across 5,000 samples __RW_TOK_001__."
    
    report = semantic_validator.validate(original, revised, {"__RW_TOK_001__": r"\cite{dense}"})
    assert report.is_valid is True
    assert len(report.missing_numbers) == 0
    assert len(report.missing_tokens) == 0
    assert report.quality_score >= 0.9

def test_semantic_validator_detects_altered_metric():
    original = "The DenseNet-121 model attained 92% accuracy across 5,000 samples __RW_TOK_001__."
    # Altered number from 92% to 99%
    revised = "The model attained 99% accuracy across 5,000 samples __RW_TOK_001__."
    
    report = semantic_validator.validate(original, revised, {"__RW_TOK_001__": r"\cite{dense}"})
    assert "92%" in report.missing_numbers
    assert any("Numeric metrics" in w for w in report.warnings)

def test_semantic_validator_detects_missing_token():
    original = "Model verified in __RW_TOK_001__."
    revised = "Model verified without citations."
    
    report = semantic_validator.validate(original, revised, {"__RW_TOK_001__": r"\cite{ref}"})
    assert report.is_valid is False
    assert "__RW_TOK_001__" in report.missing_tokens
