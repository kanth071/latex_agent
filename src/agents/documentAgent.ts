/**
 * Document Understanding Agent
 *
 * Responsible for understanding the selected text's context:
 * - What section of the paper it belongs to
 * - What the surrounding context is
 * - What technical terms are present
 * - What the user is trying to convey
 */

import * as vscode from 'vscode';
import { parseSections, getContextAround, LatexSection } from '../latex/parser';
import { detectSectionType } from '../utils/textUtils';

export interface DocumentContext {
    /** The selected text to process */
    selectedText: string;
    /** Text before the selection (for context) */
    contextBefore: string;
    /** Text after the selection (for context) */
    contextAfter: string;
    /** Detected section type (introduction, methodology, etc.) */
    sectionType: string;
    /** The full document text */
    fullDocument: string;
    /** Selection range in the editor */
    selectionRange: vscode.Range;
    /** The document URI */
    documentUri: vscode.Uri;
}

/**
 * Extracts full context about the user's selection for the editing pipeline.
 */
export function getDocumentContext(editor: vscode.TextEditor): DocumentContext | null {
    const selection = editor.selection;
    if (selection.isEmpty) {
        return null;
    }

    const document = editor.document;
    const fullText = document.getText();
    const selectedText = document.getText(selection);

    // Get character offsets
    const startOffset = document.offsetAt(selection.start);
    const endOffset = document.offsetAt(selection.end);

    // Get surrounding context
    const { before, after } = getContextAround(fullText, startOffset, endOffset, 500);

    // Detect section type
    const sectionType = detectSectionType(selectedText, before);

    return {
        selectedText,
        contextBefore: before,
        contextAfter: after,
        sectionType,
        fullDocument: fullText,
        selectionRange: selection,
        documentUri: document.uri,
    };
}

/**
 * Gets all sections of the current document for full-document processing.
 */
export function getDocumentSections(editor: vscode.TextEditor): LatexSection[] {
    const fullText = editor.document.getText();
    return parseSections(fullText);
}
