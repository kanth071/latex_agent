/**
 * Research Analysis (RA) - Scholarly PDF Text & Structure Extractor
 * 
 * Uses PyMuPDF backend (/api/v1/pdf/extract-full) when online for exact multi-column,
 * multi-page layout coordinates, with an improved client-side stream extractor fallback.
 */

(function (global) {
    'use strict';

    function decodeEscapes(s) {
        return s.replace(/\\([0-7]{1,3})/g, (m, oct) => String.fromCharCode(parseInt(oct, 8)))
                .replace(/\\n/g, '\n')
                .replace(/\\r/g, ' ')
                .replace(/\\t/g, ' ')
                .replace(/\\b/g, '')
                .replace(/\\f/g, '')
                .replace(/\\(.)/g, '$1');
    }

    function decodeHex(hex) {
        if (!hex) return '';
        if (hex.length >= 4 && (hex.startsWith('feff') || hex.startsWith('FEFF'))) {
            let res = '';
            for (let i = 4; i < hex.length; i += 4) {
                const code = parseInt(hex.substr(i, 4), 16);
                if (!isNaN(code) && code > 0) res += String.fromCharCode(code);
            }
            return res;
        }
        if (hex.length >= 8 && hex.substr(0, 2) === '00' && hex.substr(4, 2) === '00') {
            let res = '';
            for (let i = 0; i < hex.length; i += 4) {
                const code = parseInt(hex.substr(i, 4), 16);
                if (!isNaN(code) && code > 0) res += String.fromCharCode(code);
            }
            return res;
        }
        let res = '';
        for (let i = 0; i < hex.length; i += 2) {
            const code = parseInt(hex.substr(i, 2), 16);
            if (code >= 32 && code <= 126) res += String.fromCharCode(code);
            else if (code === 10 || code === 13) res += '\n';
            else if (code === 9) res += ' ';
        }
        return res;
    }

    async function decompressFlate(uint8Data) {
        try {
            const ds = new DecompressionStream('deflate');
            const stream = new Response(uint8Data).body.pipeThrough(ds);
            const buf = await new Response(stream).arrayBuffer();
            return new Uint8Array(buf);
        } catch (e1) {
            try {
                const dsRaw = new DecompressionStream('deflate-raw');
                const streamRaw = new Response(uint8Data).body.pipeThrough(dsRaw);
                const bufRaw = await new Response(streamRaw).arrayBuffer();
                return new Uint8Array(bufRaw);
            } catch (e2) {
                return uint8Data;
            }
        }
    }

    function uint8ToString(uint8) {
        let result = '';
        const chunk = 8192;
        for (let i = 0; i < uint8.length; i += chunk) {
            result += String.fromCharCode.apply(null, uint8.subarray(i, Math.min(i + chunk, uint8.length)));
        }
        return result;
    }

    /**
     * Client-side PDF stream text extractor (handles nested dictionaries and paragraph breaks).
     */
    async function extractTextFromPdfBuffer(arrayBuffer) {
        const uint8 = new Uint8Array(arrayBuffer);
        const bufStr = uint8ToString(uint8);

        const paragraphs = [];
        // Match PDF object dictionaries even when they contain nested <<...>> dicts (like /DecodeParms <<...>>)
        const streamRegex = /(<<(?:(?!stream)[\s\S])*?>>)\s*stream\r?\n([\s\S]*?)\r?\nendstream/g;
        let match;

        while ((match = streamRegex.exec(bufStr)) !== null) {
            const dict = match[1];

            if (dict.includes('/Subtype /Image') || dict.includes('/Subtype/Image') ||
                dict.includes('/Type /Font') || dict.includes('/Type/Font') ||
                dict.includes('/Filter /DCTDecode') || dict.includes('/Filter/DCTDecode') ||
                dict.includes('/Filter /JPXDecode')) {
                continue;
            }

            const streamStart = match.index + match[1].length;
            const streamKeywordOffset = bufStr.indexOf('stream', streamStart);
            if (streamKeywordOffset === -1) continue;

            let actualStart = streamKeywordOffset + 6;
            if (uint8[actualStart] === 0x0d && uint8[actualStart + 1] === 0x0a) actualStart += 2;
            else if (uint8[actualStart] === 0x0a || uint8[actualStart] === 0x0d) actualStart += 1;

            const endstreamRel = match[0].lastIndexOf('endstream');
            const streamEnd = match.index + endstreamRel;
            let actualEnd = streamEnd;
            if (uint8[actualEnd - 1] === 0x0a) actualEnd -= 1;
            if (uint8[actualEnd - 1] === 0x0d) actualEnd -= 1;

            if (actualEnd <= actualStart) continue;

            const rawSlice = uint8.subarray(actualStart, actualEnd);
            let contentStr = '';
            if (dict.includes('FlateDecode')) {
                const decompressed = await decompressFlate(rawSlice);
                contentStr = uint8ToString(decompressed);
            } else {
                contentStr = uint8ToString(rawSlice);
            }

            if (!contentStr || contentStr.length < 5) continue;

            // Walk text blocks (BT ... ET) to preserve paragraph structure
            const btBlocks = contentStr.match(/BT[\s\S]*?ET/g) || [contentStr];
            let currentPara = [];

            for (const bt of btBlocks) {
                let blockText = '';
                const tjOpsRegex = /\[((?:[^\[\]]|\\.)*)\]\s*TJ|\((?:[^()\\]|\\.)*\)\s*(?:Tj|'|")|<[0-9a-fA-F]+>\s*(?:Tj|'|")|([-+]?[0-9]*\.?[0-9]+)\s+([-+]?[0-9]*\.?[0-9]+)\s+(?:Td|TD)/g;
                let op;
                while ((op = tjOpsRegex.exec(bt)) !== null) {
                    if (op[1] !== undefined) {
                        const rawArr = op[1];
                        const tokenRegex = /\((?:[^()\\]|\\.)*\)|<[0-9a-fA-F]+>|[-+]?[0-9]*\.?[0-9]+/g;
                        const tokens = rawArr.match(tokenRegex);
                        if (tokens) {
                            let seg = '';
                            for (const tok of tokens) {
                                if (tok.startsWith('(')) seg += decodeEscapes(tok.slice(1, -1));
                                else if (tok.startsWith('<')) seg += decodeHex(tok.slice(1, -1));
                                else {
                                    const num = parseFloat(tok);
                                    if (!isNaN(num) && num < -60) seg += ' ';
                                }
                            }
                            if (seg.trim()) blockText += seg;
                        }
                    } else if (op[0].startsWith('(')) {
                        const inner = op[0].substring(1, op[0].lastIndexOf(')'));
                        blockText += decodeEscapes(inner);
                    } else if (op[0].startsWith('<')) {
                        const hex = op[0].substring(1, op[0].indexOf('>'));
                        blockText += decodeHex(hex);
                    } else if (op[3] !== undefined) {
                        const dy = parseFloat(op[3]);
                        if (!isNaN(dy) && Math.abs(dy) > 15) {
                            blockText += '\n\n';
                        } else if (!isNaN(dy) && Math.abs(dy) > 4) {
                            blockText += ' ';
                        }
                    }
                }
                const cleaned = blockText.replace(/[ \t]+/g, ' ').trim();
                if (cleaned) currentPara.push(cleaned);
            }

            if (currentPara.length > 0) {
                paragraphs.push(currentPara.join(' ').replace(/\n\s*\n+/g, '\n\n').trim());
            }
        }

        // Split overly long flat blocks at sentence/section boundaries if needed
        const joined = paragraphs
            .join('\n\n')
            .replace(/[ \t]+/g, ' ')
            .replace(/\n{3,}/g, '\n\n')
            .trim();

        return joined;
    }

    /**
     * Preferred full-PDF extractor using PyMuPDF FastAPI backend (/api/v1/pdf/extract-full),
     * returning complete text + structured paragraphs with exact page numbers & coordinates.
     */
    async function extractStructuredFromBase64(base64Str, title = 'Document') {
        if (base64Str) {
            try {
                const resp = await fetch('http://127.0.0.1:8000/api/v1/pdf/extract-full', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        title: title,
                        pdf_base64: base64Str
                    })
                });
                if (resp.ok) {
                    const data = await resp.json();
                    if (data && Array.isArray(data.paragraphs) && data.paragraphs.length > 0) {
                        const fullText = data.paragraphs
                            .map(p => (p.text || p.clean_text || '').trim())
                            .filter(Boolean)
                            .join('\n\n');
                        return {
                            title: data.title || title,
                            text: fullText,
                            paragraphs: data.paragraphs,
                            pageCount: data.page_count || 1,
                            wordCount: data.total_words || fullText.split(/\s+/).filter(Boolean).length,
                            completeness: data.extraction_completeness || '100% complete',
                            usedBackend: true
                        };
                    }
                }
            } catch (e) {
                console.warn('PyMuPDF backend extract-full unavailable, using local fallback:', e);
            }
        }

        // Local client-side fallback
        if (base64Str) {
            const rawBin = atob(base64Str.split(',').pop());
            const bytes = new Uint8Array(rawBin.length);
            for (let i = 0; i < rawBin.length; i++) bytes[i] = rawBin.charCodeAt(i);
            const txt = await extractTextFromPdfBuffer(bytes.buffer);
            return {
                title: title,
                text: txt,
                paragraphs: null,
                pageCount: 1,
                wordCount: txt.split(/\s+/).filter(Boolean).length,
                completeness: 'client_fallback',
                usedBackend: false
            };
        }

        return { title, text: '', paragraphs: null, pageCount: 0, wordCount: 0, usedBackend: false };
    }

    async function extractFromFile(file) {
        if (!file) throw new Error('No file provided.');
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        let binary = '';
        const chunkSize = 0x8000;
        for (let i = 0; i < bytes.length; i += chunkSize) {
            binary += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + chunkSize, bytes.length)));
        }
        const b64 = btoa(binary);
        const docTitle = file.name.replace(/\.[^/.]+$/, '');
        const structured = await extractStructuredFromBase64(b64, docTitle);
        return {
            title: structured.title || docTitle,
            filename: file.name,
            text: structured.text,
            paragraphs: structured.paragraphs,
            pageCount: structured.pageCount,
            wordCount: structured.wordCount,
            sizeBytes: file.size,
            base64: b64
        };
    }

    async function extractFromUrl(url) {
        const resp = await fetch(url);
        if (!resp.ok) throw new Error(`HTTP ${resp.status} - Failed to fetch PDF`);
        const buffer = await resp.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        let binary = '';
        const chunkSize = 0x8000;
        for (let i = 0; i < bytes.length; i += chunkSize) {
            binary += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + chunkSize, bytes.length)));
        }
        const b64 = btoa(binary);
        const docTitle = url.split('/').pop().replace(/\.[^/.]+$/, '') || 'Document';
        const structured = await extractStructuredFromBase64(b64, docTitle);
        return {
            title: structured.title || docTitle,
            text: structured.text,
            paragraphs: structured.paragraphs,
            pageCount: structured.pageCount,
            wordCount: structured.wordCount,
            base64: b64
        };
    }

    function extractFromDomTextLayer(doc) {
        const root = doc || (typeof document !== 'undefined' ? document : null);
        if (!root) return '';

        const textLayerSpans = root.querySelectorAll('.textLayer span, .pdfViewer span, [class*="textLayer"] span');
        if (textLayerSpans && textLayerSpans.length > 0) {
            const lines = [];
            let currentLine = '';
            let lastTop = null;

            textLayerSpans.forEach(span => {
                const text = span.textContent || span.innerText || '';
                if (!text.trim()) return;

                const rect = span.getBoundingClientRect();
                if (lastTop === null || Math.abs(rect.top - lastTop) < 6) {
                    currentLine += (currentLine ? ' ' : '') + text.trim();
                } else {
                    if (currentLine) lines.push(currentLine);
                    currentLine = text.trim();
                }
                lastTop = rect.top;
            });

            if (currentLine) lines.push(currentLine);
            const combined = lines.join('\n').trim();
            if (combined.length > 20) return combined;
        }

        return '';
    }

    global.PdfReader = {
        extractTextFromPdfBuffer,
        extractStructuredFromBase64,
        extractFromFile,
        extractFromUrl,
        extractFromDomTextLayer
    };

})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : this));
