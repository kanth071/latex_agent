import pytest
from backend.app.engines.latex.ast_engine import latex_ast_engine

SAMPLE_LATEX = r"""\documentclass[conference]{IEEEtran}
\usepackage{cite}
\usepackage{amsmath}

\title{OralGrade: Severity Classification Using Histopathology}
\author{A. Author, B. Coauthor}

\begin{document}
\maketitle

\begin{abstract}
Oral cancer detection remains a clinical challenge. In this work we evaluate deep learning pipelines.
\end{abstract}

\section{Introduction}
Oral squamous cell carcinoma is prevalent globally \cite{vaswani2017}.
The incidence rates have increased by $15\%$.

\section{Methodology}
We deploy a DenseNet-121 backbone optimized via Cross-Entropy loss.
The model achieves $92\%$ sensitivity.

\begin{thebibliography}{10}
\bibitem{vaswani2017} A. Vaswani et al., "Attention Is All You Need", 2017.
\end{thebibliography}

\end{document}
"""

def test_latex_ast_parsing():
    ast = latex_ast_engine.parse(SAMPLE_LATEX)

    assert r"\documentclass[conference]{IEEEtran}" in ast.preamble
    assert r"\begin{document}" in ast.preamble
    assert "OralGrade" in ast.title
    assert "Oral cancer detection" in ast.abstract
    assert len(ast.sections) >= 2
    assert ast.sections[0].heading == "Introduction"
    assert ast.sections[1].heading == "Methodology"
    assert "bibitem" in ast.bibliography
    assert r"\end{document}" in ast.postamble

def test_latex_ast_reconstruction():
    ast = latex_ast_engine.parse(SAMPLE_LATEX)
    reconstructed = latex_ast_engine.reconstruct(ast)

    # Verify all critical sections exist in reconstructed output
    assert r"\documentclass[conference]{IEEEtran}" in reconstructed
    assert r"\begin{abstract}" in reconstructed
    assert r"\section{Introduction}" in reconstructed
    assert r"\section{Methodology}" in reconstructed
    assert r"\end{document}" in reconstructed
