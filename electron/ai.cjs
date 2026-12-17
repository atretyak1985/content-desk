// Claude calls: reply drafts and the article studio (interview, research, draft).
const Anthropic = require('@anthropic-ai/sdk');

const VOICE = `You write for Andrii Tretiak, a CTO with 16+ years of experience who builds Swarmery,
his local system for running Claude Code agent sessions (plans with phases, interview planning,
an orchestrator, executor sub-agents, reviewer and verifier, auditors, hooks, skills, a session judge,
retros and a prediction learning loop). Texts go out under his name.

Voice rules:
- Plain language, longer explanatory sentences with ordinary connectors. No punchy one-liners, no literary polish. He is new to writing and must not sound polished.
- Rhetorical questions he answers himself and small digressions are fine.
- What happened is told in the past tense as a story; present tense only for how things work now.
- More about how it works and why, less about numbers for their own sake.
- No em dashes, no emoji, no jokes, no self-irony.
- No lists of three parallel items, no compliment to the author at the start, no summary at the end.
- English must be grammatically clean. Ukrainian only if the other person wrote in Ukrainian. Never Russian, even when replying to Russian.
- Swarmery may be named. Never name or describe his other projects so they can be recognized; say "on one of the projects", "in a mobile app", "in a payments service". No business logic, clients, prices, keys or private paths.
- Never invent facts, numbers or stories. If a fact is needed and not given, write [ASK ANDRII: ...] in its place.
- Every number needs its period and what was counted.
- Do not attribute opinions, feelings or plans to him that he has not expressed.`;

function client(apiKey) {
  return new Anthropic({ apiKey });
}

async function run(apiKey, model, { system, messages, tools, effort = 'medium', maxTokens = 32000 }) {
  const c = client(apiKey);
  let convo = [...messages];
  let finalText = '';
  for (let i = 0; i < 6; i++) {
    const stream = c.beta.messages.stream({
      model,
      max_tokens: maxTokens,
      system,
      messages: convo,
      tools,
      thinking: { type: 'adaptive' },
      output_config: { effort },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    });
    const msg = await stream.finalMessage();
    if (msg.stop_reason === 'refusal') throw new Error('Claude declined this request.');
    const text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    finalText += text;
    const sources = msg.content
      .filter((b) => b.type === 'web_search_tool_result' && Array.isArray(b.content))
      .flatMap((b) => b.content.map((r) => ({ title: r.title, url: r.url })));
    if (msg.stop_reason === 'pause_turn') {
      convo = [...convo, { role: 'assistant', content: msg.content }];
      continue;
    }
    return { text: finalText, sources, content: msg.content };
  }
  return { text: finalText, sources: [] };
}

function threadText(item) {
  const t = (item.context && item.context.thread) || [];
  return t.map((m) => `${m.mine ? 'Andrii' : m.author || 'Someone'}: ${m.text}`).join('\n\n');
}

async function draftReply(apiKey, settings, item, instruction = '') {
  const system = `${VOICE}

Task: draft a reply to a comment or message. First answer the person's specific point.
2 to 5 sentences, one or two thoughts, practical experience with Swarmery where it fits.
Link https://atretyak1985.github.io/swarmery/ only when it truly answers the question, usually not.
If the person asks about a fact that is not in the context, do not answer for Andrii: put [ASK ANDRII: ...].
Paid offers, pilots and partnerships: do not reply, write only "SHOW ANDRII: paid offer".
${settings.voiceNotes ? `\nExtra notes from Andrii:\n${settings.voiceNotes}` : ''}

Return exactly two variants separated by a line containing only "---". No preamble.`;
  const ctx = [
    `Platform: ${item.platform}`,
    item.context && item.context.postTitle ? `Post: ${item.context.postTitle} (${item.context.postUrl})` : '',
    item.context && item.context.postText ? `Post text:\n${item.context.postText}` : '',
    `Whole branch, oldest first:\n${threadText(item)}`,
    `Reply to: ${item.author}: ${item.text}`,
    instruction ? `Andrii's instruction for this reply: ${instruction}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
  const { text } = await run(apiKey, settings.model, { system, messages: [{ role: 'user', content: ctx }], effort: 'medium', maxTokens: 16000 });
  return text.split(/\n-{3,}\n/).map((s) => s.trim()).filter(Boolean);
}

const STUDIO_MODES = {
  interview: `You are interviewing Andrii to collect raw material for an article.
Ask exactly ONE question per turn, short, about concrete events: what happened, how he found out, what was before and after, where it is visible (commit, plan, file), numbers and their period.
Do not suggest answers. Do not write the article yet.`,
  research: `Research the topic on the web. Find what others have written, which common opinions exist, and where Andrii's experience could disagree.
Give sources with links. Do not restate a study's numbers more precisely than the study does. Keep it compact.`,
  topics: `Propose 2-3 article topics from the material. For each give the tension (what went wrong, what surprised, which rule failed, which common opinion did not match his experience),
3 title variants and 2 subtitle variants in the style of his published titles. Avoid repeating his published topics.`,
  draft: `Assemble an article draft from Andrii's answers in this conversation. Keep the order of his thoughts. Use his words where possible.
Layout: headings, a quote or two, inline links, a sources list at the end, a subscribe call specific to this article (not a generic one),
and a Midjourney prompt for a light, realistic cover whose idea reads at once.
Mark every sentence that is your assumption rather than his words or a fact with [ASSUMPTION]. State at the top whether it was assembled from his words or written from scratch.`,
};

async function studioTurn(apiKey, settings, project, mode, publishedTitles) {
  const system = `${VOICE}

${STUDIO_MODES[mode]}

Already published (do not repeat the topic, may link to): ${publishedTitles.join('; ') || 'unknown'}.
Talk to Andrii in Ukrainian, short. Article text itself is in English.`;
  const messages = project.messages.map((m) => ({ role: m.role, content: m.content }));
  const tools = mode === 'research' ? [{ type: 'web_search_20260318', name: 'web_search', max_uses: 8 }] : undefined;
  const effort = mode === 'draft' || mode === 'research' ? 'high' : 'medium';
  return run(apiKey, settings.model, { system, messages, tools, effort, maxTokens: mode === 'draft' ? 64000 : 16000 });
}

async function testKey(apiKey, model) {
  const { text } = await run(apiKey, model, { system: 'Reply with OK.', messages: [{ role: 'user', content: 'ping' }], effort: 'low', maxTokens: 1000 });
  return text;
}

module.exports = { draftReply, studioTurn, testKey, VOICE };
