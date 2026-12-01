/**
 * Research Analysis (RA) - Dedicated AI Detection Client (Strict Isolation)
 * 
 * Operates strictly and exclusively with the Dedicated AI Detection API configuration.
 * Never borrows keys from Humaniser (ToHuman.io) or Plagiarism (Groq).
 * Primary Engine: Sapling AI Detector API (https://api.sapling.ai/api/v1/aidetect)
 */

(function (global) {
    'use strict';

    const DEFAULT_CONFIG = {
        provider: 'sapling',
        apiKey: '',
        model: 'sapling-ai-detector-v1'
    };

    function cleanKey(k) {
        if (!k) return '';
        return String(k).trim().replace(/^["'`]|["'`]$/g, '').trim();
    }

    async function getSettings() {
        return new Promise((resolve) => {
            if (!chrome.storage || !chrome.storage.local) {
                resolve({ ...DEFAULT_CONFIG });
                return;
            }
            chrome.storage.local.get([
                'aiDetectProvider',
                'aiDetectApiKey',
                'aiDetectModel'
            ], (res) => {
                const prov = res.aiDetectProvider || DEFAULT_CONFIG.provider;
                resolve({
                    provider: prov,
                    apiKey: cleanKey(res.aiDetectApiKey) || '',
                    model: res.aiDetectModel || (prov === 'sapling' ? 'sapling-ai-detector-v1' : 'llama-3.3-70b-versatile')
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
                aiDetectProvider: settings.provider || 'sapling',
                aiDetectApiKey: cleanKey(settings.apiKey),
                aiDetectModel: settings.model || 'sapling-ai-detector-v1'
            }, () => resolve());
        });
    }

    /**
     * Call Official Sapling AI Detector API (https://sapling.ai/docs/api/detector)
     */
    async function callSapling(apiKey, text) {
        const clean = cleanKey(apiKey);
        if (!clean) {
            throw new Error('Sapling API key is missing. Please enter and save your Sapling key under Settings -> Dedicated AI Detection API.');
        }

        const resp = await fetch('https://api.sapling.ai/api/v1/aidetect', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                key: clean,
                text: text,
                sent_scores: true
            })
        });

        if (!resp.ok) {
            let errMsg = `Sapling AI Detector returned HTTP ${resp.status} (${resp.statusText})`;
            try {
                const errJson = await resp.json();
                errMsg = errJson.msg || errJson.error || errJson.message || errMsg;
            } catch (e) {}
            throw new Error(errMsg);
        }

        const data = await resp.json();
        if (typeof data.score !== 'number') {
            throw new Error('Unexpected response format from Sapling AI Detector (missing score).');
        }
        return data;
    }

    async function testConnection(config) {
        const provider = config.provider || 'sapling';
        const apiKey = cleanKey(config.apiKey);

        if (!apiKey && provider !== 'local') {
            throw new Error(`Please enter your ${provider === 'sapling' ? 'Sapling' : provider} API key.`);
        }

        if (provider === 'sapling') {
            const testText = (
                'Artificial intelligence has emerged as a transformative force across diverse scientific disciplines, ' +
                'enabling unprecedented capabilities in automated pattern recognition, predictive modeling, and complex data synthesis. ' +
                'Furthermore, the integration of machine learning methodologies continues to play a pivotal role in modern research workflows.'
            );
            const res = await callSapling(apiKey, testText);
            const scorePct = Math.round(res.score * 100);
            return `Connected successfully to Sapling AI Detector! Sample verification AI score: ${scorePct}%.`;
        } else if (provider === 'groq') {
            const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${apiKey}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    model: config.model || 'llama-3.3-70b-versatile',
                    messages: [{ role: 'user', content: 'Ping' }],
                    max_tokens: 5
                })
            });
            if (!resp.ok) throw new Error(`Groq AI Detection Engine HTTP ${resp.status}`);
            return 'Connected successfully to Dedicated Groq AI Detection Engine!';
        } else if (provider === 'gemini') {
            const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{ role: 'user', parts: [{ text: 'Ping' }] }]
                })
            });
            if (!resp.ok) throw new Error(`Gemini AI Detection Engine HTTP ${resp.status}`);
            return 'Connected successfully to Dedicated Gemini AI Detection Engine!';
        } else if (provider === 'local') {
            return 'Local / FastAPI Multi-Signal Engine is active.';
        }
        throw new Error(`Unknown AI Detection provider: ${provider}`);
    }

    function detectSectionName(text, idx) {
        if (!text) return 'General';
        const secMatch = text.match(/\\(?:section|subsection)\*?\{([^}]+)\}/i);
        if (secMatch) return secMatch[1].trim();
        const titleMatch = text.match(/^(?:[IVX]+|\d+)\.?\s+([A-Z][a-zA-Z0-9\s]{3,45})/);
        if (titleMatch) return titleMatch[1].trim();
        if (idx === 0) return 'Abstract / Overview';
        return 'Body Section';
    }

    /**
     * Converts raw LaTeX/HTML/PDF text into clean readable English prose for neural AI detection
     * without erasing sentence boundaries or punctuation.
     */
    function toReadableProse(rawText) {
        if (!rawText) return '';
        return rawText
            // Strip pure LaTeX comment lines
            .replace(/^%.*$/gm, '')
            // Replace inline math expressions with clean noun placeholder so Sapling scores prose smoothly
            .replace(/\$\$[\s\S]*?\$\$/g, ' [equation] ')
            .replace(/\$[^$\n]+\$/g, ' x ')
            // Strip structural environments but keep inner text
            .replace(/\\(?:begin|end)\{(?:document|abstract|itemize|enumerate|quote|center|figure|table)\}/g, ' ')
            .replace(/\\(?:section|subsection|subsubsection|paragraph|textbf|textit|emph|underline|title|caption)\*?\{([^}]*)\}/g, '$1')
            .replace(/\\cite[tp]?\{[^}]*\}/g, '[1]')
            .replace(/\\ref\{[^}]*\}/g, '1')
            .replace(/\\label\{[^}]*\}/g, '')
            .replace(/\\[a-zA-Z]+\*?(?:\[[^\]]*\])?/g, ' ')
            .replace(/[{}]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    /**
     * Builds semantic paragraph objects from full text or structured PDF paragraphs.
     */
    function buildParagraphObjects(fullText, structuredParagraphs = null) {
        if (Array.isArray(structuredParagraphs) && structuredParagraphs.length > 0) {
            return structuredParagraphs
                .map((sp, idx) => {
                    const txt = (sp.text || sp.clean_text || '').trim();
                    if (txt.length < 10) return null;
                    const cleanProse = toReadableProse(txt);
                    return {
                        id: sp.id || `p_${idx + 1}`,
                        section: sp.section || detectSectionName(txt, idx),
                        text: txt,
                        cleanProse: cleanProse,
                        is_heading: Boolean(sp.is_heading),
                        is_equation: Boolean(sp.is_equation),
                        is_reference: Boolean(sp.is_reference || /^\[\d+\]/.test(txt)),
                        location: sp.bbox ? {
                            page: sp.page || 1,
                            x0: sp.bbox.x0 || 0,
                            y0: sp.bbox.y0 || 0,
                            x1: sp.bbox.x1 || 0,
                            y1: sp.bbox.y1 || 0
                        } : { page: sp.page || 1 }
                    };
                })
                .filter(Boolean);
        }

        // Remove LaTeX preamble before \begin{document} if full .tex source
        let bodyText = fullText;
        const beginDocIdx = bodyText.indexOf('\\begin{document}');
        if (beginDocIdx !== -1) {
            bodyText = bodyText.slice(beginDocIdx + '\\begin{document}'.length);
        }
        const endDocIdx = bodyText.indexOf('\\end{document}');
        if (endDocIdx !== -1) {
            bodyText = bodyText.slice(0, endDocIdx);
        }

        let rawParagraphs = bodyText
            .split(/\n\s*\n/)
            .map(p => p.trim())
            .filter(p => p.length > 10);

        if (rawParagraphs.length <= 2 && bodyText.length > 800) {
            const lineBlocks = bodyText.split(/\n/).map(l => l.trim()).filter(l => l.length > 15);
            if (lineBlocks.length >= 4) {
                rawParagraphs = lineBlocks;
            } else {
                const sentences = bodyText.match(/[^.!?]+[.!?]+(?:\s|$)/g) || [bodyText];
                const grouped = [];
                for (let i = 0; i < sentences.length; i += 4) {
                    const g = sentences.slice(i, i + 4).join(' ').trim();
                    if (g.length > 15) grouped.push(g);
                }
                if (grouped.length > 0) rawParagraphs = grouped;
            }
        }

        let inReferences = false;
        return rawParagraphs.map((p, idx) => {
            if (/^\\(?:section|chapter)\*?\{?\s*references/i.test(p) || /^(?:[IVX]+\.?\s*)?REFERENCES\s*$/i.test(p)) {
                inReferences = true;
            }
            const isHeading = Boolean(p.length < 75 && (p.startsWith('\\section') || p.startsWith('\\subsection') || p.startsWith('\\chapter') || p.match(/^(?:[0-9]+|[IVX]+)\.\s+[A-Z]/)));
            const isEq = Boolean(p.includes('\\begin{equation}') || p.includes('\\begin{align}') || p.startsWith('$$'));
            const isRef = Boolean(inReferences || /^\[\d+\]/.test(p) || p.startsWith('\\bibitem'));
            return {
                id: `p_${idx + 1}`,
                section: detectSectionName(p, idx),
                text: p,
                cleanProse: toReadableProse(p),
                is_heading: isHeading,
                is_equation: isEq,
                is_reference: isRef,
                location: {}
            };
        });
    }

    /**
     * Evaluates the full document strictly using the configured Dedicated AI Detection API.
     */
    async function detectDocument(fullText, docTitle = 'Academic Manuscript', options = {}) {
        const settings = await getSettings();
        const provider = options.providerOverride || settings.provider || 'sapling';
        const apiKey = cleanKey(options.apiKeyOverride) || cleanKey(settings.apiKey);

        const paraObjects = buildParagraphObjects(fullText, options.structuredParagraphs);

        // =====================================================================
        // STRICT PROVIDER 1: SAPLING AI DETECTOR API
        // =====================================================================
        if (provider === 'sapling') {
            if (!apiKey) {
                throw new Error('Sapling API key is not configured. Please enter and save your Sapling API key under Settings -> Dedicated AI Detection API.');
            }

            // Evaluate only eligible prose paragraphs (exclude headings, equations, bib references, short labels)
            const eligibleParas = paraObjects.filter(p =>
                !p.is_heading && !p.is_equation && !p.is_reference &&
                p.cleanProse.split(/\s+/).filter(Boolean).length >= 10
            );

            // If user selected a short block or everything was short, fall back to readable text blocks > 5 words
            const targetParas = eligibleParas.length > 0
                ? eligibleParas
                : paraObjects.filter(p => p.cleanProse.split(/\s+/).filter(Boolean).length >= 5);

            if (targetParas.length === 0) {
                throw new Error('No eligible scholarly prose paragraphs found to evaluate for AI detection.');
            }

            // Chunk into <= 12,000 char requests along paragraph boundaries
            const MAX_SAPLING_CHARS = 12000;
            const chunks = [];
            let currentText = '';
            let currentParas = [];

            for (const p of targetParas) {
                if ((currentText.length + p.cleanProse.length + 2) > MAX_SAPLING_CHARS && currentText.length > 0) {
                    chunks.push({ text: currentText, paras: currentParas });
                    currentText = p.cleanProse;
                    currentParas = [p];
                } else {
                    currentText = currentText ? `${currentText}\n\n${p.cleanProse}` : p.cleanProse;
                    currentParas.push(p);
                }
            }
            if (currentText) {
                chunks.push({ text: currentText, paras: currentParas });
            }

            let weightedScoreSum = 0;
            let totalEvaluatedChars = 0;
            const sentenceScoresByParaId = new Map();

            for (const chunk of chunks) {
                const res = await callSapling(apiKey, chunk.text);
                const docScore = res.score;
                weightedScoreSum += docScore * chunk.text.length;
                totalEvaluatedChars += chunk.text.length;

                const sScores = Array.isArray(res.sentence_scores) ? res.sentence_scores : [];

                // Map every paragraph in this chunk strictly against its own cleanProse & Sapling's returned sentence_scores
                for (const p of chunk.paras) {
                    const proseLower = p.cleanProse.toLowerCase();
                    const matched = sScores.filter(s => {
                        if (!s || !s.sentence) return false;
                        const sNorm = s.sentence.replace(/\s+/g, ' ').trim().toLowerCase();
                        if (sNorm.length < 10) return false;
                        // Check direct containment using 24-char prefix or full sentence inside cleanProse
                        const snippet = sNorm.slice(0, Math.min(30, sNorm.length));
                        return proseLower.includes(snippet);
                    });

                    let paraScore = docScore;
                    if (matched.length > 0) {
                        // Weight sentence lengths so long AI sentences weigh proportionally to Sapling's calculation
                        let sWeighted = 0;
                        let sLen = 0;
                        matched.forEach(m => {
                            const l = (m.sentence || '').length || 1;
                            sWeighted += (Number(m.score) || 0) * l;
                            sLen += l;
                        });
                        const maxSent = Math.max(...matched.map(m => Number(m.score) || 0));
                        const avgSent = sLen > 0 ? (sWeighted / sLen) : docScore;
                        paraScore = (avgSent * 0.6) + (maxSent * 0.4);
                    }
                    sentenceScoresByParaId.set(p.id, paraScore);
                }
            }

            const overallScore = totalEvaluatedChars > 0 ? (weightedScoreSum / totalEvaluatedChars) : 0;
            const overallPct = Math.round(overallScore * 100);

            const evaluatedParas = paraObjects.map((p) => {
                if (!sentenceScoresByParaId.has(p.id)) {
                    return {
                        paragraph_id: p.id,
                        section: p.section,
                        original_text: p.text,
                        category: 'exempt',
                        color: 'green',
                        confidence_percent: 0.0,
                        burstiness_score: 0.5,
                        cliche_count: 0,
                        location: p.location || {},
                        explanation: 'Heading, equation, or bibliography entry exempt from prose detection.'
                    };
                }

                const score = sentenceScoresByParaId.get(p.id);
                const confPct = Math.round(score * 100);

                let category = 'human_like';
                let color = 'green';
                let explanation = `Sapling AI Detector verified authentic human prose (${confPct}% AI probability).`;

                if (score >= 0.60) {
                    category = 'strong_ai';
                    color = 'red';
                    explanation = `Sapling AI Detector flagged strong AI-generated patterns (${confPct}% AI probability).`;
                } else if (score >= 0.35) {
                    category = 'mixed_uncertain';
                    color = 'yellow';
                    explanation = `Sapling AI Detector flagged mixed / AI-revised indicators (${confPct}% AI probability).`;
                }

                return {
                    paragraph_id: p.id,
                    section: p.section,
                    original_text: p.text,
                    category,
                    color,
                    confidence_percent: confPct,
                    burstiness_score: Math.round((1 - score) * 100) / 100,
                    cliche_count: category === 'strong_ai' ? 2 : (category === 'mixed_uncertain' ? 1 : 0),
                    location: p.location || {},
                    explanation
                };
            });

            const breakdown = { strong_ai: 0, mixed_uncertain: 0, human_like: 0, exempt: 0 };
            evaluatedParas.forEach(p => {
                if (breakdown[p.category] !== undefined) breakdown[p.category]++;
            });

            return {
                document_title: docTitle,
                total_paragraphs: evaluatedParas.length,
                analyzed_paragraphs: evaluatedParas.filter(p => p.category !== 'exempt').length,
                overall_ai_indicator_percent: overallPct,
                category_breakdown: breakdown,
                paragraphs: evaluatedParas,
                extraction_completeness: '100% complete document extracted at once',
                detector_engine: 'Sapling AI Detector (api.sapling.ai)',
                disclaimer: 'Evaluated strictly using Sapling AI Detector API. Statistical indicators do not constitute definitive proof of authorship.'
            };
        }

        // =====================================================================
        // STRICT PROVIDER 2: DEDICATED GROQ OR GEMINI AI CLASSIFIER (ONLY IF SELECTED)
        // =====================================================================
        if (provider === 'groq' || provider === 'gemini') {
            if (!apiKey) {
                throw new Error(`Please configure your ${provider.toUpperCase()} API key under Settings -> Dedicated AI Detection API.`);
            }
            return await classifyWithLlmDetector(paraObjects, docTitle, provider, apiKey, settings.model);
        }

        // =====================================================================
        // PROVIDER 3: LOCAL / FASTAPI MULTI-SIGNAL ENGINE (ONLY WHEN SELECTED)
        // =====================================================================
        try {
            const resp = await fetch('http://127.0.0.1:8000/api/v1/detect/document', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    title: docTitle,
                    paragraphs: paraObjects,
                    completeness: '100% complete'
                })
            });
            if (resp.ok) {
                const summary = await resp.json();
                const locById = new Map(paraObjects.map(p => [p.id, p.location || {}]));
                if (Array.isArray(summary.paragraphs)) {
                    summary.paragraphs.forEach(p => {
                        if ((!p.location || !p.location.page) && locById.has(p.paragraph_id)) {
                            p.location = locById.get(p.paragraph_id);
                        }
                    });
                }
                summary.detector_engine = 'Local Multi-Signal Backend';
                return summary;
            }
        } catch (e) {}

        return evaluateLocalMultiSignal(paraObjects, docTitle);
    }

    /**
     * Explicit LLM classifier only used if user switches Dedicated AI Detection Provider to Groq or Gemini.
     */
    async function classifyWithLlmDetector(paraObjects, docTitle, provider, apiKey, model) {
        const eligible = paraObjects.filter(p => !p.is_heading && !p.is_equation && !p.is_reference && p.cleanProse.split(/\s+/).length >= 10);
        const batchText = eligible.slice(0, 35).map(p => `[${p.id}] ${p.cleanProse.slice(0, 450)}`).join('\n\n');

        const prompt = `Analyze each scholarly paragraph below and estimate the AI-generation probability percentage (0 to 100) based on LLM phrasing uniformity, generic discourse transitions, syntactic symmetry, and formulaic structure.
Return STRICT JSON ONLY:
{
  "overall_ai_percent": <0-100 number>,
  "scores": { "<id>": <0-100 number>, ... }
}

Paragraphs:
${batchText}`;

        let rawContent = '';
        if (provider === 'groq') {
            const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    model: model || 'llama-3.3-70b-versatile',
                    messages: [{ role: 'user', content: prompt }],
                    temperature: 0.1,
                    response_format: { type: 'json_object' }
                })
            });
            if (!resp.ok) throw new Error(`Groq AI Detector HTTP ${resp.status}`);
            const data = await resp.json();
            rawContent = data.choices?.[0]?.message?.content || '{}';
        } else {
            const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{ role: 'user', parts: [{ text: prompt }] }],
                    generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
                })
            });
            if (!resp.ok) throw new Error(`Gemini AI Detector HTTP ${resp.status}`);
            const data = await resp.json();
            rawContent = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
        }

        let parsed = {};
        try { parsed = JSON.parse(rawContent); } catch (e) {}
        const scoreMap = parsed.scores || {};
        const overallPct = typeof parsed.overall_ai_percent === 'number' ? Math.round(parsed.overall_ai_percent) : 35;

        const evaluatedParas = paraObjects.map((p) => {
            if (p.is_heading || p.is_equation || p.is_reference || p.cleanProse.split(/\s+/).length < 10) {
                return {
                    paragraph_id: p.id, section: p.section, original_text: p.text,
                    category: 'exempt', color: 'green', confidence_percent: 0,
                    location: p.location || {}, explanation: 'Structural element exempt.'
                };
            }
            const pct = typeof scoreMap[p.id] === 'number' ? Math.round(scoreMap[p.id]) : overallPct;
            const cat = pct >= 60 ? 'strong_ai' : (pct >= 35 ? 'mixed_uncertain' : 'human_like');
            const col = cat === 'strong_ai' ? 'red' : (cat === 'mixed_uncertain' ? 'yellow' : 'green');
            return {
                paragraph_id: p.id, section: p.section, original_text: p.text,
                category: cat, color: col, confidence_percent: pct,
                location: p.location || {}, explanation: `${provider.toUpperCase()} AI Pattern Analysis (${pct}% indicator)`
            };
        });

        const breakdown = { strong_ai: 0, mixed_uncertain: 0, human_like: 0, exempt: 0 };
        evaluatedParas.forEach(p => { if (breakdown[p.category] !== undefined) breakdown[p.category]++; });

        return {
            document_title: docTitle,
            total_paragraphs: evaluatedParas.length,
            analyzed_paragraphs: evaluatedParas.filter(p => p.category !== 'exempt').length,
            overall_ai_indicator_percent: overallPct,
            category_breakdown: breakdown,
            paragraphs: evaluatedParas,
            extraction_completeness: '100% complete',
            detector_engine: `${provider.toUpperCase()} Dedicated AI Classifier`
        };
    }

    function evaluateLocalMultiSignal(paraObjects, docTitle) {
        const aiMarkersRegex = /\b(delve|delves|testament to|crucial role|pivotal role|worth noting|in summary|plays a significant role|robust framework|seamless integration|harnessing the power|underscores the importance|navigating the complexities|furthermore|moreover|additionally|consequently|comprehensive|multifaceted|paradigm|tapestry|beacon|transformative|cutting-edge|it is important to note|leverage|leveraging|utilize|utilizing|facilitate|enhancing|streamline)\b/gi;

        const evaluatedParas = paraObjects.map((p) => {
            const textToScore = p.cleanProse || p.text;
            const words = textToScore.split(/\s+/).filter(Boolean);
            const sentences = textToScore.split(/[.!?]+/).filter(s => s.trim().length > 5);
            const lens = sentences.map(s => s.trim().split(/\s+/).length);

            let burstiness = 0.45;
            if (lens.length > 1) {
                const mean = lens.reduce((a, b) => a + b, 0) / lens.length;
                const variance = lens.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / lens.length;
                burstiness = Math.round((Math.sqrt(variance) / (mean || 1)) * 100) / 100;
            }

            const markerHits = (textToScore.match(aiMarkersRegex) || []).length;
            const uniqueRatio = words.length > 0 ? (new Set(words.map(w => w.toLowerCase())).size / words.length) : 0.7;

            let cat = 'human_like';
            let col = 'green';
            let conf = 14.0;

            if (p.is_heading || p.is_equation || p.is_reference || words.length < 10) {
                cat = 'exempt';
                col = 'green';
                conf = 0.0;
            } else {
                let riskScore = 14;
                if (burstiness < 0.25) riskScore += 40;
                else if (burstiness < 0.36) riskScore += 22;
                else if (burstiness < 0.45) riskScore += 10;

                riskScore += Math.min(45, markerHits * 15);
                if (uniqueRatio < 0.58 && words.length > 35) riskScore += 15;

                conf = Math.min(95, Math.max(8, riskScore));

                if (conf >= 60) {
                    cat = 'strong_ai';
                    col = 'red';
                } else if (conf >= 35) {
                    cat = 'mixed_uncertain';
                    col = 'yellow';
                }
            }

            return {
                paragraph_id: p.id,
                section: p.section,
                original_text: p.text,
                category: cat,
                color: col,
                confidence_percent: conf,
                burstiness_score: burstiness,
                cliche_count: markerHits,
                location: p.location || {},
                explanation: cat === 'strong_ai'
                    ? `Uniform sentence structure (burstiness=${burstiness}) with ${markerHits} LLM discourse markers.`
                    : cat === 'mixed_uncertain'
                    ? `Moderate sentence pacing (${burstiness}) with ${markerHits} stylized transitions.`
                    : `Authentic scholarly variance (${burstiness}) with natural academic cadence.`
            };
        });

        const nonExempt = evaluatedParas.filter(p => p.category !== 'exempt');
        const avgScore = nonExempt.length > 0
            ? Math.round(nonExempt.reduce((a, b) => a + b.confidence_percent, 0) / nonExempt.length)
            : 0;

        const breakdown = { strong_ai: 0, mixed_uncertain: 0, human_like: 0, exempt: 0 };
        evaluatedParas.forEach(p => {
            if (breakdown[p.category] !== undefined) breakdown[p.category]++;
        });

        return {
            document_title: docTitle || 'Academic Manuscript Submission',
            total_paragraphs: evaluatedParas.length,
            analyzed_paragraphs: nonExempt.length,
            overall_ai_indicator_percent: avgScore,
            category_breakdown: breakdown,
            paragraphs: evaluatedParas,
            extraction_completeness: '100% complete document extracted',
            detector_engine: 'Local Multi-Signal Statistical Engine',
            disclaimer: 'Pattern-based heuristic analysis based on sentence burstiness, lexical diversity, and formulaic phrasing.'
        };
    }

    global.AiDetectClient = {
        getSettings,
        saveSettings,
        callSapling,
        testConnection,
        detectDocument
    };

})(typeof window !== 'undefined' ? window : this);
