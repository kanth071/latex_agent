import re
from fastapi import APIRouter, HTTPException
from backend.app.schemas.document import LaTeXRewriteRequest, LaTeXRewriteResponse
from backend.app.services.groq_service import groq_service, clean_api_key

router = APIRouter()

def protect_latex_tokens(latex_code: str):
    """
    Replaces sensitive LaTeX equations and citations with cryptographic-style placeholders.
    """
    token_map = {}
    counter = 0

    def make_token(val):
        nonlocal counter
        t = f"__RW_TOK_{counter:03d}__"
        token_map[t] = val
        counter += 1
        return t

    # 1. Protect display math environments
    pattern_envs = r'\\begin\{(equation\*?|align\*?|gather\*?|multline\*?|matrix|bmatrix|pmatrix|table\*?|figure\*?)\}[\s\S]*?\\end\{\1\}'
    protected = re.sub(pattern_envs, lambda m: make_token(m.group(0)), latex_code)

    # 2. Protect display math $$...$$ and \[...\]
    protected = re.sub(r'\$\$[\s\S]*?\$\$', lambda m: make_token(m.group(0)), protected)
    protected = re.sub(r'\\\[[\s\S]*?\\\]', lambda m: make_token(m.group(0)), protected)

    # 3. Protect inline math $...$ and \(...\)
    protected = re.sub(r'\$(?:\\\$|[^\$])+\$', lambda m: make_token(m.group(0)), protected)
    protected = re.sub(r'\\\([\s\S]*?\\\)', lambda m: make_token(m.group(0)), protected)

    # 4. Protect citations, refs, labels
    pattern_cites = r'\\(cite[a-z]*|ref|eqref|label|pageref)\*?\{[^}]*\}'
    protected = re.sub(pattern_cites, lambda m: make_token(m.group(0)), protected)

    return protected, token_map

def restore_latex_tokens(text: str, token_map: dict):
    restored = text
    missing = []
    for token, original in token_map.items():
        if token in restored:
            restored = restored.replace(token, original)
        else:
            missing.append(token)
    return restored, missing

def check_delimiter_balance(text: str) -> bool:
    stack = []
    i = 0
    while i < len(text):
        if text[i] == '\\' and i + 1 < len(text) and text[i+1] in '{}':
            i += 2
            continue
        if text[i] == '{':
            stack.append('{')
        elif text[i] == '}':
            if not stack:
                return False
            stack.pop()
        i += 1
    return len(stack) == 0

@router.post("/rewrite", response_model=LaTeXRewriteResponse)
async def rewrite_latex_section(request: LaTeXRewriteRequest):
    code = request.latex_code.strip()
    if not code:
        raise HTTPException(status_code=400, detail="LaTeX code is empty.")

    api_key = clean_api_key(request.api_key)
    if not api_key:
        raise HTTPException(status_code=401, detail="Groq API key is missing.")

    protected_text, token_map = protect_latex_tokens(code)

    system_prompt = (
        "You are an elite LaTeX academic editor for IEEE and Nature manuscripts. "
        "Your task is to refine the academic prose for clarity, authentic human flow, and formal scholarly cadence. "
        "CRITICAL RULES:\n"
        "1. Strictly PRESERVE all placeholder tokens like __RW_TOK_000__, __RW_TOK_001__ exactly where they appear.\n"
        "2. Do NOT delete, rename, or translate any placeholder tokens.\n"
        "3. Do NOT wrap output in markdown codeblocks (```). Return raw LaTeX prose only.\n"
        "4. Preserve mathematical truth and technical terminology precisely."
    )

    user_prompt = f"Target style: {request.style}.\nRefine this academic passage:\n\n{protected_text}"

    try:
        res = await groq_service.call_groq_with_fallback(
            api_key=api_key,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt}
            ],
            temperature=0.15,
            response_json=False
        )

        raw_output = res["content"].strip()
        # Clean markdown code blocks if present
        if raw_output.startswith("```") and raw_output.endswith("```"):
            raw_output = re.sub(r"^```(?:latex|tex)?\n?", "", raw_output)
            raw_output = re.sub(r"\n?```$", "", raw_output).strip()

        restored_text, missing = restore_latex_tokens(raw_output, token_map)
        balanced = check_delimiter_balance(restored_text)

        return LaTeXRewriteResponse(
            original_text=code,
            revised_text=restored_text,
            protected_tokens_count=len(token_map),
            missing_tokens=missing,
            delimiters_balanced=balanced,
            section_detected=request.target_section or "general",
            model_used=res["model_used"]
        )

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"LaTeX rewrite failed: {str(e)}")
