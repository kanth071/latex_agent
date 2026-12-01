import * as vscode from 'vscode';
import { log, logError, showInfo, showError } from '../utils/logger';
import { ConfigurationError } from '../utils/errors';

const SECRET_KEY_PREFIX = 'researchwrite.apiKey.';

/**
 * Manages API key storage using VS Code SecretStorage.
 * Keys are never exposed in settings, logs, or webviews.
 */
export class SecretManager {
    constructor(private readonly secretStorage: vscode.SecretStorage) {}

    /** Store an API key securely for the given provider */
    async setApiKey(provider: string, apiKey: string): Promise<void> {
        const key = SECRET_KEY_PREFIX + provider;
        await this.secretStorage.store(key, apiKey);
        log(`API key stored securely for provider: ${provider}`);
    }

    /** Retrieve the API key for a given provider */
    async getApiKey(provider: string): Promise<string | undefined> {
        const key = SECRET_KEY_PREFIX + provider;
        return this.secretStorage.get(key);
    }

    /** Delete the API key for a given provider */
    async deleteApiKey(provider: string): Promise<void> {
        const key = SECRET_KEY_PREFIX + provider;
        await this.secretStorage.delete(key);
        log(`API key removed for provider: ${provider}`);
    }

    /** Prompt the user to enter and store an API key */
    async promptForApiKey(provider: string): Promise<string | undefined> {
        const apiKey = await vscode.window.showInputBox({
            prompt: `Enter your ${provider.toUpperCase()} API key`,
            placeHolder: `Paste your ${provider} API key here`,
            password: true,
            ignoreFocusOut: true,
            validateInput: (value) => {
                if (!value || value.trim().length < 10) {
                    return 'API key appears too short. Please enter a valid key.';
                }
                return null;
            }
        });

        if (apiKey) {
            await this.setApiKey(provider, apiKey.trim());
            showInfo(`${provider.toUpperCase()} API key saved securely.`);
            return apiKey.trim();
        }

        return undefined;
    }

    /** Ensure an API key exists, prompting if missing */
    async ensureApiKey(provider: string): Promise<string> {
        let key = await this.getApiKey(provider);
        if (!key) {
            key = await this.promptForApiKey(provider);
        }
        if (!key) {
            throw new ConfigurationError(
                `No API key configured for ${provider}. Use the command "ResearchWrite AI: Configure AI Provider API Key" to set one.`
            );
        }
        return key;
    }
}
