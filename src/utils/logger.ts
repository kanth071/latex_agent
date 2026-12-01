// Dynamic require to allow running pure unit tests outside of VS Code host
let vscode: typeof import('vscode') | undefined;
try {
    vscode = require('vscode');
} catch {
    // Running outside VS Code (e.g. CLI unit tests)
}

let outputChannel: any | undefined;

export function getOutputChannel(): any {
    if (!outputChannel) {
        if (vscode && vscode.window && vscode.window.createOutputChannel) {
            outputChannel = vscode.window.createOutputChannel('ResearchWrite AI');
        } else {
            outputChannel = {
                appendLine: (msg: string) => { /* quiet in test mode or console.log */ },
                dispose: () => {}
            };
        }
    }
    return outputChannel;
}

export function log(message: string): void {
    const channel = getOutputChannel();
    const timestamp = new Date().toISOString();
    channel.appendLine(`[${timestamp}] ${message}`);
}

export function logError(message: string, error?: unknown): void {
    const channel = getOutputChannel();
    const timestamp = new Date().toISOString();
    channel.appendLine(`[${timestamp}] ERROR: ${message}`);
    if (error instanceof Error) {
        channel.appendLine(`  ${error.message}`);
        if (error.stack) {
            channel.appendLine(`  ${error.stack}`);
        }
    } else if (error !== undefined) {
        channel.appendLine(`  ${String(error)}`);
    }
}

export function logWarning(message: string): void {
    const channel = getOutputChannel();
    const timestamp = new Date().toISOString();
    channel.appendLine(`[${timestamp}] WARNING: ${message}`);
}

export function showInfo(message: string): void {
    if (vscode && vscode.window && vscode.window.showInformationMessage) {
        vscode.window.showInformationMessage(`ResearchWrite AI: ${message}`);
    }
    log(message);
}

export function showError(message: string): void {
    if (vscode && vscode.window && vscode.window.showErrorMessage) {
        vscode.window.showErrorMessage(`ResearchWrite AI: ${message}`);
    }
    logError(message);
}

export function showWarning(message: string): void {
    if (vscode && vscode.window && vscode.window.showWarningMessage) {
        vscode.window.showWarningMessage(`ResearchWrite AI: ${message}`);
    }
    logWarning(message);
}

export function disposeLogger(): void {
    if (outputChannel && outputChannel.dispose) {
        outputChannel.dispose();
        outputChannel = undefined;
    }
}
