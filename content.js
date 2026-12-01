/**
 * ResearchWrite AI - Content Script (Autonomous Screen Fetcher)
 * 
 * Deep Overleaf (CodeMirror 6, CodeMirror 5, Ace Editor) & Web LaTeX Scraper.
 */

(function () {
    'use strict';

    // --- Message Listener from Extension Popup/Background ---
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        if (request.action === 'getScreenLatex' || request.action === 'getSelectedText') {
            const data = extractScreenLatex();
            sendResponse(data);
            return true;
        }

        if (request.action === 'replaceSelectedText') {
            const success = replaceScreenLatex(request.replacement);
            sendResponse({ success });
            return true;
        }

        if (request.action === 'highlightParagraphs') {
            const count = applyParagraphHighlights(request.annotations || []);
            sendResponse({ success: true, count });
            return true;
        }

        if (request.action === 'toggleHighlights') {
            const enabled = toggleHighlights(request.enable);
            sendResponse({ success: true, enabled });
            return true;
        }

        if (request.action === 'scrollToParagraph') {
            const found = scrollToParagraph(request.paragraphId);
            sendResponse({ success: found });
            return true;
        }
    });

    /**
     * Extracts LaTeX directly from Overleaf or any active screen.
     */
    function extractScreenLatex() {
        let text = '';
        let isSelection = false;
        let source = 'none';

        // 1. Intentional user selection (must be substantial section, >= 120 chars)
        if (window.getSelection) {
            const sel = window.getSelection().toString();
            if (sel && sel.trim().length >= 120) {
                return {
                    latexText: sel.trim(),
                    isSelection: true,
                    source: 'user_selection',
                    docTitle: document.title
                };
            }
        }

        // 2. Academic Article Containers (arXiv HTML, Nature, Science, IEEE, PubMed, ScienceDirect)
        // Extract complete manuscript text at once without disturbing scroll
        const articleRoot = document.querySelector('article, main, [role="main"], .ltx_document, .c-article-body, #content, #main-content, .paper-container');
        if (articleRoot) {
            const elements = articleRoot.querySelectorAll('h1, h2, h3, h4, h5, p, .ltx_para, .abstract, [class*="abstract"]');
            if (elements && elements.length > 2) {
                const collected = [];
                elements.forEach(el => {
                    if (el.closest('nav, header, footer, aside, .sidebar, .menu, .advertisement, [role="navigation"]')) {
                        return;
                    }
                    const t = (el.innerText || el.textContent || '').trim();
                    if (t.length > 20) {
                        collected.push(t);
                    }
                });
                const combined = collected.join('\n\n').trim();
                if (combined.length > 80) {
                    return {
                        latexText: combined,
                        isSelection: false,
                        source: 'academic_article_tree',
                        docTitle: document.title
                    };
                }
            }
        }

        // 3. Generic pre/code blocks containing full LaTeX documents
        const preElements = document.querySelectorAll('pre, code');
        for (const el of preElements) {
            const content = (el.innerText || el.textContent || '').trim();
            if (content.length > 100 && (content.includes('\\documentclass') || content.includes('\\begin{document}') || content.includes('\\section'))) {
                return {
                    latexText: content,
                    isSelection: false,
                    source: 'pre_code_document',
                    docTitle: document.title
                };
            }
        }

        // 4. Overleaf / Editor container full innerText (fallback only if substantial)
        const cmContent = document.querySelector('.cm-content, [contenteditable="true"].cm-editor');
        if (cmContent) {
            const raw = (cmContent.innerText || cmContent.textContent || '').trim();
            if (raw.length > 80) {
                return {
                    latexText: raw,
                    isSelection: false,
                    source: 'overleaf_cm_content',
                    docTitle: document.title
                };
            }
        }

        // 5. Standard Textarea or Input
        const active = document.activeElement;
        if (active && (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT')) {
            const sStart = active.selectionStart;
            const sEnd = active.selectionEnd;
            if (sStart !== undefined && sEnd !== undefined && sStart !== sEnd) {
                text = active.value.substring(sStart, sEnd);
                isSelection = true;
            } else {
                text = active.value;
            }
            if (text && text.trim().length > 10) {
                return {
                    latexText: text.trim(),
                    isSelection,
                    source: 'textarea',
                    docTitle: document.title
                };
            }
        }

        // 6. General Page Paragraphs Fallback (full document tree)
        const bodyParas = document.querySelectorAll('body p');
        if (bodyParas && bodyParas.length > 2) {
            const seen = new Set();
            const collected = [];
            bodyParas.forEach(p => {
                if (p.closest('nav, header, footer, aside, .sidebar, .menu, .advertisement, [role="navigation"]')) return;
                const t = (p.innerText || p.textContent || '').trim();
                if (t.length > 25 && !seen.has(t)) {
                    seen.add(t);
                    collected.push(t);
                }
            });
            const combined = collected.join('\n\n');
            if (combined.length > 50) {
                return {
                    latexText: combined,
                    isSelection: false,
                    source: 'page_body_paragraphs',
                    docTitle: document.title
                };
            }
        }

        return {
            latexText: '',
            isSelection: false,
            source: 'none',
            docTitle: document.title
        };
    }

    /**
     * Replaces the screen LaTeX code / selection in Overleaf.
     */
    function replaceScreenLatex(replacementText) {
        if (!replacementText) return false;

        // Try execCommand insertText (works seamlessly with Overleaf CodeMirror & Ace)
        try {
            const success = document.execCommand('insertText', false, replacementText);
            if (success) return true;
        } catch (e) { }

        // Fallback for textarea
        const active = document.activeElement;
        if (active && (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT')) {
            const start = active.selectionStart;
            const end = active.selectionEnd;
            if (start !== undefined && end !== undefined) {
                active.setRangeText(replacementText, start, end, 'end');
                active.dispatchEvent(new Event('input', { bubbles: true }));
                return true;
            }
        }

        return false;
    }

    // --- IN-PAGE HIGHLIGHTING SYSTEM (Red, Yellow, Green) ---
    let activeHighlightsVisible = true;

    function applyParagraphHighlights(annotations) {
        if (!annotations || annotations.length === 0) return 0;
        let count = 0;

        // Target all visible paragraphs and article blocks on the page
        const paras = document.querySelectorAll('article p, main p, .ltx_para, .c-article-body p, body p');
        const parasArray = Array.from(paras);

        annotations.forEach(ann => {
            const pid = ann.paragraph_id || ann.id;
            const cat = (ann.category || 'human_like').toLowerCase();
            const color = ann.color || (cat === 'strong_ai' ? 'red' : cat === 'mixed_uncertain' ? 'yellow' : 'green');
            const targetText = (ann.original_text || ann.text || '').trim();

            if (!targetText || targetText.length < 15) return;
            const snippet = targetText.substring(0, 45).toLowerCase();

            // Find matching DOM paragraph
            for (let i = 0; i < parasArray.length; i++) {
                const el = parasArray[i];
                const elText = (el.innerText || el.textContent || '').trim().toLowerCase();
                if (elText.includes(snippet)) {
                    el.setAttribute('data-research-pid', pid);
                    el.classList.add('research-ai-highlight', `research-hl-${color}`);
                    el.setAttribute('title', `Research AI Assistant: ${ann.explanation || cat}`);
                    count++;
                    break;
                }
            }
        });

        return count;
    }

    function toggleHighlights(enable) {
        activeHighlightsVisible = (enable !== undefined) ? enable : !activeHighlightsVisible;
        const highlighted = document.querySelectorAll('.research-ai-highlight');
        highlighted.forEach(el => {
            if (activeHighlightsVisible) {
                el.classList.remove('research-hl-hidden');
            } else {
                el.classList.add('research-hl-hidden');
            }
        });
        return activeHighlightsVisible;
    }

    function scrollToParagraph(pid) {
        if (!pid) return false;
        const el = document.querySelector(`[data-research-pid="${pid}"]`);
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.style.outline = '2px solid #3b82f6';
            el.style.transition = 'outline 0.3s ease';
            setTimeout(() => { el.style.outline = ''; }, 2200);
            return true;
        }
        return false;
    }

})();
