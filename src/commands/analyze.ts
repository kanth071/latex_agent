/**
 * Analyze Writing Quality command.
 * Shows a detailed analysis report without modifying the text.
 */

import * as vscode from 'vscode';
import { getDocumentContext } from '../agents/documentAgent';
import { analyzeWriting } from '../agents/analysisAgent';
import { ProviderManager } from '../providers/providerManager';
import { showError, showInfo, log } from '../utils/logger';

export function registerAnalyzeCommand(
    context: vscode.ExtensionContext,
    providerManager: ProviderManager
): vscode.Disposable {
    return vscode.commands.registerCommand('researchwrite.analyzeWriting', async () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor) {
            showError('No active editor. Open a LaTeX file first.');
            return;
        }

        const docContext = getDocumentContext(editor);
        if (!docContext) {
            showError('No text selected. Please select the text you want to analyze.');
            return;
        }

        await vscode.window.withProgress(
            {
                location: vscode.ProgressLocation.Notification,
                title: 'ResearchWrite AI: Analyzing writing quality...',
                cancellable: true,
            },
            async (progress, token) => {
                try {
                    const abortController = new AbortController();
                    token.onCancellationRequested(() => abortController.abort());

                    progress.report({ increment: 30, message: 'Connecting to AI provider...' });
                    const provider = await providerManager.getActiveProvider();

                    progress.report({ increment: 30, message: 'Analyzing text...' });
                    const analysis = await analyzeWriting(
                        docContext.selectedText,
                        provider,
                        abortController.signal
                    );

                    progress.report({ increment: 30, message: 'Preparing report...' });

                    // Show analysis in a new read-only document
                    const reportContent = buildReport(analysis, docContext.sectionType);
                    const doc = await vscode.workspace.openTextDocument({
                        content: reportContent,
                        language: 'markdown',
                    });
                    await vscode.window.showTextDocument(doc, {
                        viewColumn: vscode.ViewColumn.Beside,
                        preview: true,
                    });

                    progress.report({ increment: 10, message: 'Done!' });

                } catch (err) {
                    if (err instanceof Error && err.message.includes('cancelled')) {
                        showInfo('Analysis cancelled.');
                        return;
                    }
                    showError(`Analysis failed: ${err instanceof Error ? err.message : String(err)}`);
                }
            }
        );
    });
}

function buildReport(analysis: ReturnType<typeof import('../agents/analysisAgent').analyzeWriting> extends Promise<infer T> ? T : never, sectionType: string): string {
    return [
        '# ResearchWrite AI — Writing Quality Analysis',
        '',
        `**Section:** ${sectionType}`,
        `**Word count:** ${analysis.wordCount}`,
        `**Sentences:** ${analysis.sentenceCount}`,
        `**Protected LaTeX elements:** ${analysis.protectedElementCount}`,
        '',
        '---',
        '',
        analysis.report,
    ].join('\n');
}
