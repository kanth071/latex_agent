import pytest
from backend.app.api.v1.endpoints.latex import (
    protect_latex_tokens,
    restore_latex_tokens,
    check_delimiter_balance
)

def test_token_protection_equations():
    code = r"""
    The energy equation is $E = mc^2$, where $c$ represents light speed.
    Also, display form:
    \begin{equation}
    \nabla \times \mathbf{B} = \mu_0 \mathbf{J}
    \end{equation}
    """
    protected, token_map = protect_latex_tokens(code)
    
    # Assert equations were replaced with tokens
    assert "$E = mc^2$" not in protected
    assert r"\nabla \times \mathbf{B}" not in protected
    assert "__RW_TOK_000__" in protected
    assert len(token_map) >= 3

    # Restore tokens
    restored, missing = restore_latex_tokens(protected, token_map)
    assert len(missing) == 0
    assert "$E = mc^2$" in restored
    assert r"\nabla \times \mathbf{B} = \mu_0 \mathbf{J}" in restored

def test_token_protection_citations():
    code = r"As demonstrated by \cite{vaswani2017} and verified in \ref{sec:methods}."
    protected, token_map = protect_latex_tokens(code)
    
    assert r"\cite{vaswani2017}" not in protected
    assert r"\ref{sec:methods}" not in protected
    assert len(token_map) == 2

    restored, missing = restore_latex_tokens(protected, token_map)
    assert len(missing) == 0
    assert r"\cite{vaswani2017}" in restored
    assert r"\ref{sec:methods}" in restored

def test_delimiter_balancing():
    assert check_delimiter_balance(r"\textbf{valid text}") is True
    assert check_delimiter_balance(r"\section{Introduction \cite{a, b}}") is True
    assert check_delimiter_balance(r"\textbf{unclosed") is False
    assert check_delimiter_balance(r"extra closing}") is False
    assert check_delimiter_balance(r"escaped \{ valid \} text") is True
