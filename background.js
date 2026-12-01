/**
 * ResearchWrite AI - Background Service Worker (Manifest V3)
 */

try {
    importScripts('latex-engine.js', 'groq-client.js');
} catch (e) {
    // In ServiceWorkerGlobalScope, importScripts is wrapped so missing paths never crash worker
}

// --- Configure Side Panel Behavior ---
if (typeof chrome !== 'undefined' && chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {});
}

// --- Register Context Menus on Installation ---
chrome.runtime.onInstalled.addListener(() => {
    chrome.contextMenus.create({
        id: 'rw-root',
        title: 'ResearchWrite AI',
        contexts: ['selection']
    });

    chrome.contextMenus.create({
        parentId: 'rw-root',
        id: 'rw-humanise',
        title: '🚀 Humanise & Scan Originality',
        contexts: ['selection']
    });
});

// --- Handle Context Menu Clicks ---
chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (!tab || !tab.id || !info.selectionText) return;

    chrome.tabs.sendMessage(tab.id, {
        action: 'triggerOperationFromContext',
        operation: 'humanise',
        selectedText: info.selectionText
    }).catch(() => {});
});

// --- Message Handler for In-Page Floating Modal ---
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'openSidePanel') {
        if (chrome.sidePanel && chrome.sidePanel.open) {
            const winId = request.windowId || (sender.tab ? sender.tab.windowId : undefined);
            if (winId) {
                chrome.sidePanel.open({ windowId: winId })
                    .then(() => sendResponse({ success: true }))
                    .catch((err) => {
                        console.warn('SidePanel open note:', err);
                        sendResponse({ error: err.message });
                    });
            } else if (sender.tab && sender.tab.id) {
                chrome.sidePanel.open({ tabId: sender.tab.id })
                    .then(() => sendResponse({ success: true }))
                    .catch((err) => sendResponse({ error: err.message }));
            }
            return true;
        }
    }

    if (request.action === 'runGroqOperation') {
        (async () => {
            try {
                const settings = await GroqClient.getSettings();
                if (!settings.groqApiKey) {
                    throw new Error('Please configure your Groq API key in the extension settings first.');
                }

                // Run Humanise
                const humanised = await GroqClient.humaniseLatex(
                    request.text,
                    settings.groqApiKey,
                    settings.academicStyle || 'formal',
                    'moderate'
                );

                // Run Originality Scan
                const scan = await GroqClient.scanOriginalityAndPlagiarism(
                    request.text,
                    humanised.revisedText,
                    settings.groqApiKey
                );

                sendResponse({
                    originalText: humanised.originalText,
                    revisedText: humanised.revisedText,
                    protectedCount: humanised.protectedCount,
                    modelUsed: humanised.modelUsed,
                    aiDetectionPercentage: scan.aiDetectionPercentage,
                    plagiarismPercentage: scan.plagiarismPercentage,
                    verdict: scan.verdict
                });
            } catch (err) {
                sendResponse({ error: err.message });
            }
        })();
        return true; // Keep message channel open for async response
    }
});
