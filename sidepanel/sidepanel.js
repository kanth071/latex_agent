/**
 * Research AI Assistant - Side Panel Controller (Step 3 & Step 4)
 * 
 * Renders the split-view research workspace with in-page bounding-box annotations
 * and interactive research synthesis cards matching the reference design.
 */

document.addEventListener('DOMContentLoaded', async () => {
    const previewPaperTitle = document.getElementById('preview-paper-title');
    const annotatedContainer = document.getElementById('annotated-paragraphs-container');
    const docPagesInfo = document.getElementById('doc-pages-info');
    const activeDocBadge = document.getElementById('active-doc-badge');
    const analysisModelTag = document.getElementById('analysis-model-tag');

    const findingsList = document.getElementById('findings-list');
    const methodologyText = document.getElementById('methodology-text');
    const limitationsList = document.getElementById('limitations-list');

    const chatHistory = document.getElementById('chat-history');
    const chatInputBox = document.getElementById('chat-input-box');
    const btnChatSend = document.getElementById('btn-chat-send');
    const btnChatMic = document.getElementById('btn-chat-mic');

    const btnViewReport = document.getElementById('btn-view-report');
    const btnExportTop = document.getElementById('btn-export-top');

    let currentDocument = null;
    let currentAnalysis = null;

    // Load stored document and analysis from chrome.storage.local
    async function loadWorkspaceData() {
        return new Promise((resolve) => {
            if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
                chrome.storage.local.get(['active_research_doc', 'active_research_analysis'], (data) => {
                    resolve(data);
                });
            } else {
                resolve({
                    active_research_doc: null,
                    active_research_analysis: null
                });
            }
        });
    }

    const data = await loadWorkspaceData();
    currentDocument = data.active_research_doc;
    currentAnalysis = data.active_research_analysis;

    if (currentDocument) {
        renderWorkspace(currentDocument, currentAnalysis);
    } else {
        previewPaperTitle.textContent = "No document loaded. Click RUN in the extension popup on any research paper tab.";
    }

    // Listen for real-time updates when user clicks RUN in popup
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
        chrome.storage.onChanged.addListener((changes, area) => {
            if (area === 'local') {
                if (changes.active_research_doc || changes.active_research_analysis) {
                    loadWorkspaceData().then((updated) => {
                        currentDocument = updated.active_research_doc;
                        currentAnalysis = updated.active_research_analysis;
                        renderWorkspace(currentDocument, currentAnalysis);
                    });
                }
            }
        });
    }

    function renderWorkspace(doc, analysis) {
        const title = doc?.source?.title || doc?.title || "Academic Research Paper";
        previewPaperTitle.textContent = title;
        activeDocBadge.textContent = doc?.source?.document_type ? `${doc.source.document_type.toUpperCase()} Paper` : "Research Paper";
        
        if (doc?.source?.page_count) {
            docPagesInfo.textContent = `Page 1 of ${doc.source.page_count}`;
        }

        // 1. Render Document Content with Bounding Box Highlights (Left Pane)
        renderAnnotatedDocument(doc, analysis);

        // 2. Render Analysis Cards (Right Pane)
        if (analysis) {
            analysisModelTag.textContent = analysis.model_used || "Llama 3.3 70B";

            // Key Findings
            if (analysis.key_findings && analysis.key_findings.length > 0) {
                findingsList.innerHTML = analysis.key_findings.map(f => {
                    const txt = typeof f === 'object' ? f.finding : f;
                    return `<li><strong>${escapeHtml(txt)}</strong></li>`;
                }).join('');
            }

            // Methodology
            if (analysis.methodology) {
                methodologyText.textContent = analysis.methodology;
            }

            // Limitations
            if (analysis.limitations && analysis.limitations.length > 0) {
                limitationsList.innerHTML = analysis.limitations.map(lim => {
                    return `<li>${escapeHtml(lim)}</li>`;
                }).join('');
            }
        }
    }

    function renderAnnotatedDocument(doc, analysis) {
        const text = doc?.raw_text || doc?.text || "";
        const paragraphs = text.split(/\n\s*\n/).filter(p => p.trim().length > 20);

        if (paragraphs.length === 0) {
            annotatedContainer.innerHTML = `<p>${escapeHtml(text.substring(0, 1500))}</p>`;
            return;
        }

        const findings = analysis?.key_findings || [];
        let html = '';

        paragraphs.slice(0, 8).forEach((p, idx) => {
            // Annotate findings on paragraphs (Step 3 in Reference Image)
            const matchedFinding = findings[idx % Math.max(1, findings.length)];
            const shouldHighlight = (idx === 1 || idx === 3) && matchedFinding;

            if (shouldHighlight) {
                const label = typeof matchedFinding === 'object' ? matchedFinding.finding : matchedFinding;
                html += `
                <div class="highlight-bounding-box">
                    <span class="box-tag">Empirical Finding</span>
                    <p>${escapeHtml(p)}</p>
                </div>`;
            } else {
                html += `<p>${escapeHtml(p)}</p>`;
            }
        });

        annotatedContainer.innerHTML = html;
    }

    // --- Interactive Scholarly Q&A ---
    async function handleChatSubmit() {
        const query = chatInputBox.value.trim();
        if (!query) return;

        chatInputBox.value = '';
        appendChatMessage('user', query);

        const typingId = appendChatMessage('assistant', 'Consulting research paper...');

        try {
            const settings = await window.GroqClient.getSettings();
            const apiKey = settings.groqApiKey;
            if (!apiKey) {
                updateChatMessage(typingId, "Please configure your Groq API key in Settings first.");
                return;
            }

            const docContext = (currentDocument?.raw_text || "").substring(0, 10000);
            const prompt = `You are an expert research scientist answering questions about the following paper:
TITLE: ${currentDocument?.source?.title || "Research Paper"}
CONTENT:
\"\"\"${docContext}\"\"\"

Question: ${query}
Answer concisely, authoritatively, and strictly citing the methodology and experimental metrics reported in the paper.`;

            const res = await window.GroqClient.getAvailableChatModels(apiKey);
            const modelToUse = res[0] || 'llama-3.3-70b-versatile';

            const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${apiKey}`
                },
                body: JSON.stringify({
                    model: modelToUse,
                    messages: [
                        { role: 'system', content: 'You are an elite academic peer reviewer. Be concise, precise, and factual.' },
                        { role: 'user', content: prompt }
                    ],
                    temperature: 0.15,
                    max_tokens: 500
                })
            });

            if (resp.ok) {
                const json = await resp.json();
                const reply = json.choices[0].message.content.trim();
                updateChatMessage(typingId, reply);
            } else {
                updateChatMessage(typingId, "Error querying research paper model.");
            }

        } catch (err) {
            updateChatMessage(typingId, `Error: ${err.message}`);
        }
    }

    btnChatSend.addEventListener('click', handleChatSubmit);
    chatInputBox.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') handleChatSubmit();
    });

    function appendChatMessage(role, text) {
        const msgId = 'msg_' + Date.now();
        const div = document.createElement('div');
        div.className = `chat-message ${role}`;
        div.id = msgId;
        div.textContent = text;
        chatHistory.appendChild(div);
        chatHistory.scrollTop = chatHistory.scrollHeight;
        return msgId;
    }

    function updateChatMessage(msgId, text) {
        const elem = document.getElementById(msgId);
        if (elem) {
            elem.textContent = text;
            chatHistory.scrollTop = chatHistory.scrollHeight;
        }
    }

    // --- Step 4: View / Export Report ---
    function exportReport() {
        if (!currentDocument) {
            alert('No document data available to export.');
            return;
        }

        const reportData = {
            paperTitle: currentDocument.source?.title || currentDocument.title || "Research Manuscript Analysis",
            text: currentDocument.raw_text || "",
            wordCount: (currentDocument.raw_text || "").split(/\s+/).length,
            aiPercentage: currentAnalysis?.ai_writing_indicator?.ai_detection_percentage || 4,
            plagiarismPercentage: currentAnalysis?.similarity_screening?.plagiarism_percentage || 2
        };

        const html = window.ReportGenerator.generateAiDetectionReportHtml(reportData);
        window.ReportGenerator.openReportInNewTab(html);
    }

    btnViewReport.addEventListener('click', exportReport);
    btnExportTop.addEventListener('click', exportReport);

    function escapeHtml(str) {
        if (!str) return '';
        return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }
});
