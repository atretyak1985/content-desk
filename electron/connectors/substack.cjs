// Substack: reads the author's posts with stats and the comments under them,
// through the signed-in session. Endpoints were checked by hand on 2026-12-12
// (post_management/published, post/{id}/comments, reader/feed/profile).
const { sessionFetchJson, openLoginWindow, openReplyWindow, sleep } = require('./browser.cjs');
const { pendingFromTree } = require('../pending.cjs');

const name = 'substack';

async function login() {
  await openLoginWindow('https://substack.com/sign-in');
}

async function isSignedIn(settings) {
  try {
    await sessionFetchJson(`https://${settings.substackPublication}/api/v1/post_management/published?offset=0&limit=1&order_by=post_date&order_direction=desc`);
    return true;
  } catch (_) {
    return false;
  }
}

function postUrl(pub, p) {
  return p.canonical_url || `https://${pub}/p/${p.slug}`;
}

async function listPosts(pub) {
  const posts = [];
  for (let offset = 0; offset < 200; offset += 25) {
    const page = await sessionFetchJson(
      `https://${pub}/api/v1/post_management/published?offset=${offset}&limit=25&order_by=post_date&order_direction=desc`
    );
    const items = page.posts || page || [];
    posts.push(...items);
    if (items.length < 25) break;
    await sleep(600);
  }
  return posts;
}

function normalizeComment(c) {
  return {
    id: String(c.id),
    authorId: c.user_id,
    authorName: c.name || c.handle || 'Someone',
    text: c.body || '',
    date: c.date,
    children: (c.children || []).map(normalizeComment),
  };
}

async function scan(settings) {
  const pub = settings.substackPublication;
  const me = Number(settings.substackUserId);
  const posts = await listPosts(pub);
  const articles = [];
  const pending = [];

  for (const p of posts) {
    const s = p.stats || {};
    const article = {
      platform: name,
      id: String(p.id),
      title: p.title,
      subtitle: p.subtitle || '',
      url: postUrl(pub, p),
      publishedAt: p.post_date,
      kind: p.type || 'newsletter',
      stats: {
        views: s.views ?? null,
        sent: s.sent ?? null,
        opens: s.opened ?? s.opens ?? null,
        openRate: s.open_rate ?? null,
        reactions: p.reaction_count ?? s.reactions ?? null,
        comments: p.comment_count ?? null,
        shares: s.shares ?? null,
        signups: s.signups ?? null,
      },
    };
    articles.push(article);

    if ((p.comment_count || 0) > 0) {
      const data = await sessionFetchJson(`https://${pub}/api/v1/post/${p.id}/comments?all_comments=true&sort=newest_first`);
      const tree = (data.comments || []).map(normalizeComment);
      for (const item of pendingFromTree(tree, (c) => Number(c.authorId) === me)) {
        pending.push({
          id: `comment:${item.comment.id}`,
          kind: 'comment',
          title: `Comment on "${p.title}"`,
          author: item.comment.authorName,
          text: item.comment.text,
          date: item.comment.date,
          url: `${article.url.replace(/\/$/, '')}/comment/${item.comment.id}`,
          context: { postTitle: p.title, postUrl: article.url, thread: item.thread },
          reply: { postId: p.id, parentId: item.comment.id },
        });
      }
      await sleep(500);
    }
  }
  return { articles, pending };
}

// Prefill for Substack's comment box (a textarea on the comment page).
function prefill(text) {
  const btn = [...document.querySelectorAll('button')].find((b) => /^reply$/i.test(b.innerText.trim()));
  if (btn) btn.click();
  const box = document.querySelector('textarea');
  if (!box) return false;
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
  setter.call(box, text);
  box.dispatchEvent(new Event('input', { bubbles: true }));
  box.focus();
  return true;
}

async function reply(item, text) {
  return openReplyWindow(item.url, text, prefill);
}

module.exports = { name, label: 'Substack', login, isSignedIn, scan, reply };
