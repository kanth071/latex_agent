/** Base class for all ResearchWrite AI errors */
export class ResearchWriteError extends Error {
    constructor(message: string, public readonly code: string) {
        super(message);
        this.name = 'ResearchWriteError';
    }
}

/** Thrown when an AI provider API call fails */
export class ProviderError extends ResearchWriteError {
    constructor(
        message: string,
        public readonly provider: string,
        public readonly statusCode?: number,
        public readonly retryable: boolean = false
    ) {
        super(message, 'PROVIDER_ERROR');
        this.name = 'ProviderError';
    }
}

/** Thrown when rate limits are hit */
export class RateLimitError extends ProviderError {
    constructor(
        provider: string,
        public readonly retryAfterMs?: number
    ) {
        super(`Rate limit reached for ${provider}. Please wait before retrying.`, provider, 429, true);
        this.name = 'RateLimitError';
    }
}

/** Thrown when an API key is missing or invalid */
export class AuthenticationError extends ProviderError {
    constructor(provider: string) {
        super(`Authentication failed for ${provider}. Please check your API key.`, provider, 401, false);
        this.name = 'AuthenticationError';
    }
}

/** Thrown when LaTeX protection or restoration fails */
export class LatexProtectionError extends ResearchWriteError {
    constructor(message: string) {
        super(message, 'LATEX_PROTECTION_ERROR');
        this.name = 'LatexProtectionError';
    }
}

/** Thrown when protected tokens are missing after rewriting */
export class TokenIntegrityError extends ResearchWriteError {
    constructor(
        message: string,
        public readonly missingTokens: string[]
    ) {
        super(message, 'TOKEN_INTEGRITY_ERROR');
        this.name = 'TokenIntegrityError';
    }
}

/** Thrown when no text is selected */
export class NoSelectionError extends ResearchWriteError {
    constructor() {
        super('No text selected. Please select the text you want to improve.', 'NO_SELECTION');
        this.name = 'NoSelectionError';
    }
}

/** Thrown when the request times out */
export class TimeoutError extends ResearchWriteError {
    constructor(timeoutMs: number) {
        super(`Request timed out after ${Math.round(timeoutMs / 1000)} seconds.`, 'TIMEOUT');
        this.name = 'TimeoutError';
    }
}

/** Thrown when a configuration value is missing */
export class ConfigurationError extends ResearchWriteError {
    constructor(message: string) {
        super(message, 'CONFIGURATION_ERROR');
        this.name = 'ConfigurationError';
    }
}
