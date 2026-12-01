/**
 * Tests for provider interfaces, GroqProvider configuration, and error handling.
 */

import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import { GroqProvider } from '../../src/providers/groqProvider';
import { GeminiProvider } from '../../src/providers/geminiProvider';
import { OllamaProvider } from '../../src/providers/ollamaProvider';
import { AuthenticationError } from '../../src/utils/errors';

describe('AI Providers', () => {

    it('GroqProvider should require API key before requests', async () => {
        const groq = new GroqProvider();
        assert.equal(groq.isConfigured(), false);
        
        await assert.rejects(async () => {
            await groq.complete({
                messages: [{ role: 'user', content: 'test' }]
            });
        }, AuthenticationError);
    });

    it('GroqProvider should be configured once API key is set', () => {
        const groq = new GroqProvider('llama-3.3-70b-versatile');
        assert.equal(groq.isConfigured(), false);
        groq.configure('gsk_test_mock_key_1234567890');
        assert.equal(groq.isConfigured(), true);
        assert.equal(groq.id, 'groq');
        assert.equal(groq.name, 'Groq');
    });

    it('GeminiProvider should require API key before requests', async () => {
        const gemini = new GeminiProvider();
        assert.equal(gemini.isConfigured(), false);
        
        await assert.rejects(async () => {
            await gemini.complete({
                messages: [{ role: 'user', content: 'test' }]
            });
        }, AuthenticationError);
    });

    it('OllamaProvider should configure baseUrl and model properly', () => {
        const ollama = new OllamaProvider('llama3.3', 'http://localhost:11434');
        assert.equal(ollama.id, 'ollama');
        assert.equal(ollama.name, 'Ollama (Local)');
        ollama.configure('http://localhost:11434');
        assert.equal(ollama.isConfigured(), true);
    });
});
