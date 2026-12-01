/**
 * Common interface for all AI providers (Groq, Gemini, Ollama).
 * Allows the academic editing engine to work with any provider
 * without coupling to a specific API.
 */

export interface ProviderMessage {
    role: 'system' | 'user' | 'assistant';
    content: string;
}

export interface ProviderRequestOptions {
    /** Messages to send to the model */
    messages: ProviderMessage[];
    /** Sampling temperature (0-1). Lower = more deterministic */
    temperature?: number;
    /** Maximum tokens to generate */
    maxTokens?: number;
    /** Abort signal for cancellation */
    signal?: AbortSignal;
}

export interface ProviderResponse {
    /** The generated text */
    content: string;
    /** Token usage stats when available */
    usage?: {
        promptTokens: number;
        completionTokens: number;
        totalTokens: number;
    };
    /** The model that actually generated the response */
    model: string;
}

/**
 * Every AI provider must implement this interface.
 */
export interface AIProvider {
    /** Human-readable name of this provider */
    readonly name: string;
    /** Provider identifier: 'groq', 'gemini', 'ollama' */
    readonly id: string;

    /** Send a chat completion request */
    complete(options: ProviderRequestOptions): Promise<ProviderResponse>;

    /** Test the connection and return true if successful */
    testConnection(): Promise<boolean>;

    /** Update the API key (or connection info) at runtime */
    configure(apiKey: string): void;

    /** Whether this provider is currently configured and ready */
    isConfigured(): boolean;
}
