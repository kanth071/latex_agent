import * as vscode from 'vscode';
import { AIProvider } from './providerInterface';
import { GroqProvider } from './groqProvider';
import { GeminiProvider } from './geminiProvider';
import { OllamaProvider } from './ollamaProvider';
import { SecretManager } from '../security/secretManager';
import { ConfigurationError } from '../utils/errors';
import { log, showInfo, showError } from '../utils/logger';

/**
 * Manages AI provider instances and ensures the active provider
 * is configured and ready to use.
 */
export class ProviderManager {
    private providers: Map<string, AIProvider> = new Map();
    private activeProviderId: string = 'groq';

    constructor(private readonly secretManager: SecretManager) {
        this.providers.set('groq', new GroqProvider());
        this.providers.set('gemini', new GeminiProvider());
        this.providers.set('ollama', new OllamaProvider());
    }

    /** Read VS Code settings and update provider configuration */
    async refreshFromSettings(): Promise<void> {
        const config = vscode.workspace.getConfiguration('researchwrite');
        this.activeProviderId = config.get<string>('provider', 'groq');

        // Update model settings
        const groq = this.providers.get('groq') as GroqProvider;
        groq.setModel(config.get<string>('groqModel', 'llama-3.3-70b-versatile'));

        const gemini = this.providers.get('gemini') as GeminiProvider;
        gemini.setModel(config.get<string>('geminiModel', 'gemini-2.0-flash'));

        const ollama = this.providers.get('ollama') as OllamaProvider;
        ollama.setModel(config.get<string>('ollamaModel', 'llama3.3'));
        ollama.setBaseUrl(config.get<string>('ollamaBaseUrl', 'http://localhost:11434'));

        log(`Provider config refreshed. Active: ${this.activeProviderId}`);
    }

    /** Get the currently active provider, configured and ready */
    async getActiveProvider(): Promise<AIProvider> {
        const provider = this.providers.get(this.activeProviderId);
        if (!provider) {
            throw new ConfigurationError(`Unknown provider: ${this.activeProviderId}`);
        }

        if (!provider.isConfigured()) {
            if (provider.id === 'ollama') {
                const ollama = provider as OllamaProvider;
                ollama.configure(
                    vscode.workspace.getConfiguration('researchwrite').get<string>('ollamaBaseUrl', 'http://localhost:11434')
                );
            } else {
                const apiKey = await this.secretManager.ensureApiKey(provider.id);
                provider.configure(apiKey);
            }
        }

        return provider;
    }

    /** Get a specific provider by ID */
    getProvider(id: string): AIProvider | undefined {
        return this.providers.get(id);
    }

    /** Test the active provider's connection */
    async testActiveConnection(): Promise<boolean> {
        try {
            const provider = await this.getActiveProvider();
            const ok = await provider.testConnection();
            if (ok) {
                showInfo(`Successfully connected to ${provider.name}!`);
            } else {
                showError(`Could not connect to ${provider.name}. Please check your configuration.`);
            }
            return ok;
        } catch (err) {
            showError(`Connection test failed: ${err instanceof Error ? err.message : String(err)}`);
            return false;
        }
    }

    /** Configure API key for a provider (interactive) */
    async configureApiKey(): Promise<void> {
        const providerId = await vscode.window.showQuickPick(
            [
                { label: 'Groq', description: 'Fast inference API', detail: 'groq' },
                { label: 'Google Gemini', description: 'Google AI models', detail: 'gemini' },
                { label: 'Ollama (Local)', description: 'No API key needed', detail: 'ollama' },
            ],
            { placeHolder: 'Select the AI provider to configure' }
        );

        if (!providerId) { return; }

        if (providerId.detail === 'ollama') {
            showInfo('Ollama uses a local connection. No API key is needed. Ensure Ollama is running.');
            return;
        }

        await this.secretManager.promptForApiKey(providerId.detail!);
        // Reconfigure the provider with the new key
        const apiKey = await this.secretManager.getApiKey(providerId.detail!);
        if (apiKey) {
            this.providers.get(providerId.detail!)?.configure(apiKey);
        }
    }
}
