/**
 * Humanise Academic Writing command.
 * The primary editing operation — improves naturalness, flow, and expression.
 */

import * as vscode from 'vscode';
import { getDocumentContext } from '../agents/documentAgent';
import { editAcademicText } from '../agents/academicEditor';
import { validateOutput } from '../agents/validationAgent';
import { protectLatex } from '../latex/protection';
import { ProviderManager } from '../providers/providerManager';
import { showError, showInfo, log } from '../utils/logger';
import { NoSelectionError } from '../utils/errors';
import { showRevisionDiff } from './compare';

export function registerHumaniseCommand(
    context: vscode.ExtensionContext,
    providerManager: ProviderManager
): vscode.Disposable {
    return vscode.commands.registerCommand('researchwrite.humanise', async () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor) {
            showError('No active editor. Open a LaTeX file first.');
            return;
        }

        const docContext = getDocumentContext(editor);
        if (!docContext) {
            showError('No text selected. Please select the text you want to humanise.');
            return;
        }

        await vscode.window.withProgress(
            {
                location: vscode.ProgressLocation.Notification,
                title: 'ResearchWrite AI: Humanising academic writing...',
                cancellable: true,
            },
            async (progress, token) => {
                try {
                    const abortController = new AbortController();
                    token.onCancellationRequested(() => abortController.abort());

                    progress.report({ increment: 10, message: 'Protecting LaTeX elements...' });

                    // Step 1: Protect LaTeX
                    const protection = protectLatex(docContext.selectedText);
                    log(`Protected ${protection.protectedCount} LaTeX elements`);

                    progress.report({ increment: 20, message: 'Connecting to AI provider...' });

                    // Step 2: Get provider
                    const provider = await providerManager.getActiveProvider();

                    progress.report({ increment: 10, message: 'Rewriting academic text...' });

                    // Step 3: Edit
                    const config = vscode.workspace.getConfiguration('researchwrite');
                    const style = config.get<string>('academicStyle', 'formal');
                    const strength = config.get<string>('editingStrength', 'moderate');

                    const editedText = await editAcademicText(provider, {
                        text: protection.processedText,
                        operation: 'humanise',
                        style,
                        strength,
                        sectionType: docContext.sectionType,
                        contextBefore: docContext.contextBefore,
                        contextAfter: docContext.contextAfter,
                        signal: abortController.signal,
                    });

                    progress.report({ increment: 30, message: 'Validating output...' });

                    // Step 4: Validate and restore
                    const validation = validateOutput(
                        docContext.selectedText,
                        editedText,
                        protection
                    );

                    if (!validation.text) {
                        showError('The AI returned an invalid result. Original text preserved.');
                        return;
                    }

                    progress.report({ increment: 20, message: 'Preparing comparison...' });

                    // Step 5: Show diff or apply
                    const showDiff = config.get<boolean>('showDiffPreview', true);
                    if (showDiff) {
                        await showRevisionDiff(
                            context,
                            editor,
                            docContext.selectedText,
                            validation.text,
                            docContext.selectionRange,
                            validation.summary,
                            validation.warnings
                        );
                    } else {
                        await applyDirectly(editor, docContext.selectionRange, validation.text);
                    }

                    progress.report({ increment: 10, message: 'Done!' });

                } catch (err) {
                    if (err instanceof Error && err.message.includes('cancelled')) {
                        showInfo('Operation cancelled.');
                        return;
                    }
                    showError(`Humanise failed: ${err instanceof Error ? err.message : String(err)}`);
                }
            }
        );
    });
}

async function applyDirectly(
    editor: vscode.TextEditor,
    range: vscode.Range,
    newText: string
): Promise<void> {
    const applied = await editor.edit(editBuilder => {
        editBuilder.replace(range, newText);
    });
    if (applied) {
        showInfo('Academic revision applied.');
    } else {
        showError('Could not apply the revision to the document.');
    }
}
