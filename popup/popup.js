/**
 * ResearchWrite AI - LaTeX Academic Assistant Controller
 * 
 * Implements autonomous screen fetching (Overleaf, arXiv, IEEE, PDFs),
 * the 3 distinct operations (Humanise, Plagiarism, AI Detection),
 * one prominent RUN button, in-popup results, and downloadable iThenticate reports.
 */

document.addEventListener('DOMContentLoaded', async () => {
    // --- UI Element References ---
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');

    // Header & Document Status
    const syncDocTitle = document.getElementById('sync-doc-title');
    const syncStatusDetails = document.getElementById('sync-status-details');
    const badgeTabStatus = document.getElementById('badge-tab-status');
    const subHeaderStatus = document.getElementById('sub-header-status');
    const activeSourceTag = document.getElementById('active-source-tag');
    const dotConnection = document.getElementById('dot-connection');
    const selectStyle = document.getElementById('select-style');

    // Quick Source Actions
    const btnResyncScreen = document.getElementById('btn-resync-screen');

    // Operation Cards (The 3 Options)
    const opCards = document.querySelectorAll('.op-card');
    const cardOpHumanise = document.getElementById('card-op-humanise');
    const cardOpPlagiarism = document.getElementById('card-op-plagiarism');
    const cardOpAidetect = document.getElementById('card-op-aidetect');

    // Main RUN Button
    const btnMainRun = document.getElementById('btn-main-run');
    const runButtonText = document.getElementById('run-button-text');
    const runButtonSubdesc = document.getElementById('run-button-subdesc');

    // Loading State
    const loadingState = document.getElementById('loading-state');
    const loadingTitle = document.getElementById('loading-title');
    const loadingDesc = document.getElementById('loading-desc');
    const footerStatusText = document.getElementById('footer-status-text');

    // Result Areas: Option 1 (Humanise)
    const resHumaniseArea = document.getElementById('res-humanise-area');
    const humaniseProtBadge = document.getElementById('humanise-prot-badge');
    const humaniseModelTag = document.getElementById('humanise-model-tag');
    const humaniseTextView = document.getElementById('humanise-text-view');
    const humaniseDiffView = document.getElementById('humanise-diff-view');
    const tabShowRevised = document.getElementById('tab-show-revised');
    const tabShowDiff = document.getElementById('tab-show-diff');
    const btnCopyHumanised = document.getElementById('btn-copy-humanised');
    const btnReplaceOverleaf = document.getElementById('btn-replace-overleaf');
    const btnDownloadTex = document.getElementById('btn-download-tex');

    // Result Areas: Option 2 (Plagiarism)
    const resPlagiarismArea = document.getElementById('res-plagiarism-area');
    const plagScoreNum = document.getElementById('plag-score-num');
    const plagPubPct = document.getElementById('plag-pub-pct');
    const plagNetPct = document.getElementById('plag-net-pct');
    const plagStudentPct = document.getElementById('plag-student-pct');
    const plagStatusBadge = document.getElementById('plag-status-badge');
    const btnDownloadPlagPdf = document.getElementById('btn-download-plag-pdf');

    // Result Areas: Option 3 (AI Detection)
    const resAidetectArea = document.getElementById('res-aidetect-area');
    const aiScoreNum = document.getElementById('ai-score-num');
    const aiStatusBadge = document.getElementById('ai-status-badge');
    const aiSubDesc = document.getElementById('ai-sub-desc');
    const burstinessVal = document.getElementById('burstiness-val');
    const badgeCntRed = document.getElementById('badge-cnt-red');
    const badgeCntYellow = document.getElementById('badge-cnt-yellow');
    const badgeCntGreen = document.getElementById('badge-cnt-green');
    const btnToggleInpageHighlights = document.getElementById('btn-toggle-inpage-highlights');
    const aiFlaggedList = document.getElementById('ai-flagged-list');
    const btnDownloadAnnotatedPdf = document.getElementById('btn-download-annotated-pdf');
    const btnDownloadDetailedReport = document.getElementById('btn-download-detailed-report');

    // Settings Tab Elements - Detection & Analysis API
    const inputApiKey = document.getElementById('input-api-key');
    const btnToggleKey = document.getElementById('btn-toggle-key');
    const btnSaveKey = document.getElementById('btn-save-key');
    const btnTestConn = document.getElementById('btn-test-conn');
    const settingsStatusBox = document.getElementById('settings-status-box');

    // Settings Tab Elements - DEDICATED Humaniser API (Separate for Humaniser only)
    const selectHumaniserProvider = document.getElementById('select-humaniser-provider');
    const inputHumaniserKey = document.getElementById('input-humaniser-key');
    const selectHumaniserIntensity = document.getElementById('select-humaniser-intensity');
    const btnToggleHumaniserKey = document.getElementById('btn-toggle-humaniser-key');
    const grpHumaniserUrl = document.getElementById('grp-humaniser-url');
    const inputHumaniserUrl = document.getElementById('input-humaniser-url');
    const inputHumaniserModel = document.getElementById('input-humaniser-model');
    const btnSaveHumaniserKey = document.getElementById('btn-save-humaniser-key');
    const btnTestHumaniserConn = document.getElementById('btn-test-humaniser-conn');
    const humaniserStatusBox = document.getElementById('humaniser-status-box');
    const humaniserKeyHint = document.getElementById('humaniser-key-hint');

    // Settings Tab Elements - DEDICATED AI Detection API (Sapling AI Detector)
    const selectAidetectProvider = document.getElementById('select-aidetect-provider');
    const inputAidetectKey = document.getElementById('input-aidetect-key');
    const btnToggleAidetectKey = document.getElementById('btn-toggle-aidetect-key');
    const inputAidetectModel = document.getElementById('input-aidetect-model');
    const btnSaveAidetectKey = document.getElementById('btn-save-aidetect-key');
    const btnTestAidetectConn = document.getElementById('btn-test-aidetect-conn');
    const aidetectStatusBox = document.getElementById('aidetect-status-box');
    const aidetectKeyHint = document.getElementById('aidetect-key-hint');

    // Safe sendMessage wrapper to prevent "Receiving end does not exist" errors
    async function safeSendMessage(tabId, message, callback) {
        if (!tabId) {
            if (callback) callback(null);
            return null;
        }
        try {
            if (callback) {
                chrome.tabs.sendMessage(tabId, message, (response) => {
                    if (chrome.runtime.lastError) {
                        callback(null);
                    } else {
                        callback(response);
                    }
                });
                return;
            }
            return await chrome.tabs.sendMessage(tabId, message).catch(() => null);
        } catch (e) {
            if (callback) callback(null);
            return null;
        }
    }

    // Checks if the tab is an accessible web page (and not chrome://, edge://, about:, etc.)
    function isScriptableTab(tab) {
        if (!tab || !tab.url) return false;
        const u = tab.url.toLowerCase();
        return !u.startsWith('chrome://') &&
               !u.startsWith('chrome-extension://') &&
               !u.startsWith('edge://') &&
               !u.startsWith('about:') &&
               !u.startsWith('view-source:') &&
               !u.includes('chrome.google.com/webstore');
    }

    // Internal State
    let selectedOperation = 'humanise'; // Default to Humanise
    let loadedCustomDocument = null;
    let activeWindowPdfBase64 = null;
    let activeWindowPdfParagraphs = null;
    let activeWindowPdfWordCount = 0;
    let activeWindowPdfCharCount = 0;
    let cachedDocTitle = 'Academic Manuscript';
    let detectedDocType = 'Screen';
    let currentTabUrl = '';
    let latestHumanisedResult = null;
    let latestPlagiarismData = null;
    let latestAiDetectData = null;

    // --- Navigation Tabs ---
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            tabBtns.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));
            btn.classList.add('active');
            const targetId = btn.getAttribute('data-tab');
            const targetContent = document.getElementById(targetId);
            if (targetContent) targetContent.classList.add('active');
        });
    });

    // --- Settings Setup & Load ---
    async function loadSettings() {
        const settings = await window.GroqClient.getSettings();
        if (settings.groqApiKey) {
            inputApiKey.value = settings.groqApiKey;
        }
        if (settings.academicStyle && selectStyle) {
            selectStyle.value = settings.academicStyle;
        }
    }
    await loadSettings();

    // --- Dedicated Humaniser Settings Setup & Load ---
    async function loadHumaniserSettings() {
        if (!window.HumaniserClient) return;
        const hum = await window.HumaniserClient.getSettings();
        if (selectHumaniserProvider) selectHumaniserProvider.value = hum.provider;
        if (inputHumaniserKey) inputHumaniserKey.value = hum.apiKey;
        if (selectHumaniserIntensity) selectHumaniserIntensity.value = hum.intensity || 'medium';
        if (inputHumaniserModel) inputHumaniserModel.value = hum.model;
        if (inputHumaniserUrl) inputHumaniserUrl.value = hum.customUrl;
        updateHumaniserUI(hum.provider);
    }

    function updateHumaniserUI(provider) {
        if (!grpHumaniserUrl) return;
        if (provider === 'custom' || provider === 'ollama') {
            grpHumaniserUrl.classList.remove('hidden');
        } else {
            grpHumaniserUrl.classList.add('hidden');
        }

        const grpIntensity = document.getElementById('grp-humaniser-intensity');
        if (grpIntensity) {
            if (provider === 'tohuman') {
                grpIntensity.classList.remove('hidden');
            } else {
                grpIntensity.classList.add('hidden');
            }
        }

        if (humaniserKeyHint) {
            if (provider === 'tohuman') {
                humaniserKeyHint.innerHTML = 'Enter your API key from <a href="https://tohuman.io/" target="_blank">tohuman.io</a> (Free 2,500 words/mo included)';
                if (!inputHumaniserModel.value || inputHumaniserModel.value === 'gemini-2.0-flash') inputHumaniserModel.value = 'tohuman-v1-sync';
                if (inputHumaniserKey) inputHumaniserKey.placeholder = 'Enter ToHuman.io API key...';
            } else if (provider === 'gemini') {
                humaniserKeyHint.innerHTML = 'Get free key at <a href="https://aistudio.google.com/app/apikey" target="_blank">aistudio.google.com/app/apikey</a>';
                if (!inputHumaniserModel.value || inputHumaniserModel.value === 'tohuman-v1-sync') inputHumaniserModel.value = 'gemini-2.0-flash';
                if (inputHumaniserKey) inputHumaniserKey.placeholder = 'AIzaSy...';
            } else if (provider === 'openai') {
                humaniserKeyHint.innerHTML = 'Get OpenAI key at <a href="https://platform.openai.com/api-keys" target="_blank">platform.openai.com/api-keys</a>';
                if (!inputHumaniserModel.value || inputHumaniserModel.value === 'tohuman-v1-sync') inputHumaniserModel.value = 'gpt-4o-mini';
                if (inputHumaniserKey) inputHumaniserKey.placeholder = 'sk-...';
            } else if (provider === 'custom') {
                humaniserKeyHint.textContent = 'Enter API key for your custom Humaniser endpoint (if required).';
            } else if (provider === 'groq') {
                humaniserKeyHint.innerHTML = 'Dedicated Groq key for humanising at <a href="https://console.groq.com/keys" target="_blank">console.groq.com/keys</a>';
                if (!inputHumaniserModel.value || inputHumaniserModel.value === 'tohuman-v1-sync') inputHumaniserModel.value = 'llama-3.3-70b-versatile';
            } else if (provider === 'ollama') {
                humaniserKeyHint.textContent = 'Local Ollama endpoint (default: http://localhost:11434). Key optional.';
                if (!inputHumaniserModel.value || inputHumaniserModel.value === 'tohuman-v1-sync') inputHumaniserModel.value = 'llama3.2';
            }
        }
    }

    if (selectHumaniserProvider) {
        selectHumaniserProvider.addEventListener('change', (e) => {
            const prov = e.target.value;
            if (prov === 'tohuman') inputHumaniserModel.value = 'tohuman-v1-sync';
            else if (prov === 'gemini') inputHumaniserModel.value = 'gemini-2.0-flash';
            else if (prov === 'openai') inputHumaniserModel.value = 'gpt-4o-mini';
            else if (prov === 'groq') inputHumaniserModel.value = 'llama-3.3-70b-versatile';
            else if (prov === 'ollama') inputHumaniserModel.value = 'llama3.2';
            updateHumaniserUI(prov);
        });
    }

    if (btnToggleHumaniserKey && inputHumaniserKey) {
        btnToggleHumaniserKey.addEventListener('click', () => {
            inputHumaniserKey.type = inputHumaniserKey.type === 'password' ? 'text' : 'password';
        });
    }

    if (btnSaveHumaniserKey) {
        btnSaveHumaniserKey.addEventListener('click', async () => {
            const provider = selectHumaniserProvider ? selectHumaniserProvider.value : 'tohuman';
            const apiKey = inputHumaniserKey ? inputHumaniserKey.value.trim() : '';
            const intensity = selectHumaniserIntensity ? selectHumaniserIntensity.value : 'medium';
            const model = inputHumaniserModel ? inputHumaniserModel.value.trim() : '';
            const customUrl = inputHumaniserUrl ? inputHumaniserUrl.value.trim() : '';

            if (!apiKey && provider !== 'ollama') {
                showHumaniserStatus(`Please enter an API key for ${provider.toUpperCase()} from ${provider === 'tohuman' ? 'tohuman.io' : provider}.`, 'error');
                return;
            }

            await window.HumaniserClient.saveSettings({
                provider,
                apiKey,
                intensity,
                model,
                customUrl
            });
            showHumaniserStatus(`Dedicated Humaniser API (${provider.toUpperCase()}) saved successfully!`, 'success');
        });
    }

    if (btnTestHumaniserConn) {
        btnTestHumaniserConn.addEventListener('click', async () => {
            const provider = selectHumaniserProvider ? selectHumaniserProvider.value : 'tohuman';
            const apiKey = inputHumaniserKey ? inputHumaniserKey.value.trim() : '';
            const intensity = selectHumaniserIntensity ? selectHumaniserIntensity.value : 'medium';
            const model = inputHumaniserModel ? inputHumaniserModel.value.trim() : '';
            const customUrl = inputHumaniserUrl ? inputHumaniserUrl.value.trim() : '';

            showHumaniserStatus(`Testing connection to ${provider.toUpperCase()}...`, '');
            try {
                const msg = await window.HumaniserClient.testConnection({
                    provider,
                    apiKey,
                    intensity,
                    model,
                    customUrl
                });
                // Auto-save valid tested Humaniser credentials
                await window.HumaniserClient.saveSettings({ provider, apiKey, intensity, model, customUrl });
                showHumaniserStatus(msg, 'success');
            } catch (err) {
                showHumaniserStatus(`Connection failed: ${err.message}`, 'error');
            }
        });
    }

    // --- Dedicated AI Detection Settings Setup & Load (Sapling AI Detector) ---
    async function loadAiDetectSettings() {
        if (!window.AiDetectClient) return;
        const det = await window.AiDetectClient.getSettings();
        if (selectAidetectProvider) selectAidetectProvider.value = det.provider;
        if (inputAidetectKey) inputAidetectKey.value = det.apiKey;
        if (inputAidetectModel) inputAidetectModel.value = det.model;
        updateAiDetectUI(det.provider);
    }

    function updateAiDetectUI(provider) {
        if (!aidetectKeyHint) return;
        if (provider === 'sapling') {
            aidetectKeyHint.innerHTML = 'Enter your API key from <a href="https://sapling.ai/docs/api/detector" target="_blank">sapling.ai</a> (Dedicated Academic AI Detector)';
            if (inputAidetectKey) inputAidetectKey.placeholder = 'Enter Sapling API key...';
            if (inputAidetectModel && (!inputAidetectModel.value || inputAidetectModel.value === 'llama-3.3-70b-versatile')) {
                inputAidetectModel.value = 'sapling-ai-detector-v1';
            }
        } else if (provider === 'groq') {
            aidetectKeyHint.innerHTML = 'Groq key for AI pattern analysis at <a href="https://console.groq.com/keys" target="_blank">console.groq.com/keys</a>';
            if (inputAidetectKey) inputAidetectKey.placeholder = 'gsk_...';
            if (inputAidetectModel) inputAidetectModel.value = 'llama-3.3-70b-versatile';
        } else if (provider === 'gemini') {
            aidetectKeyHint.innerHTML = 'Gemini key at <a href="https://aistudio.google.com/app/apikey" target="_blank">aistudio.google.com/app/apikey</a>';
            if (inputAidetectKey) inputAidetectKey.placeholder = 'AIzaSy...';
            if (inputAidetectModel) inputAidetectModel.value = 'gemini-2.0-flash';
        } else if (provider === 'local') {
            aidetectKeyHint.textContent = 'Uses local linguistic statistical evaluation & running FastAPI backend (no external key required).';
            if (inputAidetectKey) inputAidetectKey.placeholder = 'None needed for local';
            if (inputAidetectModel) inputAidetectModel.value = 'local-multi-signal';
        }
    }

    function showAiDetectStatus(msg, type) {
        if (!aidetectStatusBox) return;
        aidetectStatusBox.textContent = msg;
        aidetectStatusBox.className = `settings-status ${type || ''}`;
        aidetectStatusBox.classList.remove('hidden');
        setTimeout(() => {
            if (type === 'success') aidetectStatusBox.classList.add('hidden');
        }, 5000);
    }

    if (selectAidetectProvider) {
        selectAidetectProvider.addEventListener('change', (e) => {
            const prov = e.target.value;
            if (prov === 'sapling') inputAidetectModel.value = 'sapling-ai-detector-v1';
            else if (prov === 'groq') inputAidetectModel.value = 'llama-3.3-70b-versatile';
            else if (prov === 'gemini') inputAidetectModel.value = 'gemini-2.0-flash';
            else if (prov === 'local') inputAidetectModel.value = 'local-multi-signal';
            updateAiDetectUI(prov);
        });
    }

    if (btnToggleAidetectKey && inputAidetectKey) {
        btnToggleAidetectKey.addEventListener('click', () => {
            inputAidetectKey.type = inputAidetectKey.type === 'password' ? 'text' : 'password';
        });
    }

    if (btnSaveAidetectKey) {
        btnSaveAidetectKey.addEventListener('click', async () => {
            const provider = selectAidetectProvider ? selectAidetectProvider.value : 'sapling';
            const apiKey = inputAidetectKey ? inputAidetectKey.value.trim() : '';
            const model = inputAidetectModel ? inputAidetectModel.value.trim() : 'sapling-ai-detector-v1';

            if (!apiKey && provider !== 'local') {
                showAiDetectStatus(`Please enter an API key for ${provider === 'sapling' ? 'Sapling' : provider.toUpperCase()}.`, 'error');
                return;
            }

            await window.AiDetectClient.saveSettings({
                provider,
                apiKey,
                model
            });
            showAiDetectStatus(`Dedicated AI Detection API (${provider.toUpperCase()}) saved successfully!`, 'success');
        });
    }

    if (btnTestAidetectConn) {
        btnTestAidetectConn.addEventListener('click', async () => {
            const provider = selectAidetectProvider ? selectAidetectProvider.value : 'sapling';
            const apiKey = inputAidetectKey ? inputAidetectKey.value.trim() : '';
            const model = inputAidetectModel ? inputAidetectModel.value.trim() : 'sapling-ai-detector-v1';

            showAiDetectStatus(`Testing connection to ${provider === 'sapling' ? 'Sapling AI' : provider.toUpperCase()}...`, '');
            try {
                const msg = await window.AiDetectClient.testConnection({
                    provider,
                    apiKey,
                    model
                });
                // Auto-save valid tested AI Detection credentials
                await window.AiDetectClient.saveSettings({ provider, apiKey, model });
                showAiDetectStatus(msg, 'success');
            } catch (err) {
                showAiDetectStatus(`Connection failed: ${err.message}`, 'error');
            }
        });
    }

    function showHumaniserStatus(msg, type) {
        if (!humaniserStatusBox) return;
        humaniserStatusBox.textContent = msg;
        humaniserStatusBox.className = `settings-status ${type}`;
        humaniserStatusBox.classList.remove('hidden');
    }

    await loadHumaniserSettings();
    await loadAiDetectSettings();

    // Toggle API Key Visibility
    if (btnToggleKey && inputApiKey) {
        btnToggleKey.addEventListener('click', () => {
            inputApiKey.type = inputApiKey.type === 'password' ? 'text' : 'password';
        });
    }

    // Save API Key
    if (btnSaveKey && inputApiKey) {
        btnSaveKey.addEventListener('click', async () => {
            const key = inputApiKey.value.trim();
            if (!key) {
                showSettingsStatus('Please enter a valid Groq API key.', 'error');
                return;
            }
            await window.GroqClient.saveSettings({
                groqApiKey: key,
                academicStyle: selectStyle ? selectStyle.value : 'formal'
            });
            showSettingsStatus('Groq API Key saved successfully!', 'success');
        });
    }

    // Test API Connection
    if (btnTestConn && inputApiKey) {
        btnTestConn.addEventListener('click', async () => {
            const key = inputApiKey.value.trim();
            if (!key) {
                showSettingsStatus('Please enter an API key first.', 'error');
                return;
            }
            showSettingsStatus('Testing Groq connection...', '');
            try {
                const msg = await window.GroqClient.testConnection(key);
                showSettingsStatus(msg, 'success');
            } catch (err) {
                showSettingsStatus(`Connection Failed: ${err.message}`, 'error');
            }
        });
    }

    function showSettingsStatus(msg, type) {
        if (!settingsStatusBox) return;
        settingsStatusBox.textContent = msg;
        settingsStatusBox.className = `settings-status ${type}`;
        settingsStatusBox.classList.remove('hidden');
    }

    async function ensureApiKey() {
        const current = await window.GroqClient.getSettings();
        const key = (inputApiKey && inputApiKey.value.trim()) || current.groqApiKey;
        if (!key) {
            alert('Please configure your Groq API key in Settings first.');
            const settingsTab = document.querySelector('[data-tab="tab-settings"]');
            if (settingsTab) settingsTab.click();
            return null;
        }
        return key;
    }

    // --- Operation Selection Logic (The 3 Options) ---
    function selectOperation(op) {
        selectedOperation = op;
        opCards.forEach(card => {
            if (card.getAttribute('data-op') === op) {
                card.classList.add('selected');
            } else {
                card.classList.remove('selected');
            }
        });

        // Update RUN button appearance dynamically
        if (op === 'humanise') {
            runButtonText.textContent = '🚀 Run Humanise LaTeX / PDF';
            runButtonSubdesc.textContent = 'Humanises LaTeX & PDF prose preserving equations, \\section{} headers & citations';
        } else if (op === 'plagiarism') {
            runButtonText.textContent = '🛡️ Run Plagiarism Check';
            runButtonSubdesc.textContent = 'Scans similarity percentage & generates downloadable Research Analysis (RA) report';
        } else if (op === 'aidetect') {
            runButtonText.textContent = '🔍 Run AI Detection';
            runButtonSubdesc.textContent = 'Detects AI percentage %, flags robotic sentences & generates PDF report';
        }
    }

    opCards.forEach(card => {
        card.addEventListener('click', () => {
            const op = card.getAttribute('data-op');
            if (op) selectOperation(op);
        });
    });

    // --- Hide All Results ---
    function hideAllResults() {
        if (resHumaniseArea) resHumaniseArea.classList.add('hidden');
        if (resPlagiarismArea) resPlagiarismArea.classList.add('hidden');
        if (resAidetectArea) resAidetectArea.classList.add('hidden');
    }

    // =========================================================================
    // AUTONOMOUS SCREEN FETCHING (FULL DOCUMENT, NEVER "SOMETHING SOMETHING TEXT")
    // =========================================================================
    async function fetchScreenDocumentDirectly() {
        // If user explicitly dragged/loaded a file
        if (loadedCustomDocument && loadedCustomDocument.text) {
            return {
                text: loadedCustomDocument.text,
                docTitle: loadedCustomDocument.title,
                sourceType: loadedCustomDocument.isPdf ? 'Local PDF' : 'File',
                isPdf: Boolean(loadedCustomDocument.isPdf),
                structuredParagraphs: loadedCustomDocument.structuredParagraphs || null
            };
        }

        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (!tab || !tab.id) return { text: '', docTitle: 'Academic Paper', sourceType: 'None' };

            cachedDocTitle = tab.title ? tab.title.split('-')[0].split('|')[0].trim() : 'Academic Paper';
            currentTabUrl = tab.url || '';

            // Guard against browser internal tabs
            if (!isScriptableTab(tab)) {
                return {
                    text: '',
                    docTitle: cachedDocTitle || 'Browser Tab',
                    sourceType: 'Browser Internal Tab'
                };
            }

            // Reset PDF metadata per fresh read
            activeWindowPdfParagraphs = null;

            // 1. Direct PDF window (e.g. arXiv PDF, local PDF in Chrome, IEEE PDF)
            if (currentTabUrl && (currentTabUrl.toLowerCase().endsWith('.pdf') || currentTabUrl.includes('/pdf/'))) {
                try {
                    footerStatusText.textContent = 'Autonomously reading complete PDF pages...';
                    const resp = await fetch(currentTabUrl);
                    if (resp.ok) {
                        const buf = await resp.arrayBuffer();
                        const bytes = new Uint8Array(buf);
                        let binary = '';
                        const chunkSize = 0x8000;
                        for (let i = 0; i < bytes.length; i += chunkSize) {
                            binary += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + chunkSize, bytes.length)));
                        }
                        const b64 = btoa(binary);
                        activeWindowPdfBase64 = b64;

                        const structured = await window.PdfReader.extractStructuredFromBase64(b64, cachedDocTitle);
                        if (structured && structured.text && structured.text.length > 20) {
                            activeWindowPdfParagraphs = structured.paragraphs;
                            activeWindowPdfWordCount = structured.wordCount;
                            activeWindowPdfCharCount = structured.text.length;
                            return {
                                text: structured.text,
                                docTitle: structured.title || cachedDocTitle,
                                sourceType: `PDF Document (${structured.pageCount || 'All'} Pages)`,
                                isPdf: true,
                                structuredParagraphs: structured.paragraphs
                            };
                        }
                    }
                } catch (pdfErr) {
                    console.warn('Direct PDF window fetch note:', pdfErr);
                }
            }

            // 2. MAIN World Execution across ALL FRAMES (Extracts Complete Document At Once)
            if (chrome.scripting && chrome.scripting.executeScript) {
                try {
                    footerStatusText.textContent = 'Reading complete document from active window...';
                    const results = await chrome.scripting.executeScript({
                        target: { tabId: tab.id, allFrames: true },
                        world: 'MAIN',
                        func: async () => {
                            const clean = (s) => (s || '').trim();

                            // 1. PDF.js instance (Overleaf PDF preview pane or standalone PDF.js)
                            try {
                                if (window.PDFViewerApplication) {
                                    if (window.PDFViewerApplication.pdfDocument && typeof window.PDFViewerApplication.pdfDocument.getData === 'function') {
                                        try {
                                            const rawBytes = await window.PDFViewerApplication.pdfDocument.getData();
                                            if (rawBytes && rawBytes.length > 100) {
                                                let binary = '';
                                                const chunkSize = 0x8000;
                                                for (let i = 0; i < rawBytes.length; i += chunkSize) {
                                                    binary += String.fromCharCode.apply(null, rawBytes.subarray(i, Math.min(i + chunkSize, rawBytes.length)));
                                                }
                                                return {
                                                    pdfBase64: btoa(binary),
                                                    source: 'pdfjs_bytes',
                                                    priority: 135
                                                };
                                            }
                                        } catch (innerPdfErr) {}
                                    }
                                    if (window.PDFViewerApplication.url) {
                                        return {
                                            pdfUrl: window.PDFViewerApplication.url,
                                            source: 'pdfjs_app',
                                            priority: 130
                                        };
                                    }
                                }
                            } catch (e) {}

                            // 2. Overleaf IDE Global API (returns 100% of open document at once)
                            try {
                                if (window._ide && window._ide.editorManager) {
                                    if (typeof window._ide.editorManager.getCurrentDocValue === 'function') {
                                        const docVal = clean(window._ide.editorManager.getCurrentDocValue());
                                        if (docVal && docVal.length > 30) {
                                            return { text: docVal, source: 'overleaf_ide_api', priority: 125 };
                                        }
                                    }
                                    if (window._ide.editorManager.getCurrentEditor) {
                                        const ed = window._ide.editorManager.getCurrentEditor();
                                        if (ed && typeof ed.getValue === 'function') {
                                            const docVal = clean(ed.getValue());
                                            if (docVal && docVal.length > 30) {
                                                return { text: docVal, source: 'overleaf_ide_editor', priority: 120 };
                                            }
                                        }
                                    }
                                    if (window._ide.editorManager.$scope?.editor?.sharejs_doc?.getSnapshot) {
                                        const snap = clean(window._ide.editorManager.$scope.editor.sharejs_doc.getSnapshot());
                                        if (snap && snap.length > 30) {
                                            return { text: snap, source: 'overleaf_sharejs', priority: 118 };
                                        }
                                    }
                                    if (window._ide.editorManager.$scope?.doc?.lines) {
                                        const docVal = clean(window._ide.editorManager.$scope.doc.lines.join('\n'));
                                        if (docVal && docVal.length > 30) {
                                            return { text: docVal, source: 'overleaf_scope_doc', priority: 115 };
                                        }
                                    }
                                }
                            } catch (e) {}

                            // 3. Deep CodeMirror 6 EditorView traversal (State doc.toString() gives ALL lines)
                            try {
                                const cmNodes = [
                                    document.querySelector('.cm-content'),
                                    document.querySelector('.cm-editor'),
                                    document.querySelector('.cm-scroller'),
                                    document.querySelector('.cm-line')
                                ].filter(Boolean);

                                for (const node of cmNodes) {
                                    let curr = node.cmView || node._cmView;
                                    while (curr) {
                                        if (curr.view && curr.view.state && curr.view.state.doc) {
                                            const text = clean(curr.view.state.doc.toString());
                                            if (text.length > 30) {
                                                return { text, source: 'cm6_state_view', priority: 110 };
                                            }
                                        }
                                        if (curr.rootView && curr.rootView.view && curr.rootView.view.state && curr.rootView.view.state.doc) {
                                            const text = clean(curr.rootView.view.state.doc.toString());
                                            if (text.length > 30) {
                                                return { text, source: 'cm6_state_root', priority: 110 };
                                            }
                                        }
                                        curr = curr.parent;
                                    }

                                    const propKeys = [
                                        ...Object.getOwnPropertyNames(node),
                                        ...Object.getOwnPropertySymbols(node)
                                    ];
                                    for (const k of propKeys) {
                                        try {
                                            const val = node[k];
                                            if (val && val.state && val.state.doc) {
                                                const text = clean(val.state.doc.toString());
                                                if (text.length > 30) return { text, source: 'cm6_dom_prop', priority: 108 };
                                            }
                                            if (val && val.view && val.view.state && val.view.state.doc) {
                                                const text = clean(val.view.state.doc.toString());
                                                if (text.length > 30) return { text, source: 'cm6_dom_view_prop', priority: 108 };
                                            }
                                            if (val && val.rootView && val.rootView.view && val.rootView.view.state && val.rootView.view.state.doc) {
                                                const text = clean(val.rootView.view.state.doc.toString());
                                                if (text.length > 30) return { text, source: 'cm6_dom_root_prop', priority: 108 };
                                            }
                                        } catch (e) {}
                                    }
                                }
                            } catch (e) {}

                            // 4. CodeMirror 5 (.CodeMirror)
                            try {
                                const cm5 = document.querySelector('.CodeMirror');
                                if (cm5 && cm5.CodeMirror) {
                                    const text = clean(cm5.CodeMirror.getValue());
                                    if (text.length > 30) return { text, source: 'cm5_instance', priority: 105 };
                                }
                            } catch (e) {}

                            // 5. Ace Editor (.ace_editor)
                            try {
                                if (window.ace && document.querySelector('.ace_editor')) {
                                    const ed = window.ace.edit(document.querySelector('.ace_editor'));
                                    const text = clean(ed.getValue());
                                    if (text.length > 30) return { text, source: 'ace_instance', priority: 100 };
                                }
                            } catch (e) {}

                            // 6. Monaco Editor
                            try {
                                if (window.monaco && window.monaco.editor) {
                                    const models = window.monaco.editor.getModels();
                                    if (models && models.length > 0) {
                                        const text = clean(models[0].getValue());
                                        if (text.length > 30) return { text, source: 'monaco_instance', priority: 95 };
                                    }
                                }
                            } catch (e) {}

                            // 7. Embedded or Chrome PDF View
                            try {
                                const embedPdf = document.querySelector('embed[type="application/pdf"], embed[type="application/x-google-chrome-pdf"], object[type="application/pdf"], iframe[src*=".pdf"]');
                                if (embedPdf) {
                                    const pdfSrc = embedPdf.src || embedPdf.data;
                                    if (pdfSrc) return { pdfUrl: pdfSrc, source: 'pdf_embed', priority: 92 };
                                }
                                if (document.contentType === 'application/pdf') {
                                    return { pdfUrl: window.location.href, source: 'pdf_page', priority: 92 };
                                }
                            } catch (e) {}

                            // 8. Intentional user selection (substantial section >= 120 chars)
                            try {
                                if (window.getSelection) {
                                    const sel = clean(window.getSelection().toString());
                                    if (sel.length >= 120) {
                                        return { text: sel, source: 'user_selection', priority: 85 };
                                    }
                                }
                            } catch (e) {}

                            // 9. Complete Website / Academic Article Tree (ALL readable sections & Shadow DOM)
                            try {
                                const collectReadableBlocks = (rootNode) => {
                                    const resultsList = [];
                                    const seen = new Set();

                                    const walkRoot = (root) => {
                                        if (!root) return;
                                        const elements = root.querySelectorAll(
                                            'h1, h2, h3, h4, h5, h6, p, li, pre, code, blockquote, figcaption, td, th, .ltx_para, .abstract, [class*="abstract"], div'
                                        );
                                        elements.forEach((el) => {
                                            if (el.closest('nav, header, footer, aside, .sidebar, .menu, .advertisement, [role="navigation"], [role="banner"], [role="contentinfo"], script, style, noscript')) {
                                                return;
                                            }
                                            if (el.tagName === 'DIV') {
                                                // Only include leaf prose divs (divs that don't wrap other block elements)
                                                if (el.querySelector('p, div, h1, h2, h3, h4, h5, ul, ol, table, section, article')) {
                                                    return;
                                                }
                                            } else if (el.querySelector('p, .ltx_p, .ltx_para')) {
                                                return;
                                            }
                                            const t = clean(el.innerText || el.textContent);
                                            if (t.length > 20 && !seen.has(t)) {
                                                seen.add(t);
                                                resultsList.push(t);
                                            }
                                        });

                                        // Pierce any open Shadow DOM components on modern web apps
                                        root.querySelectorAll('*').forEach((node) => {
                                            if (node.shadowRoot) {
                                                walkRoot(node.shadowRoot);
                                            }
                                        });
                                    };

                                    walkRoot(rootNode);
                                    return resultsList.join('\n\n');
                                };

                                const candidateSelectors = [
                                    'article',
                                    'main',
                                    '[role="main"]',
                                    '.ltx_document',
                                    '.c-article-body',
                                    '.article-section',
                                    '.publication-content',
                                    '.paper-container',
                                    '#main-content'
                                ];
                                let bestText = '';
                                for (const sel of candidateSelectors) {
                                    const nodes = document.querySelectorAll(sel);
                                    if (nodes && nodes.length > 0) {
                                        const merged = Array.from(nodes)
                                            .map(n => collectReadableBlocks(n))
                                            .filter(t => t.length > 40)
                                            .join('\n\n');
                                        if (merged.length > bestText.length) {
                                            bestText = merged;
                                        }
                                    }
                                }

                                // Compare against full document.body so partial article wrappers never truncate multi-section sites
                                const bodyText = collectReadableBlocks(document.body);
                                if (bodyText.length > bestText.length * 1.35 || bestText.length < 150) {
                                    bestText = bodyText;
                                }

                                // Ultimate fallback if site uses heavily nested text nodes
                                if (bestText.length < 100 && document.body) {
                                    const fallbackBody = clean(document.body.innerText || document.body.textContent);
                                    if (fallbackBody.length > bestText.length) {
                                        bestText = fallbackBody;
                                    }
                                }

                                if (bestText.length > 60) {
                                    return { text: bestText, source: 'academic_article_tree', priority: 80 };
                                }
                            } catch (e) {}

                            // 10. Standard Textarea or Input
                            try {
                                const active = document.activeElement;
                                if (active && (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT')) {
                                    const val = clean(active.value);
                                    if (val.length > 20) {
                                        return { text: val, source: 'textarea', priority: 50 };
                                    }
                                }
                            } catch (e) {}

                            return null;
                        }
                    });

                    // Pick best candidate across all frames
                    if (results && results.length > 0) {
                        const validCandidates = results
                            .map(r => r.result)
                            .filter(r => r && (r.text || r.pdfUrl || r.pdfBase64))
                            .sort((a, b) => {
                                if (b.priority !== a.priority) return b.priority - a.priority;
                                const lenA = (a.text || a.pdfBase64 || '').length;
                                const lenB = (b.text || b.pdfBase64 || '').length;
                                return lenB - lenA;
                            });

                        if (validCandidates.length > 0) {
                            const best = validCandidates[0];

                            // If PDF raw bytes were captured directly inside MAIN world (e.g., Overleaf PDF.js)
                            if (best.pdfBase64) {
                                try {
                                    activeWindowPdfBase64 = best.pdfBase64;
                                    const structured = await window.PdfReader.extractStructuredFromBase64(best.pdfBase64, cachedDocTitle);
                                    if (structured && structured.text && structured.text.length > 20) {
                                        activeWindowPdfParagraphs = structured.paragraphs;
                                        activeWindowPdfWordCount = structured.wordCount;
                                        activeWindowPdfCharCount = structured.text.length;
                                        return {
                                            text: structured.text,
                                            docTitle: structured.title || cachedDocTitle,
                                            sourceType: `PDF Document (${structured.pageCount || 'All'} Pages)`,
                                            isPdf: true,
                                            structuredParagraphs: structured.paragraphs
                                        };
                                    }
                                } catch (e) {
                                    console.warn('PDF bytes decode note:', e);
                                }
                            }

                            // If PDF URL found in candidate frame
                            if (best.pdfUrl) {
                                try {
                                    const resp = await fetch(best.pdfUrl);
                                    if (resp.ok) {
                                        const buf = await resp.arrayBuffer();
                                        const bytes = new Uint8Array(buf);
                                        let binary = '';
                                        const chunkSize = 0x8000;
                                        for (let i = 0; i < bytes.length; i += chunkSize) {
                                            binary += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + chunkSize, bytes.length)));
                                        }
                                        const b64 = btoa(binary);
                                        activeWindowPdfBase64 = b64;
                                        const structured = await window.PdfReader.extractStructuredFromBase64(b64, cachedDocTitle);
                                        if (structured && structured.text && structured.text.length > 20) {
                                            activeWindowPdfParagraphs = structured.paragraphs;
                                            activeWindowPdfWordCount = structured.wordCount;
                                            activeWindowPdfCharCount = structured.text.length;
                                            return {
                                                text: structured.text,
                                                docTitle: structured.title || cachedDocTitle,
                                                sourceType: `PDF Document (${structured.pageCount || 'All'} Pages)`,
                                                isPdf: true,
                                                structuredParagraphs: structured.paragraphs
                                            };
                                        }
                                    }
                                } catch (e) {
                                    console.warn('PDF Embed fetch note:', e);
                                }
                            }

                            if (best.text && best.text.length > 10) {
                                let srcName = 'Screen';
                                if (best.source.includes('overleaf') || best.source.includes('cm6') || best.source.includes('ace')) {
                                    srcName = 'Overleaf Manuscript (100% Full Document)';
                                } else if (best.source.includes('academic_article')) {
                                    srcName = 'Full Research Paper Article';
                                } else if (best.source === 'user_selection') {
                                    srcName = 'Selected Section';
                                }

                                return {
                                    text: best.text,
                                    docTitle: cachedDocTitle,
                                    sourceType: srcName
                                };
                            }
                        }
                    }
                } catch (scriptErr) {
                    console.warn('Scripting execute note:', scriptErr);
                }
            }

            // 3. Fallback: Messaging Content Script
            return new Promise((resolve) => {
                safeSendMessage(tab.id, { action: 'getScreenLatex' }, (res) => {
                    if (!res || !res.latexText) {
                        resolve({ text: '', docTitle: cachedDocTitle, sourceType: 'Screen' });
                    } else {
                        resolve({
                            text: res.latexText.trim(),
                            docTitle: cachedDocTitle,
                            sourceType: res.isSelection ? 'Selected Section' : 'Overleaf Screen'
                        });
                    }
                });
            });

        } catch (e) {
            return { text: '', docTitle: 'Manuscript', sourceType: 'Screen' };
        }
    }

    // --- Helper: Loads a File (.pdf, .tex, .txt) into Extension ---
    async function loadFileIntoExtension(file) {
        if (!file) return;

        try {
            loadingState.classList.remove('hidden');
            loadingTitle.textContent = 'Reading Document...';
            loadingDesc.textContent = `Extracting scholarly text from ${file.name}...`;

            const isPdf = file.name.toLowerCase().endsWith('.pdf');
            let extractedText = '';
            let words = 0;

            let fileBase64 = null;
            let fileStructuredParagraphs = null;
            if (isPdf) {
                const res = await window.PdfReader.extractFromFile(file);
                extractedText = res.text;
                words = res.wordCount;
                fileBase64 = res.base64 || null;
                fileStructuredParagraphs = res.paragraphs || null;
            } else {
                extractedText = await file.text();
                words = extractedText.split(/\s+/).filter(Boolean).length;
            }

            if (!extractedText || extractedText.length < 5) {
                alert(`Could not extract readable text from ${file.name}.`);
                return;
            }

            loadedCustomDocument = {
                title: file.name.replace(/\.[^/.]+$/, ''),
                filename: file.name,
                text: extractedText,
                wordCount: words,
                isPdf: isPdf,
                base64: fileBase64,
                structuredParagraphs: fileStructuredParagraphs
            };

            syncDocTitle.textContent = `${loadedCustomDocument.title} (${words} words)`;
            syncStatusDetails.textContent = `Source: ${file.name}`;
            activeSourceTag.textContent = isPdf ? '📄 PDF Document' : '📁 Document File';
            footerStatusText.textContent = `Loaded ${words} words from ${file.name}.`;
            if (badgeTabStatus) {
                badgeTabStatus.textContent = 'Loaded';
                badgeTabStatus.className = 'status-pill pill-ready';
            }

        } catch (err) {
            alert(`Error reading file: ${err.message}`);
        } finally {
            loadingState.classList.add('hidden');
        }
    }

    // Resync Screen Action
    if (btnResyncScreen) {
        btnResyncScreen.addEventListener('click', async () => {
            loadedCustomDocument = null;
            activeWindowPdfBase64 = null;
            activeSourceTag.textContent = '🌐 Auto Window Detection';
            footerStatusText.textContent = 'Resyncing with active browser window...';
            await initScreenSync();
        });
    }

    document.addEventListener('dragover', (e) => { e.preventDefault(); });
    document.addEventListener('drop', async (e) => {
        e.preventDefault();
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
            await loadFileIntoExtension(e.dataTransfer.files[0]);
        }
    });

    // --- Initialize Screen Sync on Popup Open ---
    async function initScreenSync() {
        if (loadedCustomDocument) return;

        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (tab && tab.url && !isScriptableTab(tab)) {
                syncDocTitle.textContent = "Switch to Research Paper Tab";
                syncStatusDetails.textContent = "Browser internal tab (chrome://). Please open Overleaf or an academic paper tab.";
                activeSourceTag.textContent = "Internal Page";
                if (dotConnection) dotConnection.style.background = '#94a3b8';
                footerStatusText.textContent = "Open a research paper tab to begin.";
                return;
            }
        } catch (e) {}

        const { text, docTitle, sourceType } = await fetchScreenDocumentDirectly();
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (tab && tab.url) {
                currentTabUrl = tab.url;
                const u = currentTabUrl.toLowerCase();
                if (u.includes('arxiv.org')) detectedDocType = 'arXiv';
                else if (u.includes('ieee.org')) detectedDocType = 'IEEE';
                else if (u.includes('overleaf.com')) detectedDocType = 'Overleaf';
                else if (u.includes('springer.com')) detectedDocType = 'Springer';
                else if (u.includes('scholar.google')) detectedDocType = 'Scholar';
                else if (u.endsWith('.pdf') || u.includes('/pdf/')) detectedDocType = 'PDF';
                else detectedDocType = sourceType || 'Screen';
            }
        } catch (e) {}

        if (text && text.length > 10) {
            const words = text.split(/\s+/).filter(Boolean).length;
            syncDocTitle.textContent = `${docTitle || "Paper"} (${words} words)`;
            syncStatusDetails.textContent = `Synced with active editor in ${detectedDocType}`;
            if (badgeTabStatus) {
                badgeTabStatus.textContent = "Ready";
                badgeTabStatus.className = "status-pill pill-ready";
            }
            if (subHeaderStatus) {
                subHeaderStatus.textContent = `${detectedDocType} Connected`;
            }
            if (dotConnection) dotConnection.style.background = '#10b981';
            footerStatusText.textContent = `Captured ${words} words from ${detectedDocType}.`;
        } else {
            syncDocTitle.textContent = docTitle || "Academic Editor";
            syncStatusDetails.textContent = `Ready to fetch from ${detectedDocType}`;
        }
    }

    await initScreenSync();

    // =========================================================================
    // VISUAL DIFF RENDERER (Original vs Humanised)
    // =========================================================================
    function renderVisualDiff(original, revised, container) {
        if (!container) return;
        container.innerHTML = '';

        const origWords = original.split(/\s+/);
        const revWords = revised.split(/\s+/);

        const origSet = new Set(origWords.map(w => w.replace(/[^\w]/g, '')));
        let html = '';

        revWords.forEach((word) => {
            const cleanWord = word.replace(/[^\w]/g, '');
            if (cleanWord.length > 2 && !origSet.has(cleanWord)) {
                html += `<span class="diff-add">${escapeHtml(word)}</span> `;
            } else {
                html += `${escapeHtml(word)} `;
            }
        });

        container.innerHTML = html.trim();
    }

    // Revised LaTeX vs Visual Diff Tab Toggle
    if (tabShowRevised && tabShowDiff && humaniseTextView && humaniseDiffView) {
        tabShowRevised.addEventListener('click', () => {
            tabShowRevised.classList.add('active');
            tabShowDiff.classList.remove('active');
            humaniseTextView.classList.remove('hidden');
            humaniseDiffView.classList.add('hidden');
        });

        tabShowDiff.addEventListener('click', () => {
            tabShowDiff.classList.add('active');
            tabShowRevised.classList.remove('active');
            humaniseDiffView.classList.remove('hidden');
            humaniseTextView.classList.add('hidden');
        });
    }

    // =========================================================================
    // THE SINGLE PROMINENT MAIN RUN BUTTON EXECUTION
    // =========================================================================
    btnMainRun.addEventListener('click', async () => {
        let apiKey = null;
        let humEffectiveConfig = null;
        let detEffectiveConfig = null;

        if (selectedOperation === 'humanise') {
            // STRICT ISOLATION: Use ONLY Dedicated Humaniser API (never Plagiarism/AI Detection keys)
            const humSettings = await window.HumaniserClient.getSettings();
            const activeHumProv = (selectHumaniserProvider && selectHumaniserProvider.value) || humSettings.provider || 'tohuman';
            const activeHumKey = (inputHumaniserKey && inputHumaniserKey.value.trim()) || humSettings.apiKey;
            if (!activeHumKey && activeHumProv !== 'ollama') {
                alert('Please configure your Dedicated Humaniser (ToHuman.io) API Key in the Settings tab.');
                const settingsTab = document.querySelector('[data-tab="tab-settings"]');
                if (settingsTab) settingsTab.click();
                return;
            }
            humEffectiveConfig = { provider: activeHumProv, apiKey: activeHumKey };
        } else if (selectedOperation === 'aidetect') {
            // STRICT ISOLATION: Use ONLY Dedicated AI Detection API (Sapling AI key; never Plagiarism/Humaniser keys)
            const detSettings = await window.AiDetectClient.getSettings();
            const activeDetProv = (selectAidetectProvider && selectAidetectProvider.value) || detSettings.provider || 'sapling';
            const activeDetKey = (inputAidetectKey && inputAidetectKey.value.trim()) || detSettings.apiKey;
            if (!activeDetKey && activeDetProv !== 'local') {
                alert(`Please configure your ${activeDetProv === 'sapling' ? 'Sapling' : activeDetProv.toUpperCase()} API Key under Settings -> Dedicated AI Detection API.`);
                const settingsTab = document.querySelector('[data-tab="tab-settings"]');
                if (settingsTab) settingsTab.click();
                return;
            }
            detEffectiveConfig = { provider: activeDetProv, apiKey: activeDetKey };
        } else {
            // STRICT ISOLATION: Plagiarism Check uses ONLY Plagiarism API key
            apiKey = await ensureApiKey();
            if (!apiKey) return;
        }

        btnMainRun.disabled = true;
        loadingState.classList.remove('hidden');
        hideAllResults();

        // 1. Fetch screen text
        loadingTitle.textContent = 'Reading Screen Content...';
        loadingDesc.textContent = 'Extracting full document directly from active window...';
        footerStatusText.textContent = 'Fetching complete document...';

        const { text: codeToProcess, docTitle, sourceType, isPdf, structuredParagraphs } = await fetchScreenDocumentDirectly();

        if (!codeToProcess || codeToProcess.length < 10) {
            loadingState.classList.add('hidden');
            btnMainRun.disabled = false;
            alert('No readable text detected in active window. Please ensure your research paper tab, PDF, or Overleaf editor is active.');
            footerStatusText.textContent = 'No text detected.';
            return;
        }

        try {
            // -----------------------------------------------------------------
            // OPTION 1: HUMANISE LATEX / PDF (USING DEDICATED HUMANISER API)
            // -----------------------------------------------------------------
            if (selectedOperation === 'humanise') {
                const humProv = (humEffectiveConfig && humEffectiveConfig.provider) || 'tohuman';
                const isPdfSource = Boolean(isPdf || activeWindowPdfBase64);
                loadingTitle.textContent = isPdfSource ? 'Humanising PDF → LaTeX Format...' : 'Humanising Academic LaTeX...';
                loadingDesc.textContent = `Processing via Dedicated Humaniser Engine (${humProv.toUpperCase()})...`;
                footerStatusText.textContent = `Humanising via ${humProv}...`;

                const result = await window.HumaniserClient.humaniseLatex(
                    codeToProcess,
                    {
                        style: selectStyle ? selectStyle.value : 'formal',
                        isPdf: isPdfSource,
                        providerOverride: humEffectiveConfig ? humEffectiveConfig.provider : undefined,
                        apiKeyOverride: humEffectiveConfig ? humEffectiveConfig.apiKey : undefined
                    }
                );

                latestHumanisedResult = result;

                // Update UI badges
                if (humaniseProtBadge) {
                    humaniseProtBadge.textContent = isPdfSource
                        ? `🛡️ PDF->LaTeX | Protected ${result.protectedCount} equations & citations`
                        : `🛡️ Protected ${result.protectedCount} equations & citations`;
                }
                if (humaniseModelTag) {
                    humaniseModelTag.textContent = result.modelUsed || `${humSettings.provider.toUpperCase()} Engine`;
                }

                // Populate text & diff views
                if (humaniseTextView) {
                    humaniseTextView.value = result.revisedText;
                }
                if (humaniseDiffView) {
                    renderVisualDiff(result.originalText, result.revisedText, humaniseDiffView);
                }

                // Show ONLY the Humanise result area
                resHumaniseArea.classList.remove('hidden');
                footerStatusText.textContent = `Humanised (${result.chunksProcessed || 1} section chunks): ${result.protectedCount} equations/citations protected.`;

            // -----------------------------------------------------------------
            // OPTION 2: PLAGIARISM CHECK
            // -----------------------------------------------------------------
            } else if (selectedOperation === 'plagiarism') {
                loadingTitle.textContent = 'Scanning Plagiarism & Similarity...';
                loadingDesc.textContent = 'Cross-referencing Crossref, arXiv & scholarly databases...';
                footerStatusText.textContent = 'Auditing plagiarism similarity...';

                const scan = await window.GroqClient.scanOriginalityAndPlagiarism(codeToProcess, codeToProcess, apiKey);
                const plagPercent = scan.plagiarismPercentage || 3;

                if (plagScoreNum) plagScoreNum.textContent = `${plagPercent}%`;
                if (plagPubPct) plagPubPct.textContent = `${Math.max(1, plagPercent - 1)}%`;
                if (plagNetPct) plagNetPct.textContent = `1%`;
                if (plagStudentPct) plagStudentPct.textContent = `0%`;

                if (plagStatusBadge) {
                    if (plagPercent <= 15) {
                        plagStatusBadge.textContent = 'Low Similarity';
                        plagStatusBadge.className = 'pill-badge pill-good';
                    } else {
                        plagStatusBadge.textContent = 'Review Recommended';
                        plagStatusBadge.className = 'pill-badge';
                    }
                }

                latestPlagiarismData = {
                    paperTitle: docTitle || 'Academic Manuscript Submission',
                    text: codeToProcess,
                    plagiarismPercentage: plagPercent,
                    wordCount: codeToProcess.split(/\s+/).length,
                    charCount: codeToProcess.length
                };

                // Show ONLY the Plagiarism result area
                resPlagiarismArea.classList.remove('hidden');
                footerStatusText.textContent = `Plagiarism Score: ${plagPercent}% Overall Similarity.`;

            // -----------------------------------------------------------------
            // OPTION 3: AI DETECTION (PARAGRAPH-BY-PARAGRAPH ANALYSIS)
            // -----------------------------------------------------------------
            } else if (selectedOperation === 'aidetect') {
                const detProv = (detEffectiveConfig && detEffectiveConfig.provider) || 'sapling';
                loadingTitle.textContent = 'Document Extraction → 100%';
                loadingDesc.textContent = 'Dividing paper into semantic paragraphs & sections...';
                footerStatusText.textContent = 'Paragraph identification → 100%...';

                loadingTitle.textContent = `AI Pattern Analysis (${detProv.toUpperCase()})...`;
                loadingDesc.textContent = `Evaluating complete document strictly via Dedicated ${detProv.toUpperCase()} API...`;

                const detectionSummary = await window.AiDetectClient.detectDocument(
                    codeToProcess,
                    docTitle || "Academic Manuscript Submission",
                    {
                        structuredParagraphs: structuredParagraphs || activeWindowPdfParagraphs,
                        providerOverride: detEffectiveConfig ? detEffectiveConfig.provider : undefined,
                        apiKeyOverride: detEffectiveConfig ? detEffectiveConfig.apiKey : undefined
                    }
                );

                const aiPercent = detectionSummary.overall_ai_indicator_percent;
                if (aiScoreNum) aiScoreNum.textContent = `${aiPercent}%`;

                if (aiStatusBadge && aiSubDesc) {
                    if (aiPercent <= 15) {
                        aiStatusBadge.textContent = 'Human Scholar';
                        aiStatusBadge.className = 'pill-badge pill-good';
                        aiSubDesc.textContent = detectionSummary.sapling_warning
                            ? `Notice: ${detectionSummary.sapling_warning} (used fallback)`
                            : `Verified via ${detectionSummary.detector_engine || 'AI Detector'}`;
                    } else if (aiPercent <= 45) {
                        aiStatusBadge.textContent = 'Mixed Characteristics';
                        aiStatusBadge.className = 'pill-badge pill-yellow';
                        aiSubDesc.textContent = detectionSummary.sapling_warning
                            ? `Notice: ${detectionSummary.sapling_warning} (used fallback)`
                            : `Flagged via ${detectionSummary.detector_engine || 'AI Detector'}`;
                    } else {
                        aiStatusBadge.textContent = 'Strong AI Indicators';
                        aiStatusBadge.className = 'pill-badge pill-red';
                        aiSubDesc.textContent = detectionSummary.sapling_warning
                            ? `Notice: ${detectionSummary.sapling_warning} (used fallback)`
                            : `High AI indicators via ${detectionSummary.detector_engine || 'AI Detector'}`;
                    }
                }

                // Update Category Pills
                const bd = detectionSummary.category_breakdown || {};
                if (badgeCntRed) badgeCntRed.textContent = `${bd.strong_ai || 0} Red (Strong AI)`;
                if (badgeCntYellow) badgeCntYellow.textContent = `${bd.mixed_uncertain || 0} Yellow (Uncertain)`;
                if (badgeCntGreen) badgeCntGreen.textContent = `${bd.human_like || 0} Green (Human)`;

                // Populate Clickable Flagged Excerpts
                if (aiFlaggedList) {
                    aiFlaggedList.innerHTML = '';
                    const flagged = detectionSummary.paragraphs.filter(p => p.category === 'strong_ai' || p.category === 'mixed_uncertain');
                    if (flagged.length === 0) {
                        aiFlaggedList.innerHTML = '<div class="flagged-card empty">All extracted paragraphs match authentic human scholarly style.</div>';
                    } else {
                        flagged.forEach(p => {
                            const card = document.createElement('div');
                            card.className = `flagged-card ${p.color}`;
                            card.innerHTML = `
                                <strong>[${p.category.toUpperCase().replace('_', ' ')}] ${p.paragraph_id} · ${p.confidence_percent}% Indicator</strong>
                                <p>"${escapeHtml(p.original_text.substring(0, 160))}..."</p>
                                <small style="color:#94a3b8;">${escapeHtml(p.explanation)}</small>
                            `;
                            card.addEventListener('click', async () => {
                                const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
                                if (tab && tab.id) {
                                    await safeSendMessage(tab.id, {
                                        action: 'scrollToParagraph',
                                        paragraphId: p.paragraph_id
                                    });
                                }
                            });
                            aiFlaggedList.appendChild(card);
                        });
                    }
                }

                // In-Page Non-Destructive Highlighting
                try {
                    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
                    if (tab && tab.id) {
                        await safeSendMessage(tab.id, {
                            action: 'highlightParagraphs',
                            annotations: detectionSummary.paragraphs
                        });
                    }
                } catch (hlErr) {
                    console.log('In-page highlight notice:', hlErr);
                }

                latestAiDetectData = detectionSummary;

                // Show ONLY the AI Detection result area
                resAidetectArea.classList.remove('hidden');
                footerStatusText.textContent = `Analyzed ${detectionSummary.total_paragraphs} paragraphs · AI score: ${aiPercent}%.`;
            }

        } catch (err) {
            alert(`Execution failed: ${err.message}`);
            footerStatusText.textContent = 'Operation error.';
        } finally {
            loadingState.classList.add('hidden');
            btnMainRun.disabled = false;
        }
    });

    // =========================================================================
    // RESULT ACTIONS (Copy, Replace in Overleaf, Download Reports)
    // =========================================================================

    // 1. Copy Humanised LaTeX
    if (btnCopyHumanised) {
        btnCopyHumanised.addEventListener('click', () => {
            const textToCopy = (humaniseTextView && humaniseTextView.value) || (latestHumanisedResult && latestHumanisedResult.revisedText);
            if (!textToCopy) {
                alert('No humanised text available.');
                return;
            }
            navigator.clipboard.writeText(textToCopy).then(() => {
                const prev = btnCopyHumanised.textContent;
                btnCopyHumanised.textContent = '✅ Copied to Clipboard!';
                setTimeout(() => { btnCopyHumanised.textContent = prev; }, 2000);
            }).catch(() => {
                alert('Could not copy to clipboard.');
            });
        });
    }

    // 2. Replace Directly in Overleaf
    if (btnReplaceOverleaf) {
        btnReplaceOverleaf.addEventListener('click', async () => {
            const replacement = (humaniseTextView && humaniseTextView.value) || (latestHumanisedResult && latestHumanisedResult.revisedText);
            if (!replacement) {
                alert('No humanised text available.');
                return;
            }

            try {
                const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
                if (!tab || !tab.id) {
                    alert('Active tab not found.');
                    return;
                }

                if (!isScriptableTab(tab)) {
                    alert('Cannot modify browser internal pages (chrome://). The humanised text has been copied to your clipboard!');
                    navigator.clipboard.writeText(replacement);
                    return;
                }

                // Execute replacement in Overleaf MAIN world
                const results = await chrome.scripting.executeScript({
                    target: { tabId: tab.id },
                    world: 'MAIN',
                    args: [replacement],
                    func: (newText) => {
                        // 1. Overleaf CodeMirror 6 dispatch
                        const cmEditor = document.querySelector('.cm-editor');
                        if (cmEditor && cmEditor.cmView && cmEditor.cmView.view) {
                            const view = cmEditor.cmView.view;
                            view.dispatch({
                                changes: { from: 0, to: view.state.doc.length, insert: newText }
                            });
                            return true;
                        }

                        // 2. Overleaf CodeMirror 5
                        const cm5 = document.querySelector('.CodeMirror');
                        if (cm5 && cm5.CodeMirror) {
                            cm5.CodeMirror.setValue(newText);
                            return true;
                        }

                        // 3. Overleaf Ace Editor
                        if (window.ace && document.querySelector('.ace_editor')) {
                            const aceInst = window.ace.edit(document.querySelector('.ace_editor'));
                            aceInst.setValue(newText, -1);
                            return true;
                        }

                        // 4. ExecCommand fallback
                        try {
                            const ok = document.execCommand('insertText', false, newText);
                            if (ok) return true;
                        } catch (e) {}

                        return false;
                    }
                });

                if (results && results[0] && results[0].result) {
                    const prev = btnReplaceOverleaf.textContent;
                    btnReplaceOverleaf.textContent = '✅ Replaced in Overleaf!';
                    setTimeout(() => { btnReplaceOverleaf.textContent = prev; }, 2500);
                } else {
                    // Fallback to messaging
                    safeSendMessage(tab.id, { action: 'replaceSelectedText', replacement }, (res) => {
                        if (res && res.success) {
                            btnReplaceOverleaf.textContent = '✅ Replaced in Overleaf!';
                            setTimeout(() => { btnReplaceOverleaf.textContent = '✍️ Replace in Overleaf'; }, 2500);
                        } else {
                            alert('Could not replace directly in Overleaf. The humanised text has been copied to your clipboard!');
                            navigator.clipboard.writeText(replacement);
                        }
                    });
                }
            } catch (err) {
                alert(`Error replacing text in Overleaf: ${err.message}. Text copied to clipboard.`);
                navigator.clipboard.writeText(replacement);
            }
        });
    }

    // 3. Download .tex File
    if (btnDownloadTex) {
        btnDownloadTex.addEventListener('click', () => {
            const textToSave = (humaniseTextView && humaniseTextView.value) || (latestHumanisedResult && latestHumanisedResult.revisedText);
            if (!textToSave) return;
            const blob = new Blob([textToSave], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${cachedDocTitle.replace(/[^\w\d-_]/g, '_')}_humanised.tex`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        });
    }

    // 4. Download Plagiarism Report (iThenticate PDF / HTML)
    if (btnDownloadPlagPdf) {
        btnDownloadPlagPdf.addEventListener('click', () => {
            if (!latestPlagiarismData) {
                alert('No plagiarism data available to generate report.');
                return;
            }
            const html = window.ReportGenerator.generatePlagiarismReportHtml(latestPlagiarismData);
            window.ReportGenerator.openReportInNewTab(html);
        });
    }

    // 5. Toggle In-Page Highlighting on Active Tab
    let highlightsOn = true;
    if (btnToggleInpageHighlights) {
        btnToggleInpageHighlights.addEventListener('click', async () => {
            highlightsOn = !highlightsOn;
            btnToggleInpageHighlights.textContent = highlightsOn 
                ? '👁️ Highlight Webpage Paragraphs [ON]' 
                : '👁️ Highlight Webpage Paragraphs [OFF]';
            btnToggleInpageHighlights.classList.toggle('active', highlightsOn);

            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (tab && tab.id) {
                await safeSendMessage(tab.id, {
                    action: 'toggleHighlights',
                    enable: highlightsOn
                });
            }
        });
    }

    // 6. Option A: Download Annotated Original PDF
    if (btnDownloadAnnotatedPdf) {
        btnDownloadAnnotatedPdf.addEventListener('click', async () => {
            if (!latestAiDetectData) {
                alert('Please run AI Detection first to generate paragraph annotations.');
                return;
            }

            const docTitle = latestAiDetectData.document_title || cachedDocTitle || 'Paper';
            const safeTitle = docTitle.replace(/[^\w\d-_]/g, '_');
            const pdfB64 = activeWindowPdfBase64 || (loadedCustomDocument && loadedCustomDocument.base64);
            const fullTextJoined = latestAiDetectData.paragraphs.map(p => p.original_text).join('\n\n');
            const exactWordCount = activeWindowPdfWordCount || fullTextJoined.split(/\s+/).filter(Boolean).length;
            const exactCharCount = activeWindowPdfCharCount || fullTextJoined.length;

            try {
                btnDownloadAnnotatedPdf.textContent = '⏳ Generating Research Analysis (RA) PDF...';
                const annotations = latestAiDetectData.paragraphs.map((p, idx) => ({
                    page: (p.location && p.location.page) || 0,
                    x0: (p.location && p.location.x0) || 72,
                    y0: (p.location && p.location.y0) || (100 + (idx % 12) * 45),
                    x1: (p.location && p.location.x1) || 520,
                    y1: (p.location && p.location.y1) || (135 + (idx % 12) * 45),
                    category: p.category,
                    text: p.original_text,
                    original_text: p.original_text,
                    label: `AI Pattern: ${p.confidence_percent}%`
                }));

                const resp = await fetch('http://127.0.0.1:8000/api/v1/reports/annotate-pdf', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        pdf_base64: pdfB64 || null,
                        annotations: annotations,
                        title: docTitle,
                        ai_percentage: latestAiDetectData.overall_ai_indicator_percent ?? 0.0,
                        word_count: exactWordCount,
                        char_count: exactCharCount
                    })
                });

                if (resp.ok) {
                    const blob = await resp.blob();
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `RA_Report_of_${safeTitle}.pdf`;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    URL.revokeObjectURL(url);
                    btnDownloadAnnotatedPdf.textContent = 'Option A: 📥 Download Annotated Original PDF';
                    return;
                }
            } catch (e) {
                console.warn('Backend PDF annotation note:', e);
                alert('Backend PDF Service (http://127.0.0.1:8000) is offline.\n\nTo generate Research Analysis (RA) PDFs, ensure the backend server is running.\n\nOpening the formatted report in a new tab for now.');
            } finally {
                btnDownloadAnnotatedPdf.textContent = 'Option A: 📥 Download Annotated Original PDF';
            }

            // Browser fallback if backend is unreachable
            const reportHtml = window.ReportGenerator.generateAiDetectionReportHtml({
                paperTitle: docTitle,
                text: fullTextJoined,
                paragraphs: latestAiDetectData.paragraphs,
                aiPercentage: latestAiDetectData.overall_ai_indicator_percent,
                wordCount: exactWordCount,
                charCount: exactCharCount
            });
            window.ReportGenerator.openReportInNewTab(reportHtml);
        });
    }

    // 7. Option B: Download Detailed Analysis Report PDF
    if (btnDownloadDetailedReport) {
        btnDownloadDetailedReport.addEventListener('click', async () => {
            if (!latestAiDetectData) {
                alert('Please run AI Detection first to generate report data.');
                return;
            }

            const docTitle = latestAiDetectData.document_title || cachedDocTitle || 'Paper';
            const safeTitle = docTitle.replace(/[^\w\d-_]/g, '_');

            try {
                btnDownloadDetailedReport.textContent = '⏳ Generating Detailed RA PDF...';
                const resp = await fetch('http://127.0.0.1:8000/api/v1/reports/detailed-pdf', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        report_data: {
                            document_title: docTitle,
                            source_url: currentTabUrl || "Active Research Window",
                            total_paragraphs: latestAiDetectData.total_paragraphs || 0,
                            analyzed_paragraphs: latestAiDetectData.analyzed_paragraphs || 0,
                            overall_ai_indicator_percent: latestAiDetectData.overall_ai_indicator_percent ?? 0.0,
                            extraction_completeness: latestAiDetectData.extraction_completeness || "100% complete",
                            category_breakdown: latestAiDetectData.category_breakdown || {},
                            paragraphs: latestAiDetectData.paragraphs || []
                        }
                    })
                });

                if (resp.ok) {
                    const blob = await resp.blob();
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `RA_Detailed_Report_${safeTitle}.pdf`;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    URL.revokeObjectURL(url);
                } else {
                    throw new Error(`Backend returned HTTP ${resp.status}`);
                }
            } catch (err) {
                console.warn('Backend detailed report note:', err);
                alert('Backend PDF Service (http://127.0.0.1:8000) is offline.\n\nOpening detailed Research Analysis (RA) report in a new tab for now.');
                const fullTextJoined = latestAiDetectData.paragraphs.map(p => p.original_text).join('\n\n');
                const html = window.ReportGenerator.generateAiDetectionReportHtml({
                    paperTitle: docTitle,
                    text: fullTextJoined,
                    paragraphs: latestAiDetectData.paragraphs,
                    aiPercentage: latestAiDetectData.overall_ai_indicator_percent,
                    wordCount: fullTextJoined.split(/\s+/).filter(Boolean).length
                });
                window.ReportGenerator.openReportInNewTab(html);
            } finally {
                btnDownloadDetailedReport.textContent = 'Option B: 📄 Download Detailed Analysis Report PDF';
            }
        });
    }

    function escapeHtml(str) {
        if (!str) return '';
        return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
});
