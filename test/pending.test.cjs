const test = require('node:test');
const assert = require('node:assert');
const { pendingFromTree } = require('../electron/pending.cjs');

const me = 1;
const isMine = (c) => c.authorId === me;
const c = (id, authorId, children = []) => ({ id, authorId, authorName: `u${authorId}`, text: `t${id}`, children });

test('comment without my reply is pending', () => {
  const out = pendingFromTree([c('a', 2)], isMine);
  assert.deepStrictEqual(out.map((o) => o.comment.id), ['a']);
});

test('comment with my reply is not pending, but a follow-up to my reply is', () => {
  const tree = [c('a', 2, [c('b', 1, [c('c', 2)])])];
  const out = pendingFromTree(tree, isMine);
  assert.deepStrictEqual(out.map((o) => o.comment.id), ['c']);
  assert.strictEqual(out[0].thread.length, 3);
  assert.strictEqual(out[0].thread[1].mine, true);
});

test('my own comments are never pending', () => {
  assert.strictEqual(pendingFromTree([c('a', 1)], isMine).length, 0);
});
