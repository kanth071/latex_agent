/**
 * Compare / Diff command and revision management.
 * Shows original vs revised text and provides accept/reject controls.
 */

import * as vscode from 'vscode';
import { showInfo, showError, log } from '../utils/logger';
import * as path from 'path';
import * as os from 'os';
import * as fs from 'fs';

// Stores the latest pending revision for accept/reject
interface PendingRevision {
    editor: vscode.TextEditor;
    range: vscode.Range;
    originalText: string;
    revisedText: string;
    summary: string;
    warnings: string[];
    originalUri: vscode.Uri;
    revisedUri: vscode.Uri;
}

let pendingRevision: PendingRevision | null = null;

/**
 * Shows a side-by-side diff of original vs revised text.
 * The user can then accept or reject the changes.
 */
export async function showRevisionDiff(
    context: vscode.ExtensionContext,
    editor: vscode.TextEditor,
    originalText: string,
    revisedText: string,
    selectionRange: vscode.Range,
    summary: string,
    warnings: string[]
): Promise<void> {
    // Write temp files for the diff
    const tmpDir = path.join(os.tmpdir(), 'researchwrite-ai');
    if (!fs.existsSync(tmpDir)) {
        fs.mkdirSync(tmpDir, { recursive: true });
    }

    const origPath = path.join(tmpDir, 'original.tex');
    const revPath = path.join(tmpDir, 'revised.tex');

    fs.writeFileSync(origPath, originalText, 'utf-8');
    fs.writeFileSync(revPath, revisedText, 'utf-8');

    const originalUri = vscode.Uri.file(origPath);
    const revisedUri = vscode.Uri.file(revPath);

    // Store the pending revision
    pendingRevision = {
        editor,
        range: selectionRange,
        originalText,
        revisedText,
        summary,
        warnings,
        originalUri,
        revisedUri,
    };

    // Open the diff editor
    await vscode.commands.executeCommand('vscode.diff',
        originalUri,
        revisedUri,
        'ResearchWrite AI: Original ↔ Revised'
    );

    // Show summary and action buttons
    const warningText = warnings.length > 0
        ? `\n⚠️ Warnings: ${warnings.join('; ')}`
        : '';

    const action = await vscode.window.showInformationMessage(
        `${summary}${warningText}`,
        { modal: false },
        'Accept Revision',
        'Reject',
        'Copy Revised Text'
    );

    if (action === 'Accept Revision') {
        await acceptCurrentRevision();
    } else if (action === 'Copy Revised Text') {
        await vscode.env.clipboard.writeText(revisedText);
        showInfo('Revised text copied to clipboard.');
    } else {
        showInfo('Revision rejected. Original text unchanged.');
    }

    pendingRevision = null;
}

/**
 * Accepts the current pending revision and applies it to the document.
 */
export async function acceptCurrentRevision(): Promise<boolean> {
    if (!pendingRevision) {
        showError('No pending revision to accept.');
        return false;
    }

    const { editor, range, revisedText } = pendingRevision;

    try {
        // Ensure the editor is still valid
        const doc = editor.document;
        if (doc.isClosed) {
            showError('The original document has been closed.');
            return false;
        }

        const applied = await editor.edit(editBuilder => {
            editBuilder.replace(range, revisedText);
        });

        if (applied) {
            showInfo('Revision accepted and applied to document.');
            log(`Revision applied: ${revisedText.length} chars replaced`);
            return true;
        } else {
            showError('Could not apply the revision. The document may have changed.');
            return false;
        }
    } finally {
        pendingRevision = null;
    }
}

/**
 * Rejects the current pending revision.
 */
export function rejectCurrentRevision(): void {
    if (!pendingRevision) {
        showInfo('No pending revision to reject.');
        return;
    }
    pendingRevision = null;
    showInfo('Revision rejected. Original text unchanged.');
}

export function registerCompareCommands(
    context: vscode.ExtensionContext
): vscode.Disposable[] {
    const acceptCmd = vscode.commands.registerCommand('researchwrite.acceptRevision', async () => {
        await acceptCurrentRevision();
    });

    const rejectCmd = vscode.commands.registerCommand('researchwrite.rejectRevision', () => {
        rejectCurrentRevision();
    });

    return [acceptCmd, rejectCmd];
}
