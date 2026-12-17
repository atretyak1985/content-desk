const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const fs = require('fs');
const path = require('path');
const { Store } = require('../electron/store.cjs');

test('stats history records only changes, inbox keeps dismissed flag', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'desk-'));
  const s = new Store(dir);
  s.upsertArticle({ platform: 'substack', id: '1', title: 'A', stats: { views: 10 } });
  s.upsertArticle({ platform: 'substack', id: '1', title: 'A', stats: { views: 10 } });
  s.upsertArticle({ platform: 'substack', id: '1', title: 'A', stats: { views: 12 } });
  assert.strictEqual(s.data.statsHistory.length, 2);

  s.replaceInbox('substack', [{ id: 'x', text: 'hi' }, { id: 'y', text: 'yo' }]);
  s.data.inbox['substack:x'].dismissed = true;
  s.replaceInbox('substack', [{ id: 'x', text: 'hi' }]);
  assert.deepStrictEqual(Object.keys(s.data.inbox), ['substack:x']);
  assert.strictEqual(s.data.inbox['substack:x'].dismissed, true);
  s.save();
  assert.strictEqual(new Store(dir).data.statsHistory.length, 2);
});
