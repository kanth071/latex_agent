/**
 * Tests for the LaTeX tokenizer and protection engine.
 */

import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import { tokenize, TokenType, getProtectedTokens, getEditableText } from '../../src/latex/tokenizer';
import { protectLatex, restoreLatex, validateProtectedIntegrity } from '../../src/latex/protection';

describe('LaTeX Tokenizer', () => {

    it('should tokenize plain text as editable', () => {
        const tokens = tokenize('This is plain text.');
        assert.equal(tokens.length, 1);
        assert.equal(tokens[0].type, TokenType.Text);
        assert.equal(tokens[0].isProtected, false);
    });

    it('should protect inline math $...$', () => {
        const tokens = tokenize('The value $x^2 + y^2 = r^2$ is important.');
        const protectedTokens = getProtectedTokens(tokens);
        assert.equal(protectedTokens.length, 1);
        assert.equal(protectedTokens[0].content, '$x^2 + y^2 = r^2$');
        assert.equal(protectedTokens[0].type, TokenType.InlineMath);
    });

    it('should protect display math $$...$$', () => {
        const tokens = tokenize('Consider:\n$$E = mc^2$$\nas derived.');
        const protectedTokens = getProtectedTokens(tokens);
        assert.equal(protectedTokens.length, 1);
        assert.equal(protectedTokens[0].content, '$$E = mc^2$$');
        assert.equal(protectedTokens[0].type, TokenType.DisplayMath);
    });

    it('should protect \\( ... \\) inline math', () => {
        const tokens = tokenize('The variable \\(x\\) is used here.');
        const protectedTokens = getProtectedTokens(tokens);
        assert.equal(protectedTokens.length, 1);
        assert.equal(protectedTokens[0].content, '\\(x\\)');
    });

    it('should protect \\[ ... \\] display math', () => {
        const tokens = tokenize('We have:\n\\[a + b = c\\]\n');
        const protectedTokens = getProtectedTokens(tokens);
        assert.equal(protectedTokens.length, 1);
        assert.equal(protectedTokens[0].content, '\\[a + b = c\\]');
    });

    it('should protect \\cite commands', () => {
        const tokens = tokenize('As shown in \\cite{smith2024}, the results are clear.');
        const protectedTokens = getProtectedTokens(tokens);
        assert.ok(protectedTokens.some(t => t.content === '\\cite{smith2024}'));
    });

    it('should protect \\ref commands', () => {
        const tokens = tokenize('See Figure \\ref{fig:architecture} for details.');
        const protectedTokens = getProtectedTokens(tokens);
        assert.ok(protectedTokens.some(t => t.content === '\\ref{fig:architecture}'));
    });

    it('should protect \\label commands', () => {
        const tokens = tokenize('\\label{eq:model}');
        const protectedTokens = getProtectedTokens(tokens);
        assert.ok(protectedTokens.some(t => t.content === '\\label{eq:model}'));
    });

    it('should protect equation environments', () => {
        const input = 'Before\n\\begin{equation}\nE = mc^2\n\\end{equation}\nAfter';
        const tokens = tokenize(input);
        const protectedTokens = getProtectedTokens(tokens);
        assert.ok(protectedTokens.some(t =>
            t.type === TokenType.Environment &&
            t.name === 'equation' &&
            t.content.includes('E = mc^2')
        ));
    });

    it('should protect figure environments', () => {
        const input = '\\begin{figure}\n\\includegraphics{img.png}\n\\caption{A figure}\n\\end{figure}';
        const tokens = tokenize(input);
        const protectedTokens = getProtectedTokens(tokens);
        assert.ok(protectedTokens.some(t => t.name === 'figure'));
    });

    it('should protect table environments', () => {
        const input = '\\begin{table}\n\\begin{tabular}{cc}\na & b\n\\end{tabular}\n\\end{table}';
        const tokens = tokenize(input);
        const protectedTokens = getProtectedTokens(tokens);
        assert.ok(protectedTokens.some(t => t.name === 'table'));
    });

    it('should protect LaTeX comments', () => {
        const tokens = tokenize('Text here % this is a comment\nMore text');
        const protectedTokens = getProtectedTokens(tokens);
        assert.ok(protectedTokens.some(t => t.type === TokenType.Comment));
    });

    it('should handle multiple protected elements in one input', () => {
        const input = 'In \\cite{ref1}, the model $\\mathbf{x}$ achieves \\ref{tab:results}.';
        const tokens = tokenize(input);
        const protectedTokens = getProtectedTokens(tokens);
        assert.ok(protectedTokens.length >= 3, `Expected at least 3 protected tokens, got ${protectedTokens.length}`);
    });

    it('should correctly extract editable text', () => {
        const input = 'The model $x$ from \\cite{ref1} works well.';
        const tokens = tokenize(input);
        const editable = getEditableText(tokens);
        assert.ok(!editable.includes('$x$'), 'Editable text should not contain math');
        assert.ok(!editable.includes('\\cite{ref1}'), 'Editable text should not contain citations');
        assert.ok(editable.includes('The model'), 'Editable text should contain prose');
        assert.ok(editable.includes('works well.'), 'Editable text should contain prose');
    });
});

describe('LaTeX Protection', () => {

    it('should replace protected elements with placeholders', () => {
        const result = protectLatex('Value $x$ is from \\cite{ref1}.');
        assert.ok(result.processedText.includes('⟦RW'));
        assert.ok(!result.processedText.includes('$x$'));
        assert.ok(!result.processedText.includes('\\cite{ref1}'));
        assert.ok(result.protectedCount >= 2);
    });

    it('should restore placeholders to original content', () => {
        const input = 'Consider $E=mc^2$ in \\cite{einstein1905}.';
        const protection = protectLatex(input);

        // Simulate AI returning the text unchanged (with placeholders)
        const edited = protection.processedText;
        const { restored, missingPlaceholders } = restoreLatex(edited, protection.placeholderMap);

        assert.equal(missingPlaceholders.length, 0);
        assert.equal(restored, input);
    });

    it('should detect missing placeholders after editing', () => {
        const input = 'See \\cite{ref1} and $x$.';
        const protection = protectLatex(input);

        // Simulate AI dropping a placeholder
        const edited = protection.processedText.replace(/⟦RW\d+⟧/, '');
        const { restored, missingPlaceholders } = restoreLatex(edited, protection.placeholderMap);

        assert.ok(missingPlaceholders.length > 0, 'Should detect missing placeholder');
    });

    it('should validate protected integrity after restoration', () => {
        const input = 'The result $y = f(x)$ from \\cite{paper2024} is shown in \\ref{fig:1}.';
        const protection = protectLatex(input);
        const { restored } = restoreLatex(protection.processedText, protection.placeholderMap);
        const validation = validateProtectedIntegrity(protection.tokens, restored);

        assert.ok(validation.valid, `Validation should pass, but got: ${JSON.stringify(validation.details)}`);
    });

    it('should handle complex LaTeX with multiple environments', () => {
        const input = `
In this section, we describe the methodology.

\\begin{equation}
\\label{eq:loss}
L = \\sum_{i=1}^{N} (y_i - \\hat{y}_i)^2
\\end{equation}

As shown in Equation \\ref{eq:loss}, the loss function measures error.

\\begin{figure}
\\centering
\\includegraphics[width=0.8\\textwidth]{results.png}
\\caption{Results of our experiment}
\\label{fig:results}
\\end{figure}

The results in Figure \\ref{fig:results} demonstrate improvement over \\cite{baseline2023,improved2024}.
`;

        const protection = protectLatex(input);
        assert.ok(protection.protectedCount >= 5, `Expected at least 5 protected elements, got ${protection.protectedCount}`);

        // Restore and validate
        const { restored } = restoreLatex(protection.processedText, protection.placeholderMap);
        const validation = validateProtectedIntegrity(protection.tokens, restored);
        assert.ok(validation.valid, `Integrity should pass: ${validation.details.join('; ')}`);
    });
});
