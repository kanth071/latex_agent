/**
 * Estimates the number of tokens in a string.
 * Uses a simple heuristic: ~4 characters per token for English text.
 */
export function estimateTokenCount(text: string): number {
    if (!text) { return 0; }
    return Math.ceil(text.length / 4);
}

/**
 * Splits text into chunks that stay within a token limit.
 * Splits at paragraph boundaries where possible.
 */
export function splitIntoChunks(text: string, maxTokens: number): string[] {
    const maxChars = maxTokens * 4;
    if (text.length <= maxChars) {
        return [text];
    }

    const paragraphs = text.split(/\n\s*\n/);
    const chunks: string[] = [];
    let currentChunk = '';

    for (const para of paragraphs) {
        if (currentChunk.length + para.length + 2 > maxChars && currentChunk.length > 0) {
            chunks.push(currentChunk.trim());
            currentChunk = '';
        }
        currentChunk += (currentChunk ? '\n\n' : '') + para;
    }

    if (currentChunk.trim()) {
        chunks.push(currentChunk.trim());
    }

    return chunks;
}

/**
 * Detects the likely LaTeX section type of the given text based on surrounding context.
 */
export function detectSectionType(text: string, contextBefore: string = ''): string {
    const combined = contextBefore + '\n' + text;
    const sectionPatterns: [RegExp, string][] = [
        [/\\begin\{abstract\}/i, 'abstract'],
        [/\\section\{Introduction\}/i, 'introduction'],
        [/\\section\{.*(?:Related|Literature|Background|Prior|Previous)/i, 'literature_review'],
        [/\\section\{.*(?:Method|Approach|Framework|System|Design|Architecture)/i, 'methodology'],
        [/\\section\{.*(?:Experiment|Result|Evaluation|Performance|Comparison)/i, 'results'],
        [/\\section\{.*(?:Discussion|Analysis|Interpretation|Implication)/i, 'discussion'],
        [/\\section\{.*(?:Conclusion|Summary|Future)/i, 'conclusion'],
    ];

    for (const [pattern, section] of sectionPatterns) {
        if (pattern.test(combined)) {
            return section;
        }
    }
    return 'general';
}

/**
 * Cleans up whitespace in text while preserving paragraph structure.
 */
export function normalizeWhitespace(text: string): string {
    return text
        .replace(/[ \t]+/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

/**
 * Returns a short summary of a text for logging (first 80 chars, ellipsized).
 */
export function truncateForLog(text: string, maxLen: number = 80): string {
    if (text.length <= maxLen) { return text; }
    return text.substring(0, maxLen) + '...';
}
