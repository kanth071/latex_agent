/**
 * Writing Analysis Agent
 *
 * Analyzes the writing quality of academic text and provides
 * structured feedback without modifying the text.
 */

import * as fs from 'fs';
import * as path from 'path';
import { AIProvider, ProviderRequestOptions } from '../providers/providerInterface';
import { protectLatex } from '../latex/protection';
import { log } from '../utils/logger';

export interface WritingAnalysis {
    /** Overall quality rating */
    overallRating: string;
    /** The full analysis report */
    report: string;
    /** Estimated word count */
    wordCount: number;
    /** Number of sentences */
    sentenceCount: number;
    /** Number of protected LaTeX elements found */
    protectedElementCount: number;
}

/**
 * Analyze the writing quality of academic text.
 */
export async function analyzeWriting(
    text: string,
    provider: AIProvider,
    signal?: AbortSignal
): Promise<WritingAnalysis> {
    // Protect LaTeX elements for counting
    const protection = protectLatex(text);

    // Load analysis prompt
    const promptTemplate = loadPrompt('analysis.txt');
    const prompt = promptTemplate.replace('{{text}}', protection.processedText);

    const response = await provider.complete({
        messages: [
            {
                role: 'system',
                content: 'You are an expert academic writing analyst. Provide detailed, constructive feedback.',
            },
            {
                role: 'user',
                content: prompt,
            },
        ],
        temperature: 0.3,
        maxTokens: 2048,
        signal,
    });

    // Basic text statistics (on the editable portions)
    const editableText = protection.processedText;
    const words = editableText.split(/\s+/).filter(w => w.length > 0 && !w.startsWith('⟦RW'));
    const sentences = editableText.split(/[.!?]+/).filter(s => s.trim().length > 5);

    return {
        overallRating: extractRating(response.content),
        report: response.content,
        wordCount: words.length,
        sentenceCount: sentences.length,
        protectedElementCount: protection.protectedCount,
    };
}

function extractRating(report: string): string {
    const lines = report.split('\n');
    for (const line of lines) {
        const lower = line.toLowerCase();
        if (lower.includes('overall') && (lower.includes('good') || lower.includes('needs improvement') || lower.includes('weak') || lower.includes('strong') || lower.includes('excellent'))) {
            return line.trim();
        }
    }
    return 'See detailed report';
}

function loadPrompt(filename: string): string {
    const promptPath = path.join(__dirname, '..', 'prompts', filename);
    // Fallback: try from dist/prompts
    try {
        return fs.readFileSync(promptPath, 'utf-8');
    } catch {
        // Try alternative path
        const altPath = path.join(__dirname, 'prompts', filename);
        try {
            return fs.readFileSync(altPath, 'utf-8');
        } catch {
            log(`Could not load prompt file: ${filename}`);
            return '{{text}}';
        }
    }
}
