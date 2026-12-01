/**
 * Research AI Assistant - Dedicated Humaniser Client
 * 
 * Provides an independent API pipeline specifically for the Humaniser tool.
 * Supports:
 *  - ToHuman.io API (https://tohuman.io/api/v1/humanizations/sync) [DEFAULT]
 *  - Google Gemini API (gemini-2.0-flash, gemini-1.5-pro, gemini-1.5-flash)
 *  - OpenAI / Custom Humaniser API (GPT-4o, GPT-4o-mini, custom humaniser proxies)
 *  - Dedicated Groq Key & Model (llama-3.3-70b, deepseek-r1, etc.)
 *  - Anthropic Claude (claude-3-5-sonnet, claude-3-5-haiku)
 *  - Ollama Local API (http://localhost:11434)
 */

(function (global) {
    'use strict';

    const DEFAULT_CONFIG = {
        provider: 'tohuman',
        apiKey: '',
        model: 'tohuman-v1-sync',
        intensity: 'medium',
        customUrl: 'https://tohuman.io/api/v1/humanizations/sync'
    };

    /**
     * Cleans surrounding quotes, whitespace from API keys.
     */
    function cleanKey(k) {
        if (!k) return '';
        return String(k).trim().replace(/^["'`]|["'`]$/g, '').trim();
    }

    /**
     * Storage helper for dedicated humaniser settings
     */
    async function getSettings() {
        return new Promise((resolve) => {
            if (!chrome.storage || !chrome.storage.local) {
                resolve({ ...DEFAULT_CONFIG });
                return;
            }
            chrome.storage.local.get([
                'humaniserProvider',
                'humaniserApiKey',
                'humaniserModel',
                'humaniserIntensity',
                'humaniserCustomUrl'
            ], (res) => {
                const prov = res.humaniserProvider || DEFAULT_CONFIG.provider;
                resolve({
                    provider: prov,
                    apiKey: cleanKey(res.humaniserApiKey) || '',
                    model: res.humaniserModel || (prov === 'tohuman' ? 'tohuman-v1-sync' : (prov === 'openai' ? 'gpt-4o-mini' : 'gemini-2.0-flash')),
                    intensity: res.humaniserIntensity || 'medium',
                    customUrl: res.humaniserCustomUrl || (prov === 'tohuman' ? 'https://tohuman.io/api/v1/humanizations/sync' : '')
                });
            });
        });
    }

    async function saveSettings(settings) {
        return new Promise((resolve) => {
            if (!chrome.storage || !chrome.storage.local) {
                resolve();
                return;
            }
            chrome.storage.local.set({
                humaniserProvider: settings.provider || 'tohuman',
                humaniserApiKey: cleanKey(settings.apiKey),
                humaniserModel: settings.model || '',
                humaniserIntensity: settings.intensity || 'medium',
                humaniserCustomUrl: (settings.customUrl || '').trim()
            }, () => resolve());
        });
    }

    const TOHUMAN_VALID_INTENSITIES = ['minimal', 'subtle', 'medium', 'heavy'];

    function normalizeToHumanIntensity(val) {
        if (!val) return 'medium';
        const lower = String(val).toLowerCase().trim();
        if (TOHUMAN_VALID_INTENSITIES.includes(lower)) {
            return lower;
        }
        if (lower === 'light' || lower === 'low') return 'subtle';
        return 'medium';
    }

    /**
     * Call Official ToHuman.io API (https://tohuman.io)
     * Endpoint: https://tohuman.io/api/v1/humanizations/sync
     * Supported intensities: 'minimal', 'subtle', 'medium', 'heavy'
     */
    async function callToHuman(apiKey, content, intensity = 'medium') {
        const clean = cleanKey(apiKey);
        if (!clean) {
            throw new Error('ToHuman.io API key is required. Please enter your key from tohuman.io in Settings.');
        }

        const url = 'https://tohuman.io/api/v1/humanizations/sync';
        const targetIntensity = normalizeToHumanIntensity(intensity);

        const resp = await fetch(url, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${clean}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                content: content,
                intensity: targetIntensity
            })
        });

        if (!resp.ok) {
            const errJson = await resp.json().catch(() => ({}));
            const msg = (errJson.error_message || errJson.message || errJson.error || errJson.detail) 
                || `ToHuman.io returned HTTP ${resp.status} (${resp.statusText})`;
            throw new Error(msg);
        }

        const data = await resp.json();
        const output = data.output_content || data.content || data.result;
        if (!output) {
            throw new Error('Empty response received from ToHuman.io API.');
        }

        return {
            content: output.trim(),
            modelUsed: `ToHuman.io (${targetIntensity} intensity)`,
            provider: 'ToHuman.io',
            scores: data.scores || {},
            id: data.id
        };
    }

    /**
     * Call Google Gemini API
     */
    async function callGemini(apiKey, model, systemPrompt, userPrompt) {
        const clean = cleanKey(apiKey);
        if (!clean) throw new Error('Gemini API key is required for Humaniser.');

        const targetModel = model || 'gemini-2.0-flash';
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent?key=${clean}`;

        const payload = {
            systemInstruction: {
                parts: [{ text: systemPrompt }]
            },
            contents: [
                {
                    role: 'user',
                    parts: [{ text: userPrompt }]
                }
            ],
            generationConfig: {
                temperature: 0.25,
                maxOutputTokens: 4096
            }
        };

        const resp = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!resp.ok) {
            const errJson = await resp.json().catch(() => ({}));
            const msg = (errJson.error && errJson.error.message) || `Gemini API HTTP ${resp.status}`;
            throw new Error(msg);
        }

        const data = await resp.json();
        const candidate = data.candidates && data.candidates[0];
        const text = candidate && candidate.content && candidate.content.parts && candidate.content.parts[0] && candidate.content.parts[0].text;
        if (!text) throw new Error('Empty response received from Gemini API.');
        return { content: text.trim(), modelUsed: targetModel, provider: 'Google Gemini' };
    }

    /**
     * Call OpenAI / Custom OpenAI-compatible Humaniser API
     */
    async function callOpenAiCompatible(apiKey, model, customUrl, systemPrompt, userPrompt) {
        const clean = cleanKey(apiKey);
        const endpoint = customUrl && customUrl.trim() 
            ? customUrl.trim() 
            : 'https://api.openai.com/v1/chat/completions';
        const targetModel = model || 'gpt-4o-mini';

        const headers = { 'Content-Type': 'application/json' };
        if (clean) {
            headers['Authorization'] = `Bearer ${clean}`;
        }

        const payload = {
            model: targetModel,
            messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: userPrompt }
            ],
            temperature: 0.25
        };

        const resp = await fetch(endpoint, {
            method: 'POST',
            headers,
            body: JSON.stringify(payload)
        });

        if (!resp.ok) {
            const errJson = await resp.json().catch(() => ({}));
            const msg = (errJson.error && errJson.error.message) || `Humaniser API HTTP ${resp.status}`;
            throw new Error(msg);
        }

        const data = await resp.json();
        const text = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
        if (!text) throw new Error('Empty response from OpenAI-compatible humaniser API.');
        return { content: text.trim(), modelUsed: targetModel, provider: customUrl ? 'Custom API' : 'OpenAI' };
    }

    /**
     * Call Dedicated Groq API
     */
    async function callDedicatedGroq(apiKey, model, systemPrompt, userPrompt) {
        const clean = cleanKey(apiKey);
        if (!clean) throw new Error('Dedicated Groq API key is required.');
        const targetModel = model || 'llama-3.3-70b-versatile';

        const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${clean}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: targetModel,
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userPrompt }
                ],
                temperature: 0.25
            })
        });

        if (!resp.ok) {
            const errJson = await resp.json().catch(() => ({}));
            const msg = (errJson.error && errJson.error.message) || `Groq API HTTP ${resp.status}`;
            throw new Error(msg);
        }

        const data = await resp.json();
        const text = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
        return { content: text.trim(), modelUsed: targetModel, provider: 'Groq (Dedicated)' };
    }

    /**
     * Call Ollama (Local LLM)
     */
    async function callOllama(customUrl, model, systemPrompt, userPrompt) {
        const baseUrl = (customUrl && customUrl.trim()) ? customUrl.trim() : 'http://localhost:11434';
        const targetModel = model || 'llama3.2';
        const endpoint = baseUrl.endsWith('/api/chat') ? baseUrl : `${baseUrl.replace(/\/$/, '')}/api/chat`;

        const resp = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: targetModel,
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userPrompt }
                ],
                stream: false
            })
        });

        if (!resp.ok) {
            throw new Error(`Ollama API HTTP ${resp.status}. Ensure Ollama is running locally.`);
        }

        const data = await resp.json();
        const text = data.message && data.message.content;
        return { content: text.trim(), modelUsed: targetModel, provider: 'Ollama (Local)' };
    }

    /**
     * Test connection to configured Humaniser API
     */
    async function testConnection(config) {
        const provider = config.provider || 'tohuman';

        if (provider === 'tohuman') {
            const testText = 'This is an introductory scholarly sentence written to verify API connectivity and response integrity.';
            const intensity = normalizeToHumanIntensity(config.intensity || 'medium');
            const res = await callToHuman(config.apiKey, testText, intensity);
            return `Connected successfully to ToHuman.io API! (Response ID: ${res.id || 'OK'})`;
        } else if (provider === 'gemini') {
            const sys = 'You are a test agent. Respond only with the exact word: connected';
            const usr = 'Ping test.';
            const res = await callGemini(config.apiKey, config.model || 'gemini-2.0-flash', sys, usr);
            return `Connected successfully to Google Gemini (${res.modelUsed})!`;
        } else if (provider === 'openai' || provider === 'custom') {
            const sys = 'You are a test agent. Respond only with the exact word: connected';
            const usr = 'Ping test.';
            const res = await callOpenAiCompatible(config.apiKey, config.model, config.customUrl, sys, usr);
            return `Connected successfully to ${res.provider} (${res.modelUsed})!`;
        } else if (provider === 'groq') {
            const sys = 'You are a test agent. Respond only with the exact word: connected';
            const usr = 'Ping test.';
            const res = await callDedicatedGroq(config.apiKey, config.model || 'llama-3.3-70b-versatile', sys, usr);
            return `Connected successfully to Dedicated Groq (${res.modelUsed})!`;
        } else if (provider === 'ollama') {
            const sys = 'You are a test agent. Respond only with the exact word: connected';
            const usr = 'Ping test.';
            const res = await callOllama(config.customUrl, config.model, sys, usr);
            return `Connected successfully to local Ollama (${res.modelUsed})!`;
        }
        throw new Error(`Unknown provider: ${provider}`);
    }

    /**
     * Shields PDF scholarly citations ([1], [1, 2]), Figure/Table refs, equation tags,
     * and inline math symbols in addition to standard LaTeX commands so PDFs can be
     * humanised without altering technical citations or formulas.
     */
    function protectPdfAcademicElements(text, existingMap) {
        const map = existingMap || new Map();
        let idx = map.size;
        let processed = text;

        const addToken = (match) => {
            const token = `⟦RW${idx}⟧`;
            map.set(token, match);
            idx++;
            return token;
        };

        // Protect bracket citations like [1], [1, 2], [4]-[6]
        processed = processed.replace(/\[\d+(?:\s*[-,–]\s*\d+)*\](?:\s*[-–]\s*\[\d+\])*/g, addToken);
        // Protect parenthetical academic citations like (Smith et al., 2023)
        processed = processed.replace(/\([A-Z][a-zA-Z-]+(?:\s+et\s+al\.)?,\s*\d{4}[a-z]?\)/g, addToken);
        // Protect equation numbers & Fig/Table refs like Fig. 1, Table II, Eq. (3)
        processed = processed.replace(/\b(?:Fig\.|Figure|Table|Tab\.|Eq\.|Equation|Sec\.|Section)\s+(?:[IVX]+|\d+(?:\.\d+)?|\(\d+\))/g, addToken);
        // Protect standalone equation lines ending with (1), (2), etc.
        processed = processed.replace(/^[^\n]*?(?:=|\u2248|\u2264|\u2265|\u2211)[^\n]*?\(\d+\)\s*$/gm, addToken);

        return { processedText: processed, placeholderMap: map, totalProtected: idx };
    }

    /**
     * Formats detected PDF section headings into clean LaTeX \section{} / \subsection{}
     * when humanising a PDF with respect to LaTeX code.
     */
    function formatHeadingsAsLatex(text) {
        if (!text) return text;
        // Skip if text already uses LaTeX section commands
        if (/\\(?:section|subsection|chapter)\*?\{/.test(text)) {
            return text;
        }
        return text
            .split('\n\n')
            .map((block) => {
                const trimmed = block.trim();
                if (!trimmed || trimmed.length > 90 || trimmed.includes('\n')) return trimmed;
                // Match Roman section headers (e.g. "I. INTRODUCTION", "II. RELATED WORK")
                const romanSec = trimmed.match(/^(?:[IVX]+|\d+)\.\s+([A-Z][A-Za-z0-9\s,:-]{2,65})$/);
                if (romanSec) {
                    const heading = romanSec[1].trim();
                    const titleCase = heading === heading.toUpperCase()
                        ? heading.toLowerCase().replace(/\b\w/g, c => c.toUpperCase())
                        : heading;
                    return `\\section{${titleCase}}`;
                }
                // Match lettered subsection headers (e.g. "A. System Architecture", "1) Data Pipeline")
                const subSec = trimmed.match(/^(?:[A-Z]\.|\d+\.\d+\.?)\s+([A-Z][A-Za-z0-9\s,:-]{2,65})$/);
                if (subSec) {
                    return `\\subsection{${subSec[1].trim()}}`;
                }
                if (/^(?:abstract|introduction|related work|methodology|methods|results|evaluation|discussion|conclusion|references)$/i.test(trimmed)) {
                    const titleCase = trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
                    return `\\section{${titleCase}}`;
                }
                return trimmed;
            })
            .join('\n\n');
    }

    /**
     * Splits text along paragraph boundaries so every chunk stays safely under ToHuman's ~2,000 word /sync limit.
     */
    function splitIntoSafeChunks(text, maxWords = 1100) {
        const paragraphs = text.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
        if (paragraphs.length === 0) return [text];

        const chunks = [];
        let current = [];
        let currentWords = 0;

        for (const p of paragraphs) {
            const wCount = p.split(/\s+/).filter(Boolean).length;
            if (current.length > 0 && (currentWords + wCount) > maxWords) {
                chunks.push(current.join('\n\n'));
                current = [p];
                currentWords = wCount;
            } else {
                current.push(p);
                currentWords += wCount;
            }
        }
        if (current.length > 0) chunks.push(current.join('\n\n'));
        return chunks;
    }

    /**
     * Humanises Academic LaTeX or full PDF documents using the DEDICATED Humaniser API with token protection
     */
    async function humaniseLatex(text, options = {}) {
        const settings = await getSettings();
        const provider = options.providerOverride || settings.provider || 'tohuman';
        const apiKey = cleanKey(options.apiKeyOverride) || cleanKey(settings.apiKey);

        if (!apiKey && provider !== 'ollama') {
            throw new Error(`Please configure and save your Dedicated Humaniser (${provider.toUpperCase()}) API Key in Settings.`);
        }

        return executeHumanisation(text, provider, apiKey, settings.model, settings.customUrl, options, settings.intensity);
    }

    async function runSingleChunkHumanisation(chunkText, provider, apiKey, model, customUrl, options, savedIntensity, section) {
        const style = options.style || 'formal';
        let rawResult;

        if (provider === 'tohuman') {
            let intensity = savedIntensity || 'medium';
            if (style === 'creative' || style === 'heavy') intensity = 'heavy';
            else if (style === 'concise' || style === 'light') intensity = 'subtle';

            rawResult = await callToHuman(apiKey, chunkText, intensity);
        } else {
            const latexModeNote = options.isPdf
                ? '\n6. The input was extracted from an academic PDF. Output clean academic prose preserving all LaTeX commands, \\section{...} headers, math placeholders, and citations so it compiles cleanly in LaTeX/Overleaf.'
                : '';
            const systemPrompt = `You are an elite academic editor specializing in scientific research manuscripts (IEEE, ACM, Nature, Elsevier).
Your mission is to rewrite the text so it sounds completely natural, authentic, and scholarly—written by an expert human researcher.
Eliminate repetitive phrasing, robotic sentence rhythms, and generic AI transitions.

CRITICAL INTEGRITY RULES:
1. STRICTLY PRESERVE all placeholder tokens like ⟦RW0⟧, ⟦RW1⟧, etc. EXACTLY as they appear. They represent mathematical equations, citations, figures, and tables. NEVER delete, rename, or translate them.
2. NEVER invent experimental data, statistics, numbers, or references.
3. PRESERVE precise scientific vocabulary and conceptual rigor.
4. Vary sentence length authentically (high burstiness) to mirror genuine human scholar writing.
5. Return ONLY the rewritten academic text. Do NOT wrap in markdown code blocks. Do NOT include greetings or explanations.${latexModeNote}`;

            const userPrompt = `Passage from ${section} section. Target academic style: ${style}.
Rewrite this academic passage to sound naturally human, sophisticated, and polished:

${chunkText}`;

            if (provider === 'gemini') {
                rawResult = await callGemini(apiKey, model, systemPrompt, userPrompt);
            } else if (provider === 'openai' || provider === 'custom') {
                rawResult = await callOpenAiCompatible(apiKey, model, customUrl, systemPrompt, userPrompt);
            } else if (provider === 'groq') {
                rawResult = await callDedicatedGroq(apiKey, model, systemPrompt, userPrompt);
            } else if (provider === 'ollama') {
                rawResult = await callOllama(customUrl, model, systemPrompt, userPrompt);
            } else {
                throw new Error(`Unsupported humaniser provider: ${provider}`);
            }
        }

        let cleaned = (rawResult.content || '').trim();
        if (cleaned.startsWith('```') && cleaned.endsWith('```')) {
            cleaned = cleaned.replace(/^```(?:latex|tex)?\n?/, '').replace(/\n?```$/, '');
        }
        return { cleaned, rawResult };
    }

    async function executeHumanisation(text, provider, apiKey, model, customUrl, options, savedIntensity = 'medium') {
        // Step 0: If source is a PDF without LaTeX commands, structure detected section headers as \section{}
        const sourceText = options.isPdf ? formatHeadingsAsLatex(text) : text;

        // Step 1: Shield LaTeX formulas, citations, references + PDF academic markers
        const latexProt = global.LatexEngine ? global.LatexEngine.protectLatex(sourceText) : {
            processedText: sourceText,
            placeholderMap: new Map(),
            protectedCount: 0
        };
        const fullProt = protectPdfAcademicElements(latexProt.processedText, latexProt.placeholderMap);
        const totalProtected = fullProt.totalProtected;

        const section = global.LatexEngine ? global.LatexEngine.detectSectionType(sourceText) : 'general';

        // Step 2: Process in safe chunks (prevents hitting ToHuman 2,000-word sync cap on multi-page PDFs)
        const chunks = splitIntoSafeChunks(fullProt.processedText, 1100);
        const revisedChunks = [];
        let lastRaw = null;

        for (const chunk of chunks) {
            // Skip tiny pure-heading/placeholder-only chunks cleanly
            const nonTokenWords = chunk.replace(/⟦RW\d+⟧/g, '').trim().split(/\s+/).filter(Boolean);
            if (nonTokenWords.length < 4) {
                revisedChunks.push(chunk);
                continue;
            }
            const { cleaned, rawResult } = await runSingleChunkHumanisation(
                chunk, provider, apiKey, model, customUrl, options, savedIntensity, section
            );
            revisedChunks.push(cleaned);
            lastRaw = rawResult;
        }

        const combinedCleaned = revisedChunks.join('\n\n');

        // Step 3: Restore shielded placeholders back to exact LaTeX formulas, citations, equations
        const restoration = global.LatexEngine ? global.LatexEngine.restoreLatex(combinedCleaned, fullProt.placeholderMap) : {
            restored: combinedCleaned,
            missingPlaceholders: []
        };

        return {
            originalText: sourceText,
            revisedText: restoration.restored,
            protectedCount: totalProtected,
            missingPlaceholders: restoration.missingPlaceholders,
            section: section,
            isPdfLatex: Boolean(options.isPdf),
            chunksProcessed: chunks.length,
            modelUsed: lastRaw ? `${lastRaw.provider} (${lastRaw.modelUsed})` : provider,
            providerUsed: lastRaw ? lastRaw.provider : provider,
            scores: lastRaw ? (lastRaw.scores || null) : null
        };
    }

    global.HumaniserClient = {
        getSettings,
        saveSettings,
        testConnection,
        humaniseLatex,
        callToHuman
    };

})(typeof window !== 'undefined' ? window : this);
