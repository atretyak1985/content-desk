// Simple JSON store in the app's user data folder. One file, written atomically.
const fs = require('fs');
const path = require('path');

const DEFAULT_DATA = {
  settings: {
    linkedinProfile: 'andrii-tretiak-azon5',
    substackPublication: 'swarmery.substack.com',
    substackUserId: 162196024,
    scanIntervalHours: { substack: 3, linkedin: 8 },
    model: 'claude-opus-5-5',
    voiceNotes: '',
  },
  secrets: {}, // encrypted with Electron safeStorage, base64
  articles: {}, // key `${platform}:${id}` -> article
  statsHistory: [], // { key, at, views, opens, reactions, comments, shares }
  inbox: {}, // key `${platform}:${id}` -> pending item
  drafts: {}, // inbox key -> [{ text, createdAt }]
  studio: {}, // project id -> { title, messages, research, draft }
  scans: {}, // platform -> { at, ok, error, counts }
};

class Store {
  constructor(dir) {
    this.file = path.join(dir, 'content-desk.json');
    this.data = structuredClone(DEFAULT_DATA);
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.data = { ...this.data, ...raw, settings: { ...this.data.settings, ...(raw.settings || {}) } };
    } catch (_) {
      // first run or unreadable file: start clean
    }
  }

  save() {
    const tmp = this.file + '.tmp';
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file);
  }

  upsertArticle(a) {
    const key = `${a.platform}:${a.id}`;
    const prev = this.data.articles[key] || {};
    this.data.articles[key] = { ...prev, ...a, key, updatedAt: new Date().toISOString() };
    if (a.stats) {
      const last = [...this.data.statsHistory].reverse().find((s) => s.key === key);
      const same = last && Object.keys(a.stats).every((k) => last[k] === a.stats[k]);
      if (!same) this.data.statsHistory.push({ key, at: new Date().toISOString(), ...a.stats });
    }
  }

  // Replace the pending items of one platform with a fresh scan result,
  // but keep local state (dismissed, drafts) for items that are still pending.
  replaceInbox(platform, items) {
    const next = {};
    for (const [k, v] of Object.entries(this.data.inbox)) {
      if (v.platform !== platform) next[k] = v;
    }
    for (const it of items) {
      const key = `${platform}:${it.id}`;
      const prev = this.data.inbox[key] || {};
      next[key] = { ...it, platform, key, dismissed: prev.dismissed || false, firstSeen: prev.firstSeen || new Date().toISOString() };
    }
    this.data.inbox = next;
  }
}

module.exports = { Store, DEFAULT_DATA };
