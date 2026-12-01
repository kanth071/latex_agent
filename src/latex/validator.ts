/**
 * LaTeX Validator
 *
 * Performs structural validation on LaTeX output to ensure
 * the rewriting process has not broken the document.
 */

import { log, logWarning } from '../utils/logger';

export interface ValidationResult {
    valid: boolean;
    errors: string[];
    warnings: string[];
}

/**
 * Validates basic LaTeX structural integrity.
 */
export function validateLatexStructure(latex: string): ValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Check matched braces
    const braceBalance = checkBraceBalance(latex);
    if (braceBalance !== 0) {
        errors.push(`Unbalanced braces: ${braceBalance > 0 ? braceBalance + ' unclosed {' : Math.abs(braceBalance) + ' extra }'}`);
    }

    // Check matched environments
    const envErrors = checkEnvironmentBalance(latex);
    errors.push(...envErrors);

    // Check matched dollar signs
    const dollarBalance = checkDollarBalance(latex);
    if (!dollarBalance.valid) {
        errors.push(dollarBalance.error!);
    }

    // Warn about potential issues
    if (latex.includes('\\\\\\')) {
        warnings.push('Triple backslash detected — possible formatting error.');
    }

    const result: ValidationResult = {
        valid: errors.length === 0,
        errors,
        warnings,
    };

    if (!result.valid) {
        log(`LaTeX validation failed: ${errors.join('; ')}`);
    }

    return result;
}

function checkBraceBalance(text: string): number {
    let depth = 0;
    let i = 0;
    while (i < text.length) {
        // Skip escaped braces
        if (text[i] === '\\' && i + 1 < text.length) {
            i += 2;
            continue;
        }
        if (text[i] === '{') { depth++; }
        if (text[i] === '}') { depth--; }
        i++;
    }
    return depth;
}

function checkEnvironmentBalance(text: string): string[] {
    const errors: string[] = [];
    const stack: string[] = [];

    const beginRegex = /\\begin\{([^}]+)\}/g;
    const endRegex = /\\end\{([^}]+)\}/g;

    // Collect all begins and ends with positions
    const events: { type: 'begin' | 'end'; name: string; pos: number }[] = [];

    let match;
    while ((match = beginRegex.exec(text)) !== null) {
        events.push({ type: 'begin', name: match[1], pos: match.index });
    }
    while ((match = endRegex.exec(text)) !== null) {
        events.push({ type: 'end', name: match[1], pos: match.index });
    }

    events.sort((a, b) => a.pos - b.pos);

    for (const event of events) {
        if (event.type === 'begin') {
            stack.push(event.name);
        } else {
            if (stack.length === 0) {
                errors.push(`Unexpected \\end{${event.name}} without matching \\begin`);
            } else if (stack[stack.length - 1] !== event.name) {
                errors.push(`Mismatched environment: expected \\end{${stack[stack.length - 1]}}, found \\end{${event.name}}`);
                stack.pop();
            } else {
                stack.pop();
            }
        }
    }

    for (const remaining of stack) {
        errors.push(`Unclosed environment: \\begin{${remaining}} without \\end{${remaining}}`);
    }

    return errors;
}

function checkDollarBalance(text: string): { valid: boolean; error?: string } {
    let inInline = false;
    let i = 0;
    while (i < text.length) {
        if (text[i] === '\\') {
            i += 2; // skip escaped character
            continue;
        }
        if (text[i] === '$') {
            if (i + 1 < text.length && text[i + 1] === '$') {
                // Display math $$, skip both
                i += 2;
                const closeIdx = text.indexOf('$$', i);
                if (closeIdx === -1) {
                    return { valid: false, error: 'Unclosed display math ($$)' };
                }
                i = closeIdx + 2;
                continue;
            }
            inInline = !inInline;
        }
        i++;
    }
    if (inInline) {
        return { valid: false, error: 'Unclosed inline math ($)' };
    }
    return { valid: true };
}
