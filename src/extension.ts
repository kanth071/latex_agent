/**
 * ResearchWrite AI — VS Code Extension Entry Point
 *
 * Registers all commands, providers, and UI components.
 */

import * as vscode from 'vscode';
import { ProviderManager } from './providers/providerManager';
import { SecretManager } from './security/secretManager';
import { SidebarProvider } from './ui/sidebarProvider';
import { registerHumaniseCommand } from './commands/humanise';
import { registerImproveWritingCommands } from './commands/improveWriting';
import { registerAnalyzeCommand } from './commands/analyze';
import { registerCompareCommands } from './commands/compare';
import { log, showInfo, showError, disposeLogger, getOutputChannel } from './utils/logger';

export function activate(context: vscode.ExtensionContext): void {
    log('ResearchWrite AI is activating...');

    // --- Core Services ---
    const secretManager = new SecretManager(context.secrets);
    const providerManager = new ProviderManager(secretManager);

    // Load provider settings
    providerManager.refreshFromSettings();

    // Re-read settings whenever they change
    context.subscriptions.push(
        vscode.workspace.onDidChangeConfiguration(e => {
            if (e.affectsConfiguration('researchwrite')) {
                providerManager.refreshFromSettings();
                log('Settings reloaded.');
            }
        })
    );

    // --- Sidebar ---
    const sidebarProvider = new SidebarProvider(context.extensionUri, providerManager);
    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider(
            SidebarProvider.viewType,
            sidebarProvider
        )
    );

    // --- Commands ---

    // Primary humanise command
    context.subscriptions.push(
        registerHumaniseCommand(context, providerManager)
    );

    // Additional writing improvement commands
    const improveDisposables = registerImproveWritingCommands(context, providerManager);
    for (const d of improveDisposables) {
        context.subscriptions.push(d);
    }

    // Analysis command
    context.subscriptions.push(
        registerAnalyzeCommand(context, providerManager)
    );

    // Compare / Accept / Reject commands
    const compareDisposables = registerCompareCommands(context);
    for (const d of compareDisposables) {
        context.subscriptions.push(d);
    }

    // API key configuration command
    context.subscriptions.push(
        vscode.commands.registerCommand('researchwrite.setApiKey', async () => {
            await providerManager.configureApiKey();
        })
    );

    // Connection test command
    context.subscriptions.push(
        vscode.commands.registerCommand('researchwrite.testConnection', async () => {
            await providerManager.testActiveConnection();
        })
    );

    // --- Output Channel ---
    context.subscriptions.push(getOutputChannel());

    log('ResearchWrite AI activated successfully.');
    showInfo('Extension activated. Select text in a .tex file and use the sidebar or context menu.');
}

export function deactivate(): void {
    log('ResearchWrite AI deactivating...');
    disposeLogger();
}
