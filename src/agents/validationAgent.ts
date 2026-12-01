/**
 * Final Validation Agent
 *
 * Performs the final quality check on the edited output before
 * presenting it to the user. Combines preservation checking,
 * structural validation, and sanity checks.
 */

import { ProtectionResult } from '../latex/protection';
import { restoreAndValidate, RestorationResult } from '../latex/restoration';
import { verifyPreservation, PreservationReport } from './preservationAgent';
import { log, logError, logWarning } from '../utils/logger';

export interface ValidationReport {
    /** The final validated text, or null if validation failed critically */
    text: string | null;
    /** Whether the output is safe to present to the user */
    safe: boolean;
    /** Whether the user should be warned about potential issues */
    hasWarnings: boolean;
    /** Human-readable summary of the validation */
    summary: string;
    /** Detailed list of warnings */
    warnings: string[];
    /** Preservation report */
    preservation: PreservationReport;
    /** Restoration result */
    restoration: RestorationResult;
}

/**
 * Runs the full validation pipeline on AI-edited text.
 *
 * @param originalText The original LaTeX text (before any processing)
 * @param editedText The AI-edited text (still contains placeholders)
 * @param protection The protection result from the protect step
 * @returns Full validation report
 */
export function validateOutput(
    originalText: string,
    editedText: string,
    protection: ProtectionResult
): ValidationReport {
    const warnings: string[] = [];

    // Step 1: Restore protected elements
    const restoration = restoreAndValidate(originalText, editedText, protection);
    warnings.push(...restoration.warnings);

    // Step 2: Verify preservation
    const preservation = verifyPreservation(protection.tokens, restoration.text);
    if (!preservation.passed) {
        for (const issue of preservation.issues) {
            warnings.push(`[${issue.severity.toUpperCase()}] ${issue.description}`);
        }
    }

    // Step 3: Sanity checks
    const restoredText = restoration.text;

    // Check if the output is substantially different from input
    if (restoredText === originalText) {
        warnings.push('The AI returned text identical to the original. No changes were made.');
    }

    // Check if the output is empty or too short
    if (restoredText.trim().length < 10) {
        return {
            text: null,
            safe: false,
            hasWarnings: true,
            summary: 'The AI returned an empty or extremely short result. Original text preserved.',
            warnings: ['Output was empty or too short'],
            preservation,
            restoration,
        };
    }

    // Check for dramatic length change (possible hallucination or truncation)
    const lengthRatio = restoredText.length / originalText.length;
    if (lengthRatio < 0.3) {
        warnings.push(`Output is much shorter than input (${Math.round(lengthRatio * 100)}% of original length). Some content may have been lost.`);
    }
    if (lengthRatio > 3.0) {
        warnings.push(`Output is much longer than input (${Math.round(lengthRatio * 100)}% of original length). The AI may have added unsolicited content.`);
    }

    // Determine overall safety
    const hasCriticalIssues = preservation.stats.missing > 0 && !restoration.structureValid;
    const safe = !hasCriticalIssues;

    // Build summary
    let summary: string;
    if (preservation.passed && restoration.structureValid && warnings.length === 0) {
        summary = `✅ Revision validated successfully. All ${preservation.stats.totalProtected} protected elements preserved.`;
    } else if (preservation.passed && warnings.length > 0) {
        summary = `⚠️ Revision completed with ${warnings.length} warning(s). All protected elements preserved.`;
    } else {
        summary = `⚠️ Revision completed but ${preservation.stats.missing} protected element(s) may be missing. Please review carefully.`;
    }

    log(`Validation complete: safe=${safe}, warnings=${warnings.length}, protected=${preservation.stats.verified}/${preservation.stats.totalProtected}`);

    return {
        text: restoredText,
        safe,
        hasWarnings: warnings.length > 0,
        summary,
        warnings,
        preservation,
        restoration,
    };
}
