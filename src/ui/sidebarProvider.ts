/**
 * Sidebar Webview Provider
 * Displays the ResearchWrite AI panel in the activity bar.
 */

import * as vscode from 'vscode';
import { ProviderManager } from '../providers/providerManager';

export class SidebarProvider implements vscode.WebviewViewProvider {
    public static readonly viewType = 'researchwrite.sidebarView';
    private _view?: vscode.WebviewView;

    constructor(
        private readonly extensionUri: vscode.Uri,
        private readonly providerManager: ProviderManager
    ) {}

    resolveWebviewView(
        webviewView: vscode.WebviewView,
        _context: vscode.WebviewViewResolveContext,
        _token: vscode.CancellationToken
    ): void {
        this._view = webviewView;

        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [this.extensionUri],
        };

        webviewView.webview.html = this.getHtmlContent();

        // Handle messages from webview
        webviewView.webview.onDidReceiveMessage(async (msg) => {
            switch (msg.command) {
                case 'humanise':
                    await vscode.commands.executeCommand('researchwrite.humanise');
                    break;
                case 'improveTone':
                    await vscode.commands.executeCommand('researchwrite.improveTone');
                    break;
                case 'improveClarity':
                    await vscode.commands.executeCommand('researchwrite.improveClarity');
                    break;
                case 'makeConcise':
                    await vscode.commands.executeCommand('researchwrite.makeConcise');
                    break;
                case 'academicExpand':
                    await vscode.commands.executeCommand('researchwrite.academicExpand');
                    break;
                case 'improveSection':
                    await vscode.commands.executeCommand('researchwrite.improveSection');
                    break;
                case 'analyzeWriting':
                    await vscode.commands.executeCommand('researchwrite.analyzeWriting');
                    break;
                case 'setApiKey':
                    await vscode.commands.executeCommand('researchwrite.setApiKey');
                    break;
                case 'testConnection':
                    await vscode.commands.executeCommand('researchwrite.testConnection');
                    break;
                case 'openSettings':
                    await vscode.commands.executeCommand('workbench.action.openSettings', 'researchwrite');
                    break;
            }
        });
    }

    private getHtmlContent(): string {
        return /*html*/ `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
            font-family: var(--vscode-font-family);
            font-size: var(--vscode-font-size);
            color: var(--vscode-foreground);
            padding: 12px;
        }
        h1 {
            font-size: 14px;
            font-weight: 600;
            margin-bottom: 4px;
            color: var(--vscode-foreground);
        }
        .subtitle {
            font-size: 11px;
            color: var(--vscode-descriptionForeground);
            margin-bottom: 16px;
        }
        .section-title {
            font-size: 11px;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            color: var(--vscode-descriptionForeground);
            margin: 16px 0 8px 0;
            padding-bottom: 4px;
            border-bottom: 1px solid var(--vscode-panel-border);
        }
        button {
            display: flex;
            align-items: center;
            width: 100%;
            padding: 8px 12px;
            margin-bottom: 4px;
            background: var(--vscode-button-secondaryBackground);
            color: var(--vscode-button-secondaryForeground);
            border: none;
            border-radius: 4px;
            font-size: 12px;
            cursor: pointer;
            text-align: left;
        }
        button:hover {
            background: var(--vscode-button-secondaryHoverBackground);
        }
        button.primary {
            background: var(--vscode-button-background);
            color: var(--vscode-button-foreground);
            font-weight: 600;
        }
        button.primary:hover {
            background: var(--vscode-button-hoverBackground);
        }
        .icon {
            margin-right: 8px;
            font-size: 14px;
        }
        .tip {
            font-size: 11px;
            color: var(--vscode-descriptionForeground);
            margin-top: 16px;
            padding: 8px;
            background: var(--vscode-textBlockQuote-background);
            border-radius: 4px;
            border-left: 3px solid var(--vscode-textLink-foreground);
        }
    </style>
</head>
<body>
    <h1>📝 ResearchWrite AI</h1>
    <p class="subtitle">Academic Writing Assistant for LaTeX</p>

    <div class="section-title">✍️ Writing Operations</div>
    <button class="primary" onclick="send('humanise')">
        <span class="icon">🔄</span> Humanise Academic Writing
    </button>
    <button onclick="send('improveTone')">
        <span class="icon">🎯</span> Improve Academic Tone
    </button>
    <button onclick="send('improveClarity')">
        <span class="icon">💡</span> Improve Clarity &amp; Flow
    </button>
    <button onclick="send('makeConcise')">
        <span class="icon">✂️</span> Make Concise
    </button>
    <button onclick="send('academicExpand')">
        <span class="icon">📖</span> Academic Expansion
    </button>
    <button onclick="send('improveSection')">
        <span class="icon">📄</span> Section-Specific Polish
    </button>

    <div class="section-title">📊 Analysis</div>
    <button onclick="send('analyzeWriting')">
        <span class="icon">🔍</span> Analyze Writing Quality
    </button>

    <div class="section-title">⚙️ Configuration</div>
    <button onclick="send('setApiKey')">
        <span class="icon">🔑</span> Set API Key
    </button>
    <button onclick="send('testConnection')">
        <span class="icon">🔌</span> Test Connection
    </button>
    <button onclick="send('openSettings')">
        <span class="icon">⚙️</span> Extension Settings
    </button>

    <div class="tip">
        <strong>Tip:</strong> Select text in a .tex file, then click a writing operation
        or right-click for the context menu.
    </div>

    <script>
        const vscode = acquireVsCodeApi();
        function send(command) {
            vscode.postMessage({ command });
        }
    </script>
</body>
</html>
`;
    }
}
