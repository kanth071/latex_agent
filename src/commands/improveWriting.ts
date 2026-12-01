/**
 * Improve Writing commands: tone, clarity, concise, expand, section-specific.
 */

import * as vscode from 'vscode';
import { getDocumentContext } from '../agents/documentAgent';
import { editAcademicText, EditingOperation } from '../agents/academicEditor';
import { validateOutput } from '../agents/validationAgent';
import { protectLatex } from '../latex/protection';
import { ProviderManager } from '../providers/providerManager';
import { showError, showInfo, log } from '../utils/logger';
import { showRevisionDiff } from './compare';

/**
 * Creates a generic academic editing command.
 */
function createEditCommand(
    context: vscode.ExtensionContext,
    providerManager: ProviderManager,
    operation: EditingOperation,
    operationLabel: string
): vscode.Disposable {
    const commandId = {
        academicTone: 'researchwrite.improveTone',
        clarity: 'researchwrite.improveClarity',
        concise: 'researchwrite.makeConcise',
        expand: 'researchwrite.academicExpand',
        sectionSpecific: 'researchwrite.improveSection',
        humanise: 'researchwrite.humanise', // handled separately
    }[operation];

    return vscode.commands.registerCommand(commandId, async () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor) {
            showError('No active editor. Open a LaTeX file first.');
            return;
        }

        const docContext = getDocumentContext(editor);
        if (!docContext) {
            showError('No text selected. Please select the text you want to improve.');
            return;
        }

        // For section-specific, ask which section type
        let sectionType = docContext.sectionType;
        if (operation === 'sectionSpecific') {
            const choice = await vscode.window.showQuickPick(
                [
                    { label: 'Abstract', detail: 'abstract' },
                    { label: 'Introduction', detail: 'introduction' },
                    { label: 'Literature Review / Related Work', detail: 'literature_review' },
                    { label: 'Methodology', detail: 'methodology' },
                    { label: 'Results / Experiments', detail: 'results' },
                    { label: 'Discussion', detail: 'discussion' },
                    { label: 'Conclusion', detail: 'conclusion' },
                    { label: `Auto-detected: ${sectionType}`, detail: sectionType },
                ],
                { placeHolder: 'Which section does this text belong to?' }
            );
            if (!choice) { return; }
            sectionType = choice.detail!;
        }

        await vscode.window.withProgress(
            {
                location: vscode.ProgressLocation.Notification,
                title: `ResearchWrite AI: ${operationLabel}...`,
                cancellable: true,
            },
            async (progress, token) => {
                try {
                    const abortController = new AbortController();
                    token.onCancellationRequested(() => abortController.abort());

                    progress.report({ increment: 15, message: 'Protecting LaTeX elements...' });
                    const protection = protectLatex(docContext.selectedText);

                    progress.report({ increment: 20, message: 'Connecting to AI provider...' });
                    const provider = await providerManager.getActiveProvider();

                    const config = vscode.workspace.getConfiguration('researchwrite');
                    const style = config.get<string>('academicStyle', 'formal');
                    const strength = config.get<string>('editingStrength', 'moderate');

                    progress.report({ increment: 15, message: `Running ${operationLabel.toLowerCase()}...` });

                    const editedText = await editAcademicText(provider, {
                        text: protection.processedText,
                        operation,
                        style,
                        strength,
                        sectionType,
                        contextBefore: docContext.contextBefore,
                        contextAfter: docContext.contextAfter,
                        signal: abortController.signal,
                    });

                    progress.report({ increment: 25, message: 'Validating output...' });

                    const validation = validateOutput(
                        docContext.selectedText,
                        editedText,
                        protection
                    );

                    if (!validation.text) {
                        showError('The AI returned an invalid result. Original text preserved.');
                        return;
                    }

                    progress.report({ increment: 15, message: 'Preparing comparison...' });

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
                        const applied = await editor.edit(eb => {
                            eb.replace(docContext.selectionRange, validation.text!);
                        });
                        if (applied) {
                            showInfo(`${operationLabel} applied successfully.`);
                        }
                    }

                    progress.report({ increment: 10, message: 'Done!' });

                } catch (err) {
                    if (err instanceof Error && err.message.includes('cancelled')) {
                        showInfo('Operation cancelled.');
                        return;
                    }
                    showError(`${operationLabel} failed: ${err instanceof Error ? err.message : String(err)}`);
                }
            }
        );
    });
}

export function registerImproveWritingCommands(
    context: vscode.ExtensionContext,
    providerManager: ProviderManager
): vscode.Disposable[] {
    return [
        createEditCommand(context, providerManager, 'academicTone', 'Improving Academic Tone'),
        createEditCommand(context, providerManager, 'clarity', 'Improving Clarity and Flow'),
        createEditCommand(context, providerManager, 'concise', 'Making Concise'),
        createEditCommand(context, providerManager, 'expand', 'Academic Expansion'),
        createEditCommand(context, providerManager, 'sectionSpecific', 'Section-Specific Polish'),
    ];
}
