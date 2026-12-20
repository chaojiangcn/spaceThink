import assert from 'node:assert/strict';
import test from 'node:test';
import { layoutTree } from '../features/workspace/layoutTree.ts';

const conversation = (id, parentId = null, createdAt = 1) => ({ id, parentId, createdAt });

test('uses measured heights to keep sibling nodes separated', () => {
  const convs = [
    conversation('root'),
    conversation('child-a', 'root', 2),
    conversation('child-b', 'root', 3),
  ];
  const positions = layoutTree(convs, 440, 540, {
    root: 240,
    'child-a': 320,
    'child-b': 180,
  });

  assert.deepEqual(positions.get('child-a'), { x: 544, y: 0 });
  assert.deepEqual(positions.get('child-b'), { x: 544, y: 624 });
  assert.equal(positions.get('child-b').y - (positions.get('child-a').y + 540), 84);
  assert.equal(positions.get('root').y, 312);
});

test('centers a parent against a deep child subtree', () => {
  const convs = [
    conversation('root'),
    conversation('branch-a', 'root', 2),
    conversation('branch-b', 'root', 3),
    conversation('leaf', 'branch-a', 4),
  ];
  const positions = layoutTree(convs, 440, 540, {
    root: 200,
    'branch-a': 200,
    'branch-b': 220,
    leaf: 600,
  });

  assert.deepEqual(positions.get('leaf'), { x: 1088, y: 0 });
  assert.deepEqual(positions.get('branch-b'), { x: 544, y: 684 });
  assert.equal(positions.get('root').y, 342);
});

test('falls back to the base card height when no measurement exists', () => {
  const convs = [
    conversation('root'),
    conversation('first', 'root', 2),
    conversation('second', 'root', 3),
  ];
  const positions = layoutTree(convs, 440, 540, {});

  assert.deepEqual(positions.get('first'), { x: 544, y: 0 });
  assert.deepEqual(positions.get('second'), { x: 544, y: 624 });
  assert.equal(positions.get('root').y, 312);
});

test('keeps multiple roots in separate vertical blocks', () => {
  const convs = [conversation('root-a'), conversation('root-b', null, 2)];
  const positions = layoutTree(convs, 440, 540, {
    'root-a': 300,
    'root-b': 420,
  });

  assert.deepEqual(positions.get('root-a'), { x: 0, y: 0 });
  assert.deepEqual(positions.get('root-b'), { x: 0, y: 624 });
});

test('places orphaned legacy conversations without dropping them', () => {
  const convs = [conversation('root'), conversation('orphan', 'missing-parent', 2)];
  const positions = layoutTree(convs, 440, 540, { root: 300, orphan: 180 });

  assert.ok(positions.has('root'));
  assert.ok(positions.has('orphan'));
  assert.deepEqual(positions.get('orphan'), { x: 0, y: 624 });
});

test('clamps stale saved node heights to the rendered base card height', () => {
  const convs = [
    conversation('root'),
    conversation('child-a', 'root', 2),
    conversation('child-b', 'root', 3),
  ];
  const positions = layoutTree(convs, 440, 540, {
    root: 150,
    'child-a': 150,
    'child-b': 220,
  });

  assert.deepEqual(positions.get('child-a'), { x: 544, y: 0 });
  assert.deepEqual(positions.get('child-b'), { x: 544, y: 624 });
  assert.equal(positions.get('root').y, 312);
});
