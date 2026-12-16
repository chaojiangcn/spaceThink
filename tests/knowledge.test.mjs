import assert from 'node:assert/strict';
import test from 'node:test';
import { parseNodeKnowledgeResponse } from '../lib/knowledge.ts';

test('parses a structured knowledge card', () => {
  const result = parseNodeKnowledgeResponse(JSON.stringify({ summary: '  A concise summary.  ', conclusions: ['One', 'Two'], openQuestions: ['What next?'], concepts: ['Concept A'] }));
  assert.deepEqual(result, { summary: 'A concise summary.', conclusions: ['One', 'Two'], openQuestions: ['What next?'], concepts: ['Concept A'] });
});

test('cleans duplicate and invalid list items', () => {
  const result = parseNodeKnowledgeResponse(JSON.stringify({ summary: 'Summary', conclusions: ['A', 'A', 3, ' B '], concepts: [] }));
  assert.deepEqual(result.conclusions, ['A', 'B']);
});

test('rejects responses without a usable summary', () => {
  assert.throws(() => parseNodeKnowledgeResponse('{"conclusions":["A"]}'), /摘要为空/);
  assert.throws(() => parseNodeKnowledgeResponse('not json'), /有效的 JSON/);
});