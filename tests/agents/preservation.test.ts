/**
 * Tests for the preservation agent (deterministic token verification).
 */

import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import { tokenize } from '../../src/latex/tokenizer';
import { verifyPreservation, verifyTokenOrder } from '../../src/agents/preservationAgent';

describe('Preservation Agent', () => {

    it('should pass when all protected elements are present', () => {
        const input = 'The model $x$ uses \\cite{ref1} from \\ref{fig:1}.';
        const tokens = tokenize(input);
        const report = verifyPreservation(tokens, input);

        assert.ok(report.passed, `Should pass: ${report.issues.map(i => i.description).join('; ')}`);
        assert.equal(report.stats.missing, 0);
    });

    it('should fail when a citation is missing', () => {
        const input = 'The model $x$ uses \\cite{ref1}.';
        const tokens = tokenize(input);
        const corrupted = 'The model $x$ uses some reference.';
        const report = verifyPreservation(tokens, corrupted);

        assert.ok(!report.passed);
        assert.ok(report.stats.missing > 0);
        assert.ok(report.issues.some(i => i.type === 'missing_token'));
    });

    it('should fail when math is missing', () => {
        const input = 'Value $x^2$ is positive.';
        const tokens = tokenize(input);
        const corrupted = 'Value x squared is positive.';
        const report = verifyPreservation(tokens, corrupted);

        assert.ok(!report.passed);
    });

    it('should verify token order', () => {
        const input = 'First $a$, then $b$.';
        const tokens = tokenize(input);
        assert.ok(verifyTokenOrder(tokens, input));
    });

    it('should detect reordered tokens', () => {
        const input = 'First $a$, then $b$.';
        const tokens = tokenize(input);
        const reordered = 'First $b$, then $a$.';
        assert.ok(!verifyTokenOrder(tokens, reordered));
    });
});
