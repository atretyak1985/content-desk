// LinkedIn: no public API for this, so the app loads pages in a hidden window of the
// signed-in session and reads them. Scans are rare on purpose (see settings).
// Selectors change often; each extractor falls back to plain text heuristics.
const { scrapePage, openLoginWindow, openReplyWindow, sleep } = require('./browser.cjs');

const name = 'linkedin';

async function login() {
  await openLoginWindow('https://www.linkedin.com/login');
}

async function isSignedIn() {
  const { finalUrl } = await scrapePage('https://www.linkedin.com/feed/', () => true, { waitMs: 2500 });
  return !/login|authwall|checkpoint/.test(finalUrl);
}

// Runs inside the page: posts on /recent-activity/all/
function extractPosts() {
  const num = (s) => {
    if (!s) return null;
    const m = String(s).replace(/,/g, '').match(/([\d.]+)\s*([KkMm])?/);
    if (!m) return null;
    let n = parseFloat(m[1]);
    if (/k/i.test(m[2] || '')) n *= 1000;
    if (/m/i.test(m[2] || '')) n *= 1000000;
    return Math.round(n);
  };
  const nodes = [...document.querySelectorAll('[data-urn^="urn:li:activity:"]')];
  return nodes.map((n) => {
    const urn = n.getAttribute('data-urn');
    const all = n.innerText || '';
    const textEl = n.querySelector('.update-components-text, .feed-shared-inline-show-more-text, .feed-shared-text');
    const text = (textEl ? textEl.innerText : all).trim();
    const reposted = /reposted this|reposted/i.test((n.querySelector('.update-components-header') || {}).innerText || '');
    const articleLink = [...n.querySelectorAll('a[href*="/pulse/"]')].map((a) => a.href)[0] || null;
    const linkOut = [...n.querySelectorAll('a[href]')].map((a) => a.href).find((h) => /substack\.com/.test(h)) || null;
    const reactionsEl = n.querySelector('.social-details-social-counts__reactions-count, [data-test-id="social-actions__reaction-count"]');
    const commentsMatch = all.match(/([\d,.]+[KkMm]?)\s+comments?/i);
    const repostsMatch = all.match(/([\d,.]+[KkMm]?)\s+reposts?/i);
    const impMatch = all.match(/([\d,.]+[KkMm]?)\s+impressions?/i);
    const timeEl = n.querySelector('.update-components-actor__sub-description, time');
    return {
      urn,
      text: text.slice(0, 3000),
      reposted,
      articleLink,
      linkOut,
      age: timeEl ? timeEl.innerText.split('•')[0].trim() : '',
      reactions: num(reactionsEl && reactionsEl.innerText),
      comments: num(commentsMatch && commentsMatch[1]),
      reposts: num(repostsMatch && repostsMatch[1]),
      impressions: num(impMatch && impMatch[1]),
    };
  });
}

// Runs inside a post page: comments with nested replies.
function extractComments(myHandle) {
  const isMe = (el) => [...el.querySelectorAll(':scope a[href*="/in/"]')].slice(0, 2).some((a) => a.href.includes(`/in/${myHandle}`));
  const top = [...document.querySelectorAll('article.comments-comment-entity, article.comments-comment-item')].filter(
    (a) => !a.parentElement.closest('article.comments-comment-entity, article.comments-comment-item')
  );
  const read = (a) => {
    const author = (a.querySelector('.comments-comment-meta__description-title, .comments-post-meta__name-text') || {}).innerText || 'Someone';
    const text = (a.querySelector('.comments-comment-item__main-content, .update-components-text') || {}).innerText || '';
    const id = a.getAttribute('data-id') || a.id || '';
    return { id, authorName: author.trim().split('\n')[0], text: text.trim(), mine: isMe(a) };
  };
  return top.map((a) => {
    const c = read(a);
    const replies = [...a.querySelectorAll('article.comments-comment-entity, article.comments-comment-item')].map(read);
    return { ...c, replies };
  });
}

// Runs inside /messaging/: unread conversations.
function extractUnreadMessages() {
  const cards = [...document.querySelectorAll('li.msg-conversation-listitem, .msg-conversation-card')];
  return cards
    .filter((c) => c.querySelector('.msg-conversation-card__convo-item--unread, .notification-badge, .msg-conversation-card__unread-count') || /unread/i.test(c.className))
    .map((c) => {
      const link = c.querySelector('a[href*="/messaging/thread/"]');
      return {
        id: link ? link.href.split('/thread/')[1].replace(/\/.*/, '') : (c.innerText || '').slice(0, 40),
        author: ((c.querySelector('.msg-conversation-listitem__participant-names, h3') || {}).innerText || '').trim(),
        text: ((c.querySelector('.msg-conversation-card__message-snippet, p') || {}).innerText || '').trim(),
        url: link ? link.href : 'https://www.linkedin.com/messaging/',
      };
    });
}

// Runs inside /notifications/: replies to my comments and mentions on other people's posts.
function extractNotifications() {
  const cards = [...document.querySelectorAll('article, .nt-card')];
  return cards
    .map((c) => {
      const t = (c.innerText || '').replace(/\s+/g, ' ').trim();
      const link = [...c.querySelectorAll('a[href]')].map((a) => a.href).find((h) => /feed\/update|commentUrn|comment/.test(h));
      return { text: t, url: link || null };
    })
    .filter((n) => n.url && /replied to your comment|mentioned you|відповів|згадав/i.test(n.text))
    .map((n) => ({ id: n.url.slice(-80), text: n.text.slice(0, 500), url: n.url }));
}

async function scan(settings) {
  const handle = settings.linkedinProfile;
  const { finalUrl, data: posts } = await scrapePage(
    `https://www.linkedin.com/in/${handle}/recent-activity/all/`,
    extractPosts,
    { scrolls: 6 }
  );
  if (/login|authwall|checkpoint/.test(finalUrl)) throw new Error('LinkedIn: not signed in');

  const own = posts.filter((p) => p.urn && !p.reposted);
  const articles = own.map((p) => ({
    platform: name,
    id: p.urn,
    title: p.text.split('\n')[0].slice(0, 140) || '(no text)',
    url: p.articleLink || `https://www.linkedin.com/feed/update/${p.urn}/`,
    kind: p.articleLink ? 'article' : p.linkOut ? 'link post' : 'post',
    age: p.age,
    excerpt: p.text.slice(0, 600),
    stats: { views: p.impressions, reactions: p.reactions, comments: p.comments, shares: p.reposts },
  }));

  const pending = [];
  // Open only posts that have comments, newest first, capped to keep the scan light.
  for (const p of own.filter((x) => (x.comments || 0) > 0).slice(0, 12)) {
    const url = `https://www.linkedin.com/feed/update/${p.urn}/`;
    const { data: comments } = await scrapePage(url, extractComments, { scrolls: 2, arg: handle });
    for (const c of comments) {
      if (c.mine || c.replies.some((r) => r.mine)) continue;
      pending.push({
        id: `comment:${p.urn}:${c.id || c.text.slice(0, 40)}`,
        kind: 'comment',
        title: `Comment on: ${p.text.split('\n')[0].slice(0, 80)}`,
        author: c.authorName,
        text: c.text,
        url,
        context: {
          postText: p.text,
          postUrl: url,
          thread: [{ author: c.authorName, text: c.text, mine: false }, ...c.replies.map((r) => ({ author: r.authorName, text: r.text, mine: r.mine }))],
        },
      });
    }
    await sleep(2000 + Math.random() * 2000);
  }

  const { data: messages } = await scrapePage('https://www.linkedin.com/messaging/', extractUnreadMessages, { waitMs: 5000 });
  for (const m of messages) {
    pending.push({ id: `message:${m.id}`, kind: 'message', title: `Message from ${m.author}`, author: m.author, text: m.text, url: m.url, context: { thread: [{ author: m.author, text: m.text }] } });
  }

  const { data: notes } = await scrapePage('https://www.linkedin.com/notifications/', extractNotifications, { scrolls: 1 });
  for (const n of notes) {
    pending.push({ id: `notification:${n.id}`, kind: 'reply', title: 'Reply or mention on another post', author: '', text: n.text, url: n.url, context: { thread: [{ author: '', text: n.text }] } });
  }

  return { articles, pending };
}

// Prefill for LinkedIn's comment and message editors (contenteditable).
function prefill(text) {
  const box =
    document.querySelector('.msg-form__contenteditable') ||
    document.querySelector('.comments-comment-box-comment__text-editor .ql-editor') ||
    document.querySelector('[contenteditable="true"]');
  if (!box) return false;
  box.focus();
  document.execCommand('insertText', false, text);
  return true;
}

async function reply(item, text) {
  return openReplyWindow(item.url, text, prefill);
}

module.exports = { name, label: 'LinkedIn', login, isSignedIn, scan, reply };
