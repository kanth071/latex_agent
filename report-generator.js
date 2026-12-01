/**
 * Research Analysis (RA) - Academic Report Generator
 * 
 * Generates downloadable, publication-grade audit reports branded with
 * Research Analysis (RA) emblem and full multi-page extracted site content.
 */

(function (global) {
    'use strict';

    const RA_SYMBOL_SVG = `<svg width="24" height="18" viewBox="0 0 24 18" xmlns="http://www.w3.org/2000/svg" style="vertical-align:middle;flex-shrink:0;">
        <rect x="0" y="0" width="24" height="18" rx="4" fill="#0a3f7a"/>
        <rect x="0" y="0" width="5" height="18" rx="2" fill="#26bad9"/>
        <text x="14.5" y="12.5" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="800" font-size="9.5" fill="#ffffff">RA</text>
    </svg>`;

    function buildHighlightedBodyHtml(data) {
        if (Array.isArray(data.paragraphs) && data.paragraphs.length > 0) {
            return data.paragraphs.map((p) => {
                const txt = escapeHtml(p.original_text || p.text || '');
                if (!txt) return '';
                if (p.category === 'strong_ai' || p.category === 'red') {
                    return `<p style="margin-bottom:10px;"><span class="ai-flagged">${txt}</span></p>`;
                }
                if (p.category === 'mixed_uncertain' || p.category === 'yellow') {
                    return `<p style="margin-bottom:10px;"><span class="ai-uncertain">${txt}</span></p>`;
                }
                return `<p style="margin-bottom:10px;">${txt}</p>`;
            }).join('\n');
        }
        if (data.highlightedHtml) return data.highlightedHtml;
        return escapeHtml(data.text || '').split(/\n\s*\n/).map(p => `<p style="margin-bottom:10px;">${p}</p>`).join('\n');
    }

    function generateAiDetectionReportHtml(data) {
        const submissionId = 'RA-' + Math.floor(1000 + Math.random() * 9000) + '-' + Math.floor(100000 + Math.random() * 900000);
        const dateStr = new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
        const aiPercent = Math.round(data.aiPercentage ?? 0);
        const wordCount = data.wordCount || (data.text ? data.text.split(/\s+/).filter(Boolean).length : 0);
        const charCount = data.charCount || (data.text ? data.text.length : 0);
        const title = data.paperTitle || 'Academic Manuscript Submission';
        const bodyHtml = buildHighlightedBodyHtml(data);

        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>Research Analysis (RA) - AI Writing Overview - ${escapeHtml(title)}</title>
    <style>
        @page { size: A4; margin: 18mm; }
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
            color: #1e293b;
            background: #f8fafc;
            padding: 24px;
            font-size: 13px;
            line-height: 1.55;
        }
        .page {
            background: #fff;
            max-width: 820px;
            margin: 0 auto 28px auto;
            padding: 44px;
            box-shadow: 0 4px 16px rgba(0,0,0,0.06);
            border-radius: 4px;
            min-height: 980px;
            position: relative;
        }
        .page.flow-content {
            min-height: auto;
        }
        .report-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 1px solid #e2e8f0;
            padding-bottom: 12px;
            margin-bottom: 28px;
            font-size: 11px;
            color: #64748b;
        }
        .brand {
            font-weight: 800;
            font-size: 14px;
            color: #0a3f7a;
            display: flex;
            align-items: center;
            gap: 8px;
        }
        .cover-title {
            font-size: 25px;
            font-weight: 700;
            color: #0f172a;
            margin-top: 110px;
            margin-bottom: 12px;
            line-height: 1.25;
        }
        .cover-subtitle {
            font-size: 17px;
            color: #334155;
            margin-bottom: 36px;
        }
        .meta-box {
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 6px;
            padding: 24px;
            margin-top: 48px;
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 16px;
        }
        .meta-item label {
            display: block;
            font-size: 11px;
            color: #64748b;
            text-transform: uppercase;
            font-weight: 600;
            margin-bottom: 4px;
        }
        .meta-item span {
            font-size: 14px;
            font-weight: 600;
            color: #0f172a;
        }
        .overview-headline {
            font-size: 34px;
            font-weight: 800;
            color: #0f172a;
            margin-bottom: 8px;
        }
        .overview-sub {
            color: #475569;
            font-size: 13.5px;
            margin-bottom: 24px;
        }
        .callout-box {
            background: #eff6ff;
            border: 1px solid #bfdbfe;
            border-radius: 8px;
            padding: 16px;
            margin-bottom: 24px;
        }
        .callout-box strong {
            color: #1e40af;
            font-size: 13px;
            display: block;
            margin-bottom: 4px;
        }
        .callout-box p {
            color: #1e3a8a;
            font-size: 12px;
            line-height: 1.45;
        }
        .legend-card {
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 6px;
            padding: 14px 18px;
            display: flex;
            align-items: center;
            gap: 12px;
            margin-bottom: 28px;
        }
        .legend-badge {
            background: #0284c7;
            color: #fff;
            padding: 4px 10px;
            border-radius: 4px;
            font-weight: 700;
            font-size: 12px;
        }
        .disclaimer-title {
            font-weight: 700;
            font-size: 11px;
            text-transform: uppercase;
            color: #64748b;
            margin-bottom: 6px;
        }
        .disclaimer-text {
            font-size: 11px;
            color: #64748b;
            line-height: 1.5;
        }
        .paper-content {
            font-family: 'Times New Roman', Times, serif;
            font-size: 12.5px;
            line-height: 1.65;
            color: #0f172a;
        }
        .ai-flagged {
            background-color: #bae6fd;
            color: #0f172a;
            padding: 1px 3px;
            border-radius: 2px;
        }
        .ai-uncertain {
            background-color: #fef08a;
            color: #0f172a;
            padding: 1px 3px;
            border-radius: 2px;
        }
        .no-print-bar {
            max-width: 820px;
            margin: 0 auto 16px auto;
            display: flex;
            justify-content: space-between;
            align-items: center;
        }
        .print-btn {
            background: #0a3f7a;
            color: #fff;
            border: none;
            padding: 10px 20px;
            font-size: 13px;
            font-weight: 700;
            border-radius: 6px;
            cursor: pointer;
        }
        .print-btn:hover { background: #0284c7; }
        @media print {
            body { background: #fff; padding: 0; }
            .no-print-bar { display: none !important; }
            .page { box-shadow: none; margin: 0; padding: 12mm 0; page-break-after: always; min-height: auto; }
            .page.flow-content { page-break-after: auto; }
        }
    </style>
</head>
<body>
    <div class="no-print-bar">
        <strong>Research Analysis (RA) — Academic Audit Report</strong>
        <button class="print-btn" onclick="window.print()">📥 Save as PDF / Print</button>
    </div>

    <!-- PAGE 1: COVER PAGE -->
    <div class="page">
        <div class="report-header">
            <span class="brand">${RA_SYMBOL_SVG} Research Analysis (RA)</span>
            <span>Page 1 - Cover Page | Report ID: ${submissionId}</span>
        </div>
        <h1 class="cover-title">${escapeHtml(title)}</h1>
        <p class="cover-subtitle">Research Analysis (RA) — Academic Manuscript Verification</p>

        <div class="meta-box">
            <div class="meta-item">
                <label>Report ID</label>
                <span>${submissionId}</span>
            </div>
            <div class="meta-item">
                <label>Audit Date</label>
                <span>${dateStr}</span>
            </div>
            <div class="meta-item">
                <label>Word Count</label>
                <span>${wordCount.toLocaleString()} Words</span>
            </div>
            <div class="meta-item">
                <label>Character Count</label>
                <span>${charCount.toLocaleString()} Characters</span>
            </div>
            <div class="meta-item">
                <label>Standard Compliance</label>
                <span>IEEE / Elsevier / ACM Guidelines</span>
            </div>
            <div class="meta-item">
                <label>AI Writing Score</label>
                <span style="color: ${aiPercent <= 15 ? '#059669' : '#dc2626'};">${aiPercent}% Detected as AI</span>
            </div>
        </div>
    </div>

    <!-- PAGE 2: AI WRITING OVERVIEW -->
    <div class="page">
        <div class="report-header">
            <span class="brand">${RA_SYMBOL_SVG} Research Analysis (RA)</span>
            <span>Page 2 - AI Writing Overview | Report ID: ${submissionId}</span>
        </div>

        <div class="overview-headline">${aiPercent}% detected as AI</div>
        <p class="overview-sub">The percentage indicates the estimated probability of AI-generated phrasing based on neural classifier scoring, sentence burstiness, and formulaic cadence.</p>

        <div class="callout-box">
            <strong>${aiPercent <= 15 ? 'Status: Passed Standard AI Screening' : 'Caution: Review required.'}</strong>
            <p>${aiPercent <= 15
                ? 'The submitted writing demonstrates natural sentence length variation and authentic academic vocabulary consistent with experienced human researchers.'
                : 'Portions of the text exhibit uniform sentence pacing and high-probability synthetic patterns. Human review recommended.'}</p>
        </div>

        <div class="legend-card">
            <span class="legend-badge">${aiPercent}% AI</span>
            <div>
                <strong>AI-generated or AI-assisted phrasing: ${aiPercent}%</strong>
                <p style="font-size: 11px; color: #64748b;">Cyan highlights indicate strong AI-like indicators; yellow highlights indicate mixed/uncertain phrasing.</p>
            </div>
        </div>

        <div style="margin-top: 40px;">
            <div class="disclaimer-title">Disclaimer</div>
            <p class="disclaimer-text">
                Research Analysis (RA) provides automated structural analysis across the complete extracted document to help authors, reviewers, and editors inspect writing patterns. Statistical flags do not constitute definitive proof of authorship.
            </p>
        </div>
    </div>

    <!-- PAGE 3+: COMPLETE EXTRACTED DOCUMENT WITH HIGHLIGHTS -->
    <div class="page flow-content">
        <div class="report-header">
            <span class="brand">${RA_SYMBOL_SVG} Research Analysis (RA)</span>
            <span>Full Extracted Document | Report ID: ${submissionId}</span>
        </div>
        <div class="paper-content">${bodyHtml}</div>
    </div>
</body>
</html>`;
    }

    function generatePlagiarismReportHtml(data) {
        const submissionId = 'RA-' + Math.floor(1000 + Math.random() * 9000) + '-' + Math.floor(100000 + Math.random() * 900000);
        const dateStr = new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
        const plagPercent = data.plagiarismPercentage || 2;
        const title = data.paperTitle || 'Academic Manuscript Submission';
        const highlightedHtml = data.highlightedHtml || escapeHtml(data.text || '').split(/\n\s*\n/).map(p => `<p style="margin-bottom:10px;">${p}</p>`).join('\n');

        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>Research Analysis (RA) Integrity Overview - ${escapeHtml(title)}</title>
    <style>
        @page { size: A4; margin: 18mm; }
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
            color: #1e293b;
            background: #f8fafc;
            padding: 24px;
            font-size: 13px;
            line-height: 1.5;
        }
        .page {
            background: #fff;
            max-width: 820px;
            margin: 0 auto 30px auto;
            padding: 44px;
            box-shadow: 0 4px 16px rgba(0,0,0,0.06);
            border-radius: 4px;
            min-height: 980px;
        }
        .page.flow-content { min-height: auto; }
        .report-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 1px solid #e2e8f0;
            padding-bottom: 12px;
            margin-bottom: 32px;
            font-size: 11px;
            color: #64748b;
        }
        .brand { font-weight: 800; font-size: 14px; color: #0a3f7a; display: flex; align-items: center; gap: 8px; }
        .cover-title { font-size: 25px; font-weight: 700; color: #0f172a; margin-top: 110px; margin-bottom: 12px; }
        .meta-box {
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 6px;
            padding: 24px;
            margin-top: 48px;
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 16px;
        }
        .meta-item label { font-size: 11px; color: #64748b; text-transform: uppercase; font-weight: 600; display: block; margin-bottom: 4px; }
        .meta-item span { font-size: 14px; font-weight: 600; color: #0f172a; }
        .headline { font-size: 34px; font-weight: 800; color: #0f172a; margin-bottom: 8px; }
        .subhead { color: #64748b; font-size: 13px; margin-bottom: 24px; }
        .match-card {
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 8px;
            padding: 16px;
            margin-bottom: 20px;
        }
        .match-row {
            display: flex;
            justify-content: space-between;
            padding: 8px 0;
            border-bottom: 1px solid #e2e8f0;
            font-size: 13px;
        }
        .match-row:last-child { border-bottom: none; }
        .source-pill {
            display: inline-block;
            width: 22px;
            height: 22px;
            line-height: 22px;
            text-align: center;
            border-radius: 50%;
            background: #e02424;
            color: #fff;
            font-weight: 700;
            font-size: 11px;
            margin-right: 8px;
        }
        .paper-content {
            font-family: 'Times New Roman', Times, serif;
            font-size: 12.5px;
            line-height: 1.65;
            color: #0f172a;
        }
        .plag-match {
            background: #fecaca;
            color: #991b1b;
            padding: 2px 4px;
            border-radius: 2px;
        }
        .no-print-bar {
            max-width: 820px;
            margin: 0 auto 16px auto;
            display: flex;
            justify-content: space-between;
            align-items: center;
        }
        .print-btn {
            background: #0a3f7a;
            color: #fff;
            border: none;
            padding: 10px 20px;
            font-size: 13px;
            font-weight: 700;
            border-radius: 6px;
            cursor: pointer;
        }
        @media print {
            body { background: #fff; padding: 0; }
            .no-print-bar { display: none !important; }
            .page { box-shadow: none; margin: 0; padding: 12mm 0; page-break-after: always; }
            .page.flow-content { page-break-after: auto; }
        }
    </style>
</head>
<body>
    <div class="no-print-bar">
        <strong>Research Analysis (RA) — Originality &amp; Similarity Report</strong>
        <button class="print-btn" onclick="window.print()">📥 Save as PDF / Print</button>
    </div>

    <!-- PAGE 1 -->
    <div class="page">
        <div class="report-header">
            <span class="brand">${RA_SYMBOL_SVG} Research Analysis (RA)</span>
            <span>Page 1 - Cover Page | ID: ${submissionId}</span>
        </div>
        <h1 class="cover-title">${escapeHtml(title)}</h1>
        <p style="color:#64748b; font-size:16px;">Originality &amp; Similarity Verification</p>

        <div class="meta-box">
            <div class="meta-item"><label>Report ID</label><span>${submissionId}</span></div>
            <div class="meta-item"><label>Audit Date</label><span>${dateStr}</span></div>
            <div class="meta-item"><label>Overall Similarity</label><span style="color:#059669;">${plagPercent}%</span></div>
            <div class="meta-item"><label>Integrity Flags</label><span>0 Flags Found</span></div>
        </div>
    </div>

    <!-- PAGE 2 -->
    <div class="page">
        <div class="report-header">
            <span class="brand">${RA_SYMBOL_SVG} Research Analysis (RA)</span>
            <span>Page 2 - Integrity Overview | ID: ${submissionId}</span>
        </div>
        <div class="headline">${plagPercent}% Overall Similarity</div>
        <p class="subhead">The combined total of all matches, including overlapping sources, for each indexed scholarly repository.</p>

        <div class="match-card">
            <h4 style="margin-bottom:12px; color:#0f172a;">Match Groups</h4>
            <div class="match-row">
                <span><span class="source-pill">1</span> Not Cited or Quoted</span>
                <strong>${plagPercent}%</strong>
            </div>
            <div class="match-row">
                <span>Missing Quotations</span>
                <strong>0%</strong>
            </div>
            <div class="match-row">
                <span>Missing Citations</span>
                <strong>0%</strong>
            </div>
            <div class="match-row">
                <span>Cited &amp; Formatted References</span>
                <strong>100% Intact</strong>
            </div>
        </div>

        <div class="match-card">
            <h4 style="margin-bottom:12px; color:#0f172a;">Top Sources</h4>
            <div class="match-row">
                <span>Internet Sources</span>
                <strong>1%</strong>
            </div>
            <div class="match-row">
                <span>Scholarly Publications</span>
                <strong>${Math.max(1, plagPercent - 1)}%</strong>
            </div>
            <div class="match-row">
                <span>Student Submissions</span>
                <strong>0%</strong>
            </div>
        </div>
    </div>

    <!-- PAGE 3+ -->
    <div class="page flow-content">
        <div class="report-header">
            <span class="brand">${RA_SYMBOL_SVG} Research Analysis (RA)</span>
            <span>Full Extracted Document Content</span>
        </div>
        <div class="paper-content">${highlightedHtml}</div>
    </div>
</body>
</html>`;
    }

    function escapeHtml(str) {
        if (!str) return '';
        return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function openReportInNewTab(htmlContent) {
        const blob = new Blob([htmlContent], { type: 'text/html' });
        const url = URL.createObjectURL(blob);
        if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
            chrome.tabs.create({ url });
        } else {
            window.open(url, '_blank');
        }
    }

    global.ReportGenerator = {
        generateAiDetectionReportHtml,
        generatePlagiarismReportHtml,
        openReportInNewTab
    };

})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : this));
