/**
 * Technical Preservation Agent
 *
 * Verifies that the AI editing process has not altered
 * technical content, terminology, or scientific meaning.
 * This is a deterministic (code-based) agent — no LLM needed.
 */

import { LatexToken, getProtectedTokens } from '../latex/tokenizer';
import { log, logWarning } from '../utils/logger';

export interface PreservationReport {
    /** Whether all checks passed */
    passed: boolean;
    /** List of issues found */
    issues: PreservationIssue[];
    /** Summary statistics */
    stats: {
        totalProtected: number;
        verified: number;
        missing: number;
        damaged: number;
    };
}

export interface PreservationIssue {
    severity: 'error' | 'warning';
    type: 'missing_token' | 'damaged_token' | 'order_changed' | 'extra_token';
    description: string;
    originalContent?: string;
}

/**
 * Verifies that all protected tokens from the original document
 * are present and intact in the restored output.
 */
export function verifyPreservation(
    originalTokens: LatexToken[],
    restoredText: string
): PreservationReport {
    const protectedTokens = getProtectedTokens(originalTokens);
    const issues: PreservationIssue[] = [];
    let verified = 0;
    let missing = 0;
    let damaged = 0;

    for (const token of protectedTokens) {
        const content = token.content;
        if (restoredText.includes(content)) {
            verified++;
        } else {
            // Check if a partial match exists (damaged token)
            const trimmed = content.trim();
            if (trimmed.length > 5 && restoredText.includes(trimmed)) {
                damaged++;
                issues.push({
                    severity: 'warning',
                    type: 'damaged_token',
                    description: `Token may have whitespace changes: ${content.substring(0, 60)}`,
                    originalContent: content,
                });
            } else {
                missing++;
                issues.push({
                    severity: 'error',
                    type: 'missing_token',
                    description: `Missing protected element (${token.type}${token.name ? ': ' + token.name : ''}): ${content.substring(0, 60)}`,
                    originalContent: content,
                });
            }
        }
    }

    const report: PreservationReport = {
        passed: missing === 0,
        issues,
        stats: {
            totalProtected: protectedTokens.length,
            verified,
            missing,
            damaged,
        },
    };

    if (!report.passed) {
        logWarning(`Preservation check FAILED: ${missing} missing, ${damaged} damaged out of ${protectedTokens.length} protected elements`);
    } else {
        log(`Preservation check PASSED: ${verified}/${protectedTokens.length} elements verified`);
    }

    return report;
}

/**
 * Checks if the order of protected tokens has been preserved.
 */
export function verifyTokenOrder(
    originalTokens: LatexToken[],
    restoredText: string
): boolean {
    const protectedTokens = getProtectedTokens(originalTokens);
    let lastIndex = -1;

    for (const token of protectedTokens) {
        const firstIdx = restoredText.indexOf(token.content);
        if (firstIdx === -1) {
            continue; // Missing tokens are reported by verifyPreservation
        }

        // If the token only appears before the previous token, order is broken
        const nextIdx = restoredText.indexOf(token.content, lastIndex + 1);
        if (nextIdx === -1 || firstIdx < lastIndex && nextIdx === -1) {
            log(`Token order changed: "${token.content.substring(0, 40)}" was reordered`);
            return false;
        }

        if (firstIdx < lastIndex && nextIdx === -1) {
            return false;
        }

        lastIndex = nextIdx;
    }

    return true;
}
