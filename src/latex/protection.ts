/**
 * LaTeX Protection Engine
 *
 * Extracts protected LaTeX elements (math, citations, references, environments),
 * replaces them with unique placeholders, and can restore them after AI editing.
 *
 * This ensures the AI only processes editable prose and never damages
 * LaTeX structure, equations, or references.
 */

import { tokenize, LatexToken, TokenType, getProtectedTokens } from './tokenizer';
import { log } from '../utils/logger';

export interface ProtectionResult {
    /** The text with protected elements replaced by placeholders */
    processedText: string;
    /** Map from placeholder string to original protected content */
    placeholderMap: Map<string, string>;
    /** The original tokens for validation */
    tokens: LatexToken[];
    /** Count of protected elements */
    protectedCount: number;
}

const PLACEHOLDER_PREFIX = '⟦RW';
const PLACEHOLDER_SUFFIX = '⟧';

/**
 * Protects LaTeX elements by replacing them with unique placeholders.
 */
export function protectLatex(source: string): ProtectionResult {
    const tokens = tokenize(source);
    const placeholderMap = new Map<string, string>();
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

    log(`LaTeX protection: ${counter} elements protected, ${processedText.length} chars of editable text`);

    return {
        processedText,
        placeholderMap,
        tokens,
        protectedCount: counter,
    };
}

/**
 * Restores protected LaTeX elements from placeholders back to original content.
 * Returns null if any placeholder is missing (integrity violation).
 */
export function restoreLatex(
    editedText: string,
    placeholderMap: Map<string, string>
): { restored: string; missingPlaceholders: string[] } {
    let restored = editedText;
    const missingPlaceholders: string[] = [];

    for (const [placeholder, original] of placeholderMap) {
        if (restored.includes(placeholder)) {
            // Replace all occurrences (should be exactly one)
            restored = restored.split(placeholder).join(original);
        } else {
            missingPlaceholders.push(placeholder);
            log(`WARNING: Missing placeholder ${placeholder} for: ${original.substring(0, 50)}`);
        }
    }

    // If any placeholder-like patterns remain, something went wrong
    const strayPattern = new RegExp(`${escapeRegex(PLACEHOLDER_PREFIX)}\\d+${escapeRegex(PLACEHOLDER_SUFFIX)}`, 'g');
    const strayMatches = restored.match(strayPattern);
    if (strayMatches) {
        log(`WARNING: Found ${strayMatches.length} stray placeholders after restoration`);
    }

    return { restored, missingPlaceholders };
}

/**
 * Validates that all protected elements from the original are present
 * in the restored output.
 */
export function validateProtectedIntegrity(
    originalTokens: LatexToken[],
    restoredText: string
): { valid: boolean; missing: string[]; details: string[] } {
    const protectedTokens = getProtectedTokens(originalTokens);
    const missing: string[] = [];
    const details: string[] = [];

    for (const token of protectedTokens) {
        if (!restoredText.includes(token.content)) {
            missing.push(token.content);
            details.push(`Missing ${token.type} (${token.name || 'unnamed'}): ${token.content.substring(0, 60)}`);
        }
    }

    return {
        valid: missing.length === 0,
        missing,
        details,
    };
}

function escapeRegex(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
