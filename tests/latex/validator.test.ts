/**
 * Tests for the LaTeX validator.
 */

import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import { validateLatexStructure } from '../../src/latex/validator';

describe('LaTeX Validator', () => {

    it('should pass valid LaTeX', () => {
        const result = validateLatexStructure('This is {valid} LaTeX $x = 1$ text.');
        assert.ok(result.valid, `Expected valid, errors: ${result.errors.join('; ')}`);
    });

    it('should detect unbalanced braces (unclosed)', () => {
        const result = validateLatexStructure('Missing close {brace here.');
        assert.ok(!result.valid);
        assert.ok(result.errors.some(e => e.includes('Unbalanced braces')));
    });

    it('should detect unbalanced braces (extra close)', () => {
        const result = validateLatexStructure('Extra close} here.');
        assert.ok(!result.valid);
        assert.ok(result.errors.some(e => e.includes('Unbalanced braces')));
    });

    it('should detect mismatched environments', () => {
        const result = validateLatexStructure('\\begin{equation}\nx = 1\n\\end{align}');
        assert.ok(!result.valid);
        assert.ok(result.errors.some(e => e.includes('Mismatched environment')));
    });

    it('should detect unclosed environments', () => {
        const result = validateLatexStructure('\\begin{equation}\nx = 1\n');
        assert.ok(!result.valid);
        assert.ok(result.errors.some(e => e.includes('Unclosed environment')));
    });

    it('should detect unclosed inline math', () => {
        const result = validateLatexStructure('The value $x is missing close.');
        assert.ok(!result.valid);
        assert.ok(result.errors.some(e => e.includes('inline math')));
    });

    it('should detect unclosed display math', () => {
        const result = validateLatexStructure('$$E = mc^2');
        assert.ok(!result.valid);
        assert.ok(result.errors.some(e => e.includes('display math')));
    });

    it('should pass valid nested environments', () => {
        const input = '\\begin{table}\n\\begin{tabular}{cc}\na & b\n\\end{tabular}\n\\end{table}';
        const result = validateLatexStructure(input);
        assert.ok(result.valid, `Expected valid: ${result.errors.join('; ')}`);
    });

    it('should handle escaped braces', () => {
        const result = validateLatexStructure('The set \\{1, 2, 3\\} is finite.');
        assert.ok(result.valid, `Expected valid: ${result.errors.join('; ')}`);
    });
});
