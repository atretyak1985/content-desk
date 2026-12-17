const { app, BrowserWindow, ipcMain, shell, safeStorage, Notification } = require('electron');
const path = require('path');
const { Store } = require('./store.cjs');
const ai = require('./ai.cjs');
const connectors = {
  substack: require('./connectors/substack.cjs'),
  linkedin: require('./connectors/linkedin.cjs'),
};

let store;
let win;
const running = new Set();

function createWindow() {
  win = new BrowserWindow({
    width: 1320,
    height: 900,
    minWidth: 980,
    minHeight: 640,
    title: 'Content Desk',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    backgroundColor: '#0f1115',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false },
  });
  if (process.env.VITE_DEV) win.loadURL('http://localhost:5173');
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

function apiKey() {
  const enc = store.data.secrets.anthropic;
  if (!enc) return process.env.ANTHROPIC_API_KEY || null;
  return safeStorage.decryptString(Buffer.from(enc, 'base64'));
}

function publicState() {
  const { secrets, ...rest } = store.data;
  return { ...rest, hasApiKey: Boolean(apiKey()), running: [...running] };
}

function push() {
  if (win && !win.isDestroyed()) win.webContents.send('state', publicState());
}

async function scan(platform) {
  if (running.has(platform)) return;
  running.add(platform);
  push();
  const before = Object.values(store.data.inbox).filter((i) => i.platform === platform).map((i) => i.key);
  try {
    const { articles, pending } = await connectors[platform].scan(store.data.settings);
    articles.forEach((a) => store.upsertArticle(a));
    store.replaceInbox(platform, pending);
    store.data.scans[platform] = { at: new Date().toISOString(), ok: true, counts: { articles: articles.length, pending: pending.length } };
    const fresh = pending.filter((p) => !before.includes(`${platform}:${p.id}`));
    if (fresh.length && Notification.isSupported()) {
      new Notification({ title: 'Content Desk', body: `${connectors[platform].label}: ${fresh.length} new waiting for you` }).show();
    }
  } catch (e) {
    store.data.scans[platform] = { ...(store.data.scans[platform] || {}), at: new Date().toISOString(), ok: false, error: String(e.message || e) };
  } finally {
    running.delete(platform);
    store.save();
    push();
  }
}

function scheduleScans() {
  const tick = () => {
    for (const p of Object.keys(connectors)) {
      const hours = store.data.settings.scanIntervalHours[p] || 6;
      const last = store.data.scans[p] && store.data.scans[p].at;
      if (hours > 0 && (!last || Date.now() - new Date(last).getTime() > hours * 3600 * 1000)) scan(p);
    }
  };
  setTimeout(tick, 15000);
  setInterval(tick, 15 * 60 * 1000);
}

function requireKey() {
  const key = apiKey();
  if (!key) throw new Error('Add your Anthropic API key in Settings first.');
  return key;
}

function registerIpc() {
  ipcMain.handle('state:get', () => publicState());

  ipcMain.handle('settings:save', (_e, patch) => {
    store.data.settings = { ...store.data.settings, ...patch };
    store.save();
    push();
  });

  ipcMain.handle('secrets:setApiKey', async (_e, key) => {
    if (!key) {
      delete store.data.secrets.anthropic;
    } else {
      await ai.testKey(key, store.data.settings.model);
      store.data.secrets.anthropic = safeStorage.encryptString(key).toString('base64');
    }
    store.save();
    push();
    return true;
  });

  ipcMain.handle('account:login', async (_e, platform) => {
    await connectors[platform].login();
    const ok = await connectors[platform].isSignedIn(store.data.settings);
    store.data.scans[platform] = { ...(store.data.scans[platform] || {}), signedIn: ok };
    store.save();
    push();
    if (ok) scan(platform);
    return ok;
  });

  ipcMain.handle('scan', async (_e, platform) => {
    const list = platform ? [platform] : Object.keys(connectors);
    await Promise.all(list.map(scan));
  });

  ipcMain.handle('inbox:dismiss', (_e, key, value = true) => {
    if (store.data.inbox[key]) store.data.inbox[key].dismissed = value;
    store.save();
    push();
  });

  ipcMain.handle('inbox:draft', async (_e, key, instruction) => {
    const item = store.data.inbox[key];
    const variants = await ai.draftReply(requireKey(), store.data.settings, item, instruction);
    store.data.drafts[key] = variants.map((text) => ({ text, createdAt: new Date().toISOString() }));
    store.save();
    push();
    return variants;
  });

  ipcMain.handle('inbox:publish', async (_e, key, text) => {
    const item = store.data.inbox[key];
    const res = await connectors[item.platform].reply(item, text);
    store.data.inbox[key].lastReplyText = text;
    store.data.inbox[key].replyOpenedAt = new Date().toISOString();
    store.save();
    push();
    return res;
  });

  ipcMain.handle('studio:create', (_e, title) => {
    const id = Date.now().toString(36);
    store.data.studio[id] = { id, title: title || 'New article', createdAt: new Date().toISOString(), messages: [], sources: [] };
    store.save();
    push();
    return id;
  });

  ipcMain.handle('studio:delete', (_e, id) => {
    delete store.data.studio[id];
    store.save();
    push();
  });

  ipcMain.handle('studio:send', async (_e, id, mode, text) => {
    const project = store.data.studio[id];
    const starter = { interview: "Почнімо інтерв'ю.", research: 'Зроби ресерч по темі.', topics: 'Запропонуй теми.', draft: 'Збери чернетку.' }[mode];
    project.messages.push({ role: 'user', content: text && text.trim() ? text : starter, mode, at: new Date().toISOString() });
    store.save();
    push();
    const published = Object.values(store.data.articles).filter((a) => a.platform === 'substack').map((a) => a.title);
    try {
      const res = await ai.studioTurn(requireKey(), store.data.settings, project, mode, published);
      project.messages.push({ role: 'assistant', content: res.text, mode, at: new Date().toISOString() });
      project.sources = [...(project.sources || []), ...(res.sources || [])];
      if (mode === 'draft') project.draft = res.text;
    } catch (e) {
      project.messages.pop();
      throw e;
    } finally {
      store.save();
      push();
    }
  });

  ipcMain.handle('open:external', (_e, url) => shell.openExternal(url));
}

app.whenReady().then(() => {
  store = new Store(app.getPath('userData'));
  registerIpc();
  createWindow();
  scheduleScans();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
