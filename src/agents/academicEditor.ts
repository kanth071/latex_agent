/**
 * Academic Editing Agent
 *
 * The core rewriting engine. Takes protected text (with placeholders)
 * and sends it to the AI provider with the appropriate prompt.
 * Returns the edited text with placeholders intact.
 */

import * as fs from 'fs';
import * as path from 'path';
let vscode: typeof import('vscode') | undefined;
try {
    vscode = require('vscode');
} catch {
    // Running outside VS Code
}
import { AIProvider } from '../providers/providerInterface';
import { log, logError } from '../utils/logger';

export type EditingOperation =
    | 'humanise'
    | 'academicTone'
    | 'clarity'
    | 'concise'
    | 'expand'
    | 'sectionSpecific';

interface EditingOptions {
    /** The text to edit (with placeholders) */
    text: string;
    /** The editing operation to perform */
    operation: EditingOperation;
    /** Academic writing style */
    style: string;
    /** Editing strength: subtle, moderate, substantial */
    strength: string;
    /** Detected section type */
    sectionType?: string;
    /** Context before the selection */
    contextBefore?: string;
    /** Context after the selection */
    contextAfter?: string;
    /** Abort signal for cancellation */
    signal?: AbortSignal;
}

const PROMPT_FILE_MAP: Record<EditingOperation, string> = {
    humanise: 'humanise.txt',
    academicTone: 'academicTone.txt',
    clarity: 'clarity.txt',
    concise: 'concise.txt',
    expand: 'expand.txt',
    sectionSpecific: 'sectionSpecific.txt',
};

/**
 * Performs academic editing on the given text using the AI provider.
 */
export async function editAcademicText(
    provider: AIProvider,
    options: EditingOptions
): Promise<string> {
    const promptTemplate = loadPrompt(PROMPT_FILE_MAP[options.operation]);

    // Fill template variables
    let prompt = promptTemplate
        .replace(/\{\{text\}\}/g, options.text)
        .replace(/\{\{style\}\}/g, options.style)
        .replace(/\{\{strength\}\}/g, options.strength)
        .replace(/\{\{sectionType\}\}/g, options.sectionType || 'general');

    // Handle conditional sections
    if (options.contextBefore) {
        prompt = prompt.replace('{{contextBefore}}', options.contextBefore);
        prompt = prompt.replace(/\{\{#if contextBefore\}\}([\s\S]*?)\{\{\/if\}\}/g, '$1');
    } else {
        prompt = prompt.replace(/\{\{#if contextBefore\}\}[\s\S]*?\{\{\/if\}\}/g, '');
    }

    if (options.contextAfter) {
        prompt = prompt.replace('{{contextAfter}}', options.contextAfter);
        prompt = prompt.replace(/\{\{#if contextAfter\}\}([\s\S]*?)\{\{\/if\}\}/g, '$1');
    } else {
        prompt = prompt.replace(/\{\{#if contextAfter\}\}[\s\S]*?\{\{\/if\}\}/g, '');
    }

    if (options.sectionType) {
        prompt = prompt.replace(/\{\{#if sectionType\}\}([\s\S]*?)\{\{\/if\}\}/g, '$1');
        // Handle section-specific conditionals like {{#if (eq sectionType "abstract")}}
        const sectionType = options.sectionType;
        prompt = prompt.replace(
            /\{\{#if \(eq sectionType "([^"]+)"\)\}\}([\s\S]*?)\{\{\/if\}\}/g,
            (_, type, content) => type === sectionType ? content : ''
        );
    } else {
        prompt = prompt.replace(/\{\{#if sectionType\}\}[\s\S]*?\{\{\/if\}\}/g, '');
        prompt = prompt.replace(/\{\{#if \(eq sectionType "[^"]+"\)\}\}[\s\S]*?\{\{\/if\}\}/g, '');
    }

    // Read settings
    const temperature = vscode?.workspace?.getConfiguration 
        ? vscode.workspace.getConfiguration('researchwrite').get<number>('temperature', 0.2) 
        : 0.2;

    log(`Academic editor: operation=${options.operation}, style=${options.style}, strength=${options.strength}`);

    const response = await provider.complete({
        messages: [
            {
                role: 'system',
                content: 'You are a professional academic writing editor for scientific research papers. Follow the instructions precisely. Preserve all placeholder tokens (⟦RW...⟧) exactly as they appear.',
            },
            {
                role: 'user',
                content: prompt,
            },
        ],
        temperature,
        maxTokens: 4096,
        signal: options.signal,
    });

    let result = response.content.trim();

    // Clean up common AI wrapper artifacts
    if (result.startsWith('```') && result.endsWith('```')) {
        result = result.replace(/^```(?:latex|tex)?\n?/, '').replace(/\n?```$/, '');
    }
    if (result.startsWith('"') && result.endsWith('"')) {
        result = result.slice(1, -1);
    }

    log(`Academic editor: received ${result.length} chars`);
    return result;
}

function loadPrompt(filename: string): string {
    // Try multiple paths since the file structure can vary during dev vs packaged
    const candidates = [
        path.join(__dirname, '..', 'prompts', filename),
        path.join(__dirname, 'prompts', filename),
        path.join(__dirname, '..', '..', 'src', 'prompts', filename),
    ];

    for (const candidate of candidates) {
        try {
            return fs.readFileSync(candidate, 'utf-8');
        } catch {
            // try next
        }
    }

    logError(`Could not load prompt file: ${filename}`);
    return '{{text}}';
}
