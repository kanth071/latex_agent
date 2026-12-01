/**
 * ResearchWrite AI - Browser LaTeX Intelligence & Protection Engine
 * 
 * Safely parses and protects LaTeX equations, citations, labels, and macros
 * during AI rewriting, ensuring mathematical and structural integrity.
 */

(function (global) {
    'use strict';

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
        'caption'
    ]);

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
        'thebibliography'
    ]);

    const PLACEHOLDER_PREFIX = '⟦RW';
    const PLACEHOLDER_SUFFIX = '⟧';

    function tokenize(source) {
        const tokens = [];
        let pos = 0;
        let textStart = 0;

        function pushText(end) {
            if (end > textStart) {
                tokens.push({
                    type: 'text',
                    content: source.substring(textStart, end),
                    start: textStart,
                    end: end,
                    isProtected: false
                });
            }
        }

        while (pos < source.length) {
            const ch = source[pos];

            // 1. Comments: % ...
            if (ch === '%' && (pos === 0 || source[pos - 1] !== '\\')) {
                pushText(pos);
                const lineEnd = source.indexOf('\n', pos);
                const end = lineEnd === -1 ? source.length : lineEnd + 1;
                tokens.push({
                    type: 'comment',
                    content: source.substring(pos, end),
                    start: pos,
                    end: end,
                    isProtected: true
                });
                pos = end;
                textStart = pos;
                continue;
            }

            // 2. Display math: $$ ... $$
            if (ch === '$' && pos + 1 < source.length && source[pos + 1] === '$') {
                pushText(pos);
                const closeIdx = source.indexOf('$$', pos + 2);
                const end = closeIdx === -1 ? source.length : closeIdx + 2;
                tokens.push({
                    type: 'display_math',
                    content: source.substring(pos, end),
                    start: pos,
                    end: end,
                    isProtected: true
                });
                pos = end;
                textStart = pos;
                continue;
            }

            // 3. Inline math: $ ... $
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
                    type: 'inline_math',
                    content: source.substring(pos, end),
                    start: pos,
                    end: end,
                    isProtected: true
                });
                pos = end;
                textStart = pos;
                continue;
            }

            // 4. \( ... \) inline math
            if (ch === '\\' && pos + 1 < source.length && source[pos + 1] === '(') {
                pushText(pos);
                const closeIdx = source.indexOf('\\)', pos + 2);
                const end = closeIdx === -1 ? source.length : closeIdx + 2;
                tokens.push({
                    type: 'inline_math',
                    content: source.substring(pos, end),
                    start: pos,
                    end: end,
                    isProtected: true
                });
                pos = end;
                textStart = pos;
                continue;
            }

            // 5. \[ ... \] display math
            if (ch === '\\' && pos + 1 < source.length && source[pos + 1] === '[') {
                pushText(pos);
                const closeIdx = source.indexOf('\\]', pos + 2);
                const end = closeIdx === -1 ? source.length : closeIdx + 2;
                tokens.push({
                    type: 'display_math',
                    content: source.substring(pos, end),
                    start: pos,
                    end: end,
                    isProtected: true
                });
                pos = end;
                textStart = pos;
                continue;
            }

            // 6. Environments: \begin{env} ... \end{env}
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
                        type: 'environment',
                        content: source.substring(pos, envEnd),
                        start: pos,
                        end: envEnd,
                        isProtected: isProtectedEnv,
                        name: envName
                    });
                    pos = envEnd;
                    textStart = pos;
                    continue;
                }
            }

            // 7. Commands: \cite{...}, \ref{...}, \label{...}
            if (ch === '\\' && pos + 1 < source.length && /[a-zA-Z]/.test(source[pos + 1])) {
                const cmdStart = pos;
                pos++;
                while (pos < source.length && /[a-zA-Z*]/.test(source[pos])) {
                    pos++;
                }
                const cmdName = source.substring(cmdStart + 1, pos);

                let cmdEnd = pos;
                while (cmdEnd < source.length && (source[cmdEnd] === '[' || source[cmdEnd] === '{')) {
                    const open = source[cmdEnd];
                    const close = open === '[' ? ']' : '}';
                    let depth = 1;
                    cmdEnd++;
                    while (cmdEnd < source.length && depth > 0) {
                        if (source[cmdEnd] === open) depth++;
                        if (source[cmdEnd] === close) depth--;
                        cmdEnd++;
                    }
                }

                const isProtectedCmd = PROTECTED_COMMANDS.has(cmdName) ||
                    cmdName.startsWith('cite') ||
                    cmdName.startsWith('ref') ||
                    cmdName.startsWith('label');

                pushText(cmdStart);
                tokens.push({
                    type: 'command',
                    content: source.substring(cmdStart, cmdEnd),
                    start: cmdStart,
                    end: cmdEnd,
                    isProtected: isProtectedCmd,
                    name: cmdName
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

    function protectLatex(source) {
        const tokens = tokenize(source);
        const placeholderMap = new Map();
        let counter = 0;
        let processedText = '';

        for (const token of tokens) {
            if (token.isProtected) {
                const placeholder = `${PLACEHOLDER_PREFIX}${counter}${PLACEHOLDER_SUFFIX}`;
                placeholderMap.set(placeholder, token.content);
                processedText += placeholder;
                counter++;
            } else {
                processedText += token.content;
            }
        }

        return {
            processedText,
            placeholderMap,
            tokens,
            protectedCount: counter
        };
    }

    function restoreLatex(editedText, placeholderMap) {
        let restored = editedText;
        const missingPlaceholders = [];

        for (const [placeholder, original] of placeholderMap) {
            if (restored.includes(placeholder)) {
                restored = restored.split(placeholder).join(original);
            } else {
                missingPlaceholders.push(placeholder);
            }
        }

        return { restored, missingPlaceholders };
    }

    function validateLatexStructure(latex) {
        const errors = [];
        const warnings = [];

        // Check brace balance
        let depth = 0;
        for (let i = 0; i < latex.length; i++) {
            if (latex[i] === '\\' && i + 1 < latex.length) {
                i++;
                continue;
            }
            if (latex[i] === '{') depth++;
            if (latex[i] === '}') depth--;
        }
        if (depth !== 0) {
            errors.push(`Unbalanced braces: ${depth > 0 ? depth + ' unclosed {' : Math.abs(depth) + ' extra }'}`);
        }

        // Check unclosed environments
        const beginMatches = [...latex.matchAll(/\\begin\{([^}]+)\}/g)].map(m => m[1]);
        const endMatches = [...latex.matchAll(/\\end\{([^}]+)\}/g)].map(m => m[1]);
        if (beginMatches.length !== endMatches.length) {
            warnings.push(`Environment count mismatch: ${beginMatches.length} \\begin vs ${endMatches.length} \\end`);
        }

        return {
            valid: errors.length === 0,
            errors,
            warnings
        };
    }

    function detectSectionType(text) {
        const lower = text.toLowerCase();
        if (/abstract/.test(lower)) return 'abstract';
        if (/introduction/.test(lower)) return 'introduction';
        if (/related\s*work|literature|background|prior\s*work/.test(lower)) return 'literature_review';
        if (/method|approach|proposed|architecture|algorithm|formulation/.test(lower)) return 'methodology';
        if (/experiment|result|evaluation|benchmark|performance/.test(lower)) return 'results';
        if (/discussion|analysis|interpretation|limitation/.test(lower)) return 'discussion';
        if (/conclusion|future\s*work|summary/.test(lower)) return 'conclusion';
        return 'general';
    }

    global.LatexEngine = {
        tokenize,
        protectLatex,
        restoreLatex,
        validateLatexStructure,
        detectSectionType
    };

})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : this));
