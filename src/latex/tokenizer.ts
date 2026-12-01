/**
 * LaTeX tokenizer that identifies protected elements in LaTeX source.
 * Uses structured tokenization (not just regex) to reliably identify
 * commands, environments, math, citations, and references.
 */

export enum TokenType {
    Text = 'text',
    InlineMath = 'inline_math',
    DisplayMath = 'display_math',
    Environment = 'environment',
    Command = 'command',
    Comment = 'comment',
}

export interface LatexToken {
    type: TokenType;
    content: string;
    /** Start position in original string */
    start: number;
    /** End position (exclusive) in original string */
    end: number;
    /** Whether this token should be protected from editing */
    isProtected: boolean;
    /** Name of command or environment if applicable */
    name?: string;
}

/** Commands whose arguments must be fully protected */
const PROTECTED_COMMANDS = new Set([
    'cite', 'citep', 'citet', 'citeauthor', 'citeyear', 'citealt',
    'ref', 'eqref', 'pageref', 'autoref', 'cref', 'Cref',
    'label', 'tag',
    'url', 'href',
    'input', 'include', 'usepackage', 'documentclass',
    'bibliography', 'bibliographystyle',
    'newcommand', 'renewcommand', 'def',
    'texttt', 'textbf', 'textit', 'emph',
    'footnote', 'footnotemark', 'footnotetext',
    'caption',
]);

/** Environments whose body is entirely protected */
const PROTECTED_ENVIRONMENTS = new Set([
    'equation', 'equation*', 'align', 'align*',
    'gather', 'gather*', 'multline', 'multline*',
    'eqnarray', 'eqnarray*',
    'math', 'displaymath',
    'figure', 'figure*',
    'table', 'table*', 'tabular', 'tabular*',
    'lstlisting', 'verbatim', 'minted',
    'tikzpicture', 'pgfpicture',
    'algorithm', 'algorithmic',
    'thebibliography',
]);

/**
 * Tokenizes LaTeX source into a sequence of tokens,
 * classifying each as protected or editable text.
 */
export function tokenize(source: string): LatexToken[] {
    const tokens: LatexToken[] = [];
    let pos = 0;
    let textStart = 0;

    function pushText(end: number): void {
        if (end > textStart) {
            tokens.push({
                type: TokenType.Text,
                content: source.substring(textStart, end),
                start: textStart,
                end: end,
                isProtected: false,
            });
        }
    }

    while (pos < source.length) {
        const ch = source[pos];

        // --- LaTeX comment ---
        if (ch === '%' && (pos === 0 || source[pos - 1] !== '\\')) {
            pushText(pos);
            const lineEnd = source.indexOf('\n', pos);
            const end = lineEnd === -1 ? source.length : lineEnd + 1;
            tokens.push({
                type: TokenType.Comment,
                content: source.substring(pos, end),
                start: pos,
                end,
                isProtected: true,
            });
            pos = end;
            textStart = pos;
            continue;
        }

        // --- Display math $$ ... $$ ---
        if (ch === '$' && pos + 1 < source.length && source[pos + 1] === '$') {
            pushText(pos);
            const closeIdx = source.indexOf('$$', pos + 2);
            const end = closeIdx === -1 ? source.length : closeIdx + 2;
            tokens.push({
                type: TokenType.DisplayMath,
                content: source.substring(pos, end),
                start: pos,
                end,
                isProtected: true,
            });
            pos = end;
            textStart = pos;
            continue;
        }

        // --- Inline math $ ... $ ---
        if (ch === '$' && (pos === 0 || source[pos - 1] !== '\\')) {
            pushText(pos);
            let end = pos + 1;
            while (end < source.length) {
                if (source[end] === '$' && source[end - 1] !== '\\') {
                    end++;
                    break;
                }
                end++;
            }
            tokens.push({
                type: TokenType.InlineMath,
                content: source.substring(pos, end),
                start: pos,
                end,
                isProtected: true,
            });
            pos = end;
            textStart = pos;
            continue;
        }

        // --- \( ... \) inline math ---
        if (ch === '\\' && pos + 1 < source.length && source[pos + 1] === '(') {
            pushText(pos);
            const closeIdx = source.indexOf('\\)', pos + 2);
            const end = closeIdx === -1 ? source.length : closeIdx + 2;
            tokens.push({
                type: TokenType.InlineMath,
                content: source.substring(pos, end),
                start: pos,
                end,
                isProtected: true,
            });
            pos = end;
            textStart = pos;
            continue;
        }

        // --- \[ ... \] display math ---
        if (ch === '\\' && pos + 1 < source.length && source[pos + 1] === '[') {
            pushText(pos);
            const closeIdx = source.indexOf('\\]', pos + 2);
            const end = closeIdx === -1 ? source.length : closeIdx + 2;
            tokens.push({
                type: TokenType.DisplayMath,
                content: source.substring(pos, end),
                start: pos,
                end,
                isProtected: true,
            });
            pos = end;
            textStart = pos;
            continue;
        }

        // --- \begin{env} ... \end{env} ---
        if (source.startsWith('\\begin{', pos)) {
            const envNameStart = pos + 7;
            const envNameEnd = source.indexOf('}', envNameStart);
            if (envNameEnd !== -1) {
                const envName = source.substring(envNameStart, envNameEnd);
                const endTag = `\\end{${envName}}`;
                const endIdx = source.indexOf(endTag, envNameEnd + 1);
                const envEnd = endIdx === -1 ? source.length : endIdx + endTag.length;
                const isProtectedEnv = PROTECTED_ENVIRONMENTS.has(envName);

                pushText(pos);

                tokens.push({
                    type: TokenType.Environment,
                    content: source.substring(pos, envEnd),
                    start: pos,
                    end: envEnd,
                    isProtected: isProtectedEnv,
                    name: envName,
                });
                pos = envEnd;
                textStart = pos;
                continue;
            }
        }

        // --- LaTeX command \commandname[opt]{arg} ---
        if (ch === '\\' && pos + 1 < source.length && /[a-zA-Z]/.test(source[pos + 1])) {
            const cmdStart = pos;
            pos++; // skip backslash
            while (pos < source.length && /[a-zA-Z*]/.test(source[pos])) {
                pos++;
            }
            const cmdName = source.substring(cmdStart + 1, pos);

            // Collect optional [args] and {args}
            let cmdEnd = pos;
            while (cmdEnd < source.length && (source[cmdEnd] === '[' || source[cmdEnd] === '{')) {
                const open = source[cmdEnd];
                const close = open === '[' ? ']' : '}';
                let depth = 1;
                cmdEnd++;
                while (cmdEnd < source.length && depth > 0) {
                    if (source[cmdEnd] === open) { depth++; }
                    if (source[cmdEnd] === close) { depth--; }
                    cmdEnd++;
                }
            }

            const isProtectedCmd = PROTECTED_COMMANDS.has(cmdName) ||
                cmdName.startsWith('cite') ||
                cmdName.startsWith('ref') ||
                cmdName.startsWith('label');

            pushText(cmdStart);

            tokens.push({
                type: TokenType.Command,
                content: source.substring(cmdStart, cmdEnd),
                start: cmdStart,
                end: cmdEnd,
                isProtected: isProtectedCmd,
                name: cmdName,
            });
            pos = cmdEnd;
            textStart = pos;
            continue;
        }

        pos++;
    }

    pushText(pos);
    return tokens;
}

/**
 * Extracts only the editable text portions from tokens.
 */
export function getEditableText(tokens: LatexToken[]): string {
    return tokens
        .filter(t => !t.isProtected)
        .map(t => t.content)
        .join('');
}

/**
 * Returns all protected tokens.
 */
export function getProtectedTokens(tokens: LatexToken[]): LatexToken[] {
    return tokens.filter(t => t.isProtected);
}
