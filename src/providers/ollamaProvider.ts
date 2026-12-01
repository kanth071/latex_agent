import {
    AIProvider,
    ProviderRequestOptions,
    ProviderResponse,
    ProviderMessage,
} from './providerInterface';
import {
    ProviderError,
    TimeoutError,
} from '../utils/errors';
import { log, logError } from '../utils/logger';

export class OllamaProvider implements AIProvider {
    readonly name = 'Ollama (Local)';
    readonly id = 'ollama';
    private baseUrl: string;
    private model: string;
    private configured: boolean = false;

    constructor(model: string = 'llama3.3', baseUrl: string = 'http://localhost:11434') {
        this.model = model;
        this.baseUrl = baseUrl;
    }

    configure(baseUrl: string): void {
        this.baseUrl = baseUrl || 'http://localhost:11434';
        this.configured = true;
    }

    isConfigured(): boolean {
        return this.configured;
    }

    setModel(model: string): void {
        this.model = model;
    }

    setBaseUrl(baseUrl: string): void {
        this.baseUrl = baseUrl;
    }

    async testConnection(): Promise<boolean> {
        try {
            const resp = await fetch(`${this.baseUrl}/api/tags`);
            if (resp.ok) {
                log('Ollama connection successful');
                this.configured = true;
                return true;
            }
            return false;
        } catch (err) {
            logError('Ollama connection test failed', err);
            return false;
        }
    }

    async complete(options: ProviderRequestOptions): Promise<ProviderResponse> {
        const systemMsg = options.messages.find((m: ProviderMessage) => m.role === 'system')?.content || '';
        const chatMessages = options.messages.map((m: ProviderMessage) => ({
            role: m.role,
            content: m.content,
        }));

        const body = JSON.stringify({
            model: this.model,
            messages: chatMessages,
            stream: false,
            options: {
                temperature: options.temperature ?? 0.2,
                num_predict: options.maxTokens ?? 4096,
            },
        });

        log(`Ollama request: model=${this.model}, messages=${chatMessages.length}`);

        const controller = new AbortController();
        let timeoutId: ReturnType<typeof setTimeout> | undefined;

        if (options.signal) {
            if (options.signal.aborted) {
                throw new ProviderError('Request was cancelled.', 'ollama');
            }
            options.signal.addEventListener('abort', () => controller.abort());
        }

        const timeoutMs = 120000; // 2 min for local models
        timeoutId = setTimeout(() => controller.abort(), timeoutMs);

        try {
            const resp = await fetch(`${this.baseUrl}/api/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body,
                signal: controller.signal,
            });

            if (timeoutId) { clearTimeout(timeoutId); }

            if (!resp.ok) {
                const errText = await resp.text().catch(() => '');
                throw new ProviderError(
                    `Ollama API error (${resp.status}): ${errText.substring(0, 200)}`,
                    'ollama',
                    resp.status,
                    true,
                );
            }

            const json = await resp.json() as {
                message?: { content: string };
                model?: string;
                eval_count?: number;
                prompt_eval_count?: number;
            };

            const content = json.message?.content ?? '';
            log(`Ollama response: ${content.length} chars`);

            return {
                content,
                usage: json.eval_count ? {
                    promptTokens: json.prompt_eval_count ?? 0,
                    completionTokens: json.eval_count,
                    totalTokens: (json.prompt_eval_count ?? 0) + json.eval_count,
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
                `Ollama request failed: ${err instanceof Error ? err.message : String(err)}. Is Ollama running at ${this.baseUrl}?`,
                'ollama',
                undefined,
                true,
            );
        }
    }
}
