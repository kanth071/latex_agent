import {
    AIProvider,
    ProviderRequestOptions,
    ProviderResponse,
    ProviderMessage,
} from './providerInterface';
import {
    ProviderError,
    RateLimitError,
    AuthenticationError,
    TimeoutError,
} from '../utils/errors';
import { log, logError } from '../utils/logger';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';

export class GeminiProvider implements AIProvider {
    readonly name = 'Google Gemini';
    readonly id = 'gemini';
    private apiKey: string = '';
    private model: string;

    constructor(model: string = 'gemini-2.0-flash') {
        this.model = model;
    }

    configure(apiKey: string): void {
        this.apiKey = apiKey;
    }

    isConfigured(): boolean {
        return this.apiKey.length > 0;
    }

    setModel(model: string): void {
        this.model = model;
    }

    async testConnection(): Promise<boolean> {
        try {
            const response = await this.complete({
                messages: [
                    { role: 'user', content: 'Reply with the single word: connected' },
                ],
                maxTokens: 10,
                temperature: 0,
            });
            return response.content.toLowerCase().includes('connected');
        } catch (err) {
            logError('Gemini connection test failed', err);
            return false;
        }
    }

    async complete(options: ProviderRequestOptions): Promise<ProviderResponse> {
        if (!this.apiKey) {
            throw new AuthenticationError('gemini');
        }

        // Convert the standard messages format to Gemini's format
        const systemInstruction = options.messages.find((m: ProviderMessage) => m.role === 'system')?.content;
        const contents = options.messages
            .filter((m: ProviderMessage) => m.role !== 'system')
            .map((m: ProviderMessage) => ({
                role: m.role === 'assistant' ? 'model' : 'user',
                parts: [{ text: m.content }],
            }));

        const body: Record<string, unknown> = {
            contents,
            generationConfig: {
                temperature: options.temperature ?? 0.2,
                maxOutputTokens: options.maxTokens ?? 4096,
            },
        };

        if (systemInstruction) {
            body.systemInstruction = { parts: [{ text: systemInstruction }] };
        }

        const url = `${GEMINI_API_BASE}/models/${this.model}:generateContent?key=${this.apiKey}`;
        log(`Gemini request: model=${this.model}, contents=${contents.length}`);

        const controller = new AbortController();
        let timeoutId: ReturnType<typeof setTimeout> | undefined;

        if (options.signal) {
            if (options.signal.aborted) {
                throw new ProviderError('Request was cancelled.', 'gemini');
            }
            options.signal.addEventListener('abort', () => controller.abort());
        }

        const timeoutMs = 45000;
        timeoutId = setTimeout(() => controller.abort(), timeoutMs);

        try {
            const resp = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
                signal: controller.signal,
            });

            if (timeoutId) { clearTimeout(timeoutId); }

            if (!resp.ok) {
                const errText = await resp.text().catch(() => '');
                if (resp.status === 429) {
                    throw new RateLimitError('gemini');
                }
                if (resp.status === 401 || resp.status === 403) {
                    throw new AuthenticationError('gemini');
                }
                throw new ProviderError(
                    `Gemini API error (${resp.status}): ${errText.substring(0, 200)}`,
                    'gemini',
                    resp.status,
                    resp.status >= 500,
                );
            }

            const json = await resp.json() as {
                candidates?: { content?: { parts?: { text: string }[] } }[];
                usageMetadata?: { promptTokenCount: number; candidatesTokenCount: number; totalTokenCount: number };
            };

            const content = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
            log(`Gemini response: ${content.length} chars`);

            return {
                content,
                usage: json.usageMetadata ? {
                    promptTokens: json.usageMetadata.promptTokenCount,
                    completionTokens: json.usageMetadata.candidatesTokenCount,
                    totalTokens: json.usageMetadata.totalTokenCount,
                } : undefined,
                model: this.model,
            };
        } catch (err) {
            if (timeoutId) { clearTimeout(timeoutId); }
            if (err instanceof ProviderError) { throw err; }
            if (err instanceof DOMException && err.name === 'AbortError') {
                throw new TimeoutError(timeoutMs);
            }
            throw new ProviderError(
                `Gemini request failed: ${err instanceof Error ? err.message : String(err)}`,
                'gemini',
                undefined,
                true,
            );
        }
    }
}
