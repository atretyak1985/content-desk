// Shared helpers: one persistent browser session for all social sites,
// a visible login window, and a hidden window that loads a page and runs an extractor.
const { BrowserWindow, session, clipboard } = require('electron');

const PARTITION = 'persist:social';
const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

function socialSession() {
  const ses = session.fromPartition(PARTITION);
  ses.setUserAgent(UA);
  return ses;
}

function openLoginWindow(url) {
  const win = new BrowserWindow({
    width: 1100,
    height: 860,
    title: 'Sign in',
    webPreferences: { session: socialSession(), contextIsolation: true, nodeIntegration: false },
  });
  win.loadURL(url);
  return new Promise((resolve) => win.on('closed', resolve));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Loads `url` in a hidden window, scrolls `scrolls` times, then evaluates `extractor`
// (a function serialized into the page, called with `arg`) and returns its result.
async function scrapePage(url, extractor, { scrolls = 0, waitMs = 4000, arg = null, show = false } = {}) {
  const win = new BrowserWindow({
    show,
    width: 1280,
    height: 1000,
    webPreferences: { session: socialSession(), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  try {
    await win.loadURL(url);
    await sleep(waitMs);
    for (let i = 0; i < scrolls; i++) {
      await win.webContents.executeJavaScript(
        `window.scrollTo(0, document.body.scrollHeight);
         [...document.querySelectorAll('button')].filter(b => /show more results|load more|see more comments|load previous/i.test(b.innerText)).slice(0,2).forEach(b => b.click());
         true`
      );
      await sleep(2500 + Math.random() * 1500);
    }
    const finalUrl = win.webContents.getURL();
    const data = await win.webContents.executeJavaScript(`(${extractor.toString()})(${JSON.stringify(arg)})`);
    return { finalUrl, data };
  } finally {
    win.destroy();
  }
}

// Opens the place where a reply goes, puts the text on the clipboard and tries to
// prefill the reply box. The user presses the site's own Post button.
async function openReplyWindow(url, text, prefill) {
  clipboard.writeText(text);
  const win = new BrowserWindow({
    width: 1100,
    height: 900,
    title: 'Reply: text is on the clipboard, press Post on the site',
    webPreferences: { session: socialSession(), contextIsolation: true, nodeIntegration: false },
  });
  await win.loadURL(url);
  await sleep(3500);
  let filled = false;
  if (prefill) {
    try {
      filled = await win.webContents.executeJavaScript(`(${prefill.toString()})(${JSON.stringify(text)})`);
    } catch (_) {
      filled = false;
    }
  }
  return { filled: Boolean(filled) };
}

async function sessionFetchJson(url, init = {}) {
  const res = await socialSession().fetch(url, {
    ...init,
    headers: { accept: 'application/json', ...(init.headers || {}) },
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  return res.json();
}

module.exports = { socialSession, openLoginWindow, scrapePage, openReplyWindow, sessionFetchJson, sleep, PARTITION };
