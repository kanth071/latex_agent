/**
 * Tests for the LaTeX section parser and text utilities.
 */

import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import { parseSections, getContextAround } from '../../src/latex/parser';
import { detectSectionType, splitIntoChunks, estimateTokenCount, normalizeWhitespace } from '../../src/utils/textUtils';

describe('LaTeX Section Parser & Text Utils', () => {

    it('should detect sections in LaTeX document', () => {
        const latex = `
\\begin{abstract}
This paper presents a novel approach.
\\end{abstract}

\\section{Introduction}
Introduction text goes here.

\\section{Related Work}
Previous works are discussed.

\\section{Proposed Methodology}
Detailed algorithmic formulation.

\\section{Experimental Results}
Numerical benchmarks.

\\section{Conclusion}
Final remarks.
`;
        const sections = parseSections(latex);
        assert.ok(sections.length >= 6, `Expected at least 6 sections, got ${sections.length}`);
        
        const types = sections.map(s => s.type);
        assert.ok(types.includes('abstract'));
        assert.ok(types.includes('introduction'));
        assert.ok(types.includes('literature_review'));
        assert.ok(types.includes('methodology'));
        assert.ok(types.includes('results'));
        assert.ok(types.includes('conclusion'));
    });

    it('should get context around selection correctly', () => {
        const fullDoc = 'Prefix preamble before selection. Selected body text to be improved. Suffix trailing text after selection.';
        const start = fullDoc.indexOf('Selected');
        const end = start + 'Selected body text to be improved.'.length;

        const context = getContextAround(fullDoc, start, end, 50);
        assert.equal(context.selected, 'Selected body text to be improved.');
        assert.ok(context.before.includes('Prefix preamble'));
        assert.ok(context.after.includes('Suffix trailing'));
    });

    it('should estimate token counts reasonably', () => {
        const text = 'This is a sample sentence with several words.';
        const count = estimateTokenCount(text);
        assert.ok(count > 0 && count < 25);
    });

    it('should split large text into chunks along paragraph boundaries', () => {
        const p1 = 'Paragraph 1: Lorem ipsum dolor sit amet, consectetur adipiscing elit.'.repeat(5);
        const p2 = 'Paragraph 2: Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.'.repeat(5);
        const combined = `${p1}\n\n${p2}`;

        const chunks = splitIntoChunks(combined, 50); // Small token limit
        assert.ok(chunks.length >= 2, 'Should split into multiple chunks');
        assert.ok(chunks.some(c => c.includes('Paragraph 1')));
        assert.ok(chunks.some(c => c.includes('Paragraph 2')));
    });

    it('should normalize whitespace while keeping paragraph structure', () => {
        const dirty = 'Sentence   with   spaces.\n\n\n\nNext    paragraph.';
        const clean = normalizeWhitespace(dirty);
        assert.equal(clean, 'Sentence with spaces.\n\nNext paragraph.');
    });

    it('should detect section type by keywords', () => {
        assert.equal(detectSectionType('In this paper, we propose...', '\\section{Introduction}'), 'introduction');
        assert.equal(detectSectionType('We evaluate against baselines...', '\\section{Experiments}'), 'results');
        assert.equal(detectSectionType('In conclusion, our method...', '\\section{Conclusion}'), 'conclusion');
    });
});
