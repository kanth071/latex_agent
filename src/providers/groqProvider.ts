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

const GROQ_API_BASE = 'https://api.groq.com/openai/v1';

export class GroqProvider implements AIProvider {
    readonly name = 'Groq';
    readonly id = 'groq';
    private apiKey: string = '';
    private model: string;

    constructor(model: string = 'llama-3.3-70b-versatile') {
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
            logError('Groq connection test failed', err);
            return false;
        }
    }

    async complete(options: ProviderRequestOptions): Promise<ProviderResponse> {
        if (!this.apiKey) {
            throw new AuthenticationError('groq');
        }

        const body = JSON.stringify({
            model: this.model,
            messages: options.messages.map((m: ProviderMessage) => ({
                role: m.role,
                content: m.content,
            })),
            temperature: options.temperature ?? 0.2,
            max_tokens: options.maxTokens ?? 4096,
        });

        log(`Groq request: model=${this.model}, messages=${options.messages.length}`);

        const controller = new AbortController();
        let timeoutId: ReturnType<typeof setTimeout> | undefined;

        // Link external signal
        if (options.signal) {
            if (options.signal.aborted) {
                throw new ProviderError('Request was cancelled.', 'groq');
            }
            options.signal.addEventListener('abort', () => controller.abort());
        }

        // Timeout (default 45 s)
        const timeoutMs = 45000;
        timeoutId = setTimeout(() => controller.abort(), timeoutMs);

        try {
            const resp = await fetch(`${GROQ_API_BASE}/chat/completions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.apiKey}`,
                },
                body,
                signal: controller.signal,
            });

            if (timeoutId) { clearTimeout(timeoutId); }

            if (!resp.ok) {
                const errText = await resp.text().catch(() => '');
                if (resp.status === 429) {
                    const retryAfter = resp.headers.get('retry-after');
                    throw new RateLimitError('groq', retryAfter ? parseInt(retryAfter, 10) * 1000 : undefined);
                }
                if (resp.status === 401 || resp.status === 403) {
                    throw new AuthenticationError('groq');
                }
                throw new ProviderError(
                    `Groq API error (${resp.status}): ${errText.substring(0, 200)}`,
                    'groq',
                    resp.status,
                    resp.status >= 500,
                );
            }

            const json = await resp.json() as {
                choices: { message: { content: string } }[];
                usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
                model: string;
            };

            const content = json.choices?.[0]?.message?.content ?? '';
            log(`Groq response: ${content.length} chars, model=${json.model}`);

            return {
                content,
                usage: json.usage ? {
                    promptTokens: json.usage.prompt_tokens,
                    completionTokens: json.usage.completion_tokens,
                    totalTokens: json.usage.total_tokens,
                } : undefined,
                model: json.model ?? this.model,
            };
        } catch (err) {
            if (timeoutId) { clearTimeout(timeoutId); }
            if (err instanceof ProviderError) { throw err; }
            if (err instanceof DOMException && err.name === 'AbortError') {
                throw new TimeoutError(timeoutMs);
            }
            throw new ProviderError(
                `Groq request failed: ${err instanceof Error ? err.message : String(err)}`,
                'groq',
                undefined,
                true,
            );
        }
    }
}
