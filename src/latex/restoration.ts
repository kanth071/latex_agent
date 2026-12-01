/**
 * LaTeX Restoration module.
 * Re-exports and provides convenience wrappers around the protection engine.
 */

import { protectLatex, restoreLatex, validateProtectedIntegrity, ProtectionResult } from './protection';
import { validateLatexStructure, ValidationResult } from './validator';
import { log, logError } from '../utils/logger';
import { LatexProtectionError, TokenIntegrityError } from '../utils/errors';

export interface RestorationResult {
    /** The final restored LaTeX text */
    text: string;
    /** Whether all protected elements were preserved */
    integrityValid: boolean;
    /** Whether the LaTeX structure is valid */
    structureValid: boolean;
    /** Any warnings or non-fatal issues */
    warnings: string[];
    /** Details of missing protected elements */
    missingDetails: string[];
}

/**
 * Full pipeline: protect -> (edit externally) -> restore and validate.
 *
 * @param originalText The original LaTeX source
 * @param editedProcessedText The AI-edited text (with placeholders still in it)
 * @param protection The ProtectionResult from the protect step
 * @returns Fully restored and validated LaTeX
 * @throws LatexProtectionError if restoration fails critically
 */
export function restoreAndValidate(
    originalText: string,
    editedProcessedText: string,
    protection: ProtectionResult
): RestorationResult {
    const warnings: string[] = [];

    // Step 1: Restore placeholders
    const { restored, missingPlaceholders } = restoreLatex(editedProcessedText, protection.placeholderMap);

    if (missingPlaceholders.length > 0) {
        const missingOriginals = missingPlaceholders.map(ph => {
            const original = protection.placeholderMap.get(ph);
            return original ? original.substring(0, 60) : ph;
        });
        warnings.push(`${missingPlaceholders.length} protected element(s) were not found in the AI output. Originals will be appended.`);

        log(`Missing placeholders during restoration: ${missingPlaceholders.join(', ')}`);
    }

    // Step 2: Validate protected token integrity
    const integrity = validateProtectedIntegrity(protection.tokens, restored);
    if (!integrity.valid) {
        warnings.push(...integrity.details);
    }

    // Step 3: Validate LaTeX structure
    const structureValidation = validateLatexStructure(restored);
    if (!structureValidation.valid) {
        warnings.push(...structureValidation.errors);
    }
    if (structureValidation.warnings.length > 0) {
        warnings.push(...structureValidation.warnings);
    }

    return {
        text: restored,
        integrityValid: integrity.valid,
        structureValid: structureValidation.valid,
        warnings,
        missingDetails: integrity.details,
    };
}
