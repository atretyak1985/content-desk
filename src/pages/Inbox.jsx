import { useState } from 'react';

export default function Inbox({ state }) {
  const [showDismissed, setShowDismissed] = useState(false);
  const items = Object.values(state.inbox)
    .filter((i) => showDismissed || !i.dismissed)
    .sort((a, b) => String(b.date || b.firstSeen).localeCompare(String(a.date || a.firstSeen)));

  return (
    <div>
      <header className="pagehead">
        <h1>Чекає на мене</h1>
        <label className="check">
          <input type="checkbox" checked={showDismissed} onChange={(e) => setShowDismissed(e.target.checked)} /> показати приховані
        </label>
      </header>
      {items.length === 0 && <p className="muted">Нічого не чекає. Якщо ти ще не підключив акаунти, зроби це в налаштуваннях.</p>}
      {items.map((i) => (
        <Item key={i.key} item={i} drafts={state.drafts[i.key] || []} hasKey={state.hasApiKey} />
      ))}
    </div>
  );
}

function Item({ item, drafts, hasKey }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(item.lastReplyText || '');
  const [instruction, setInstruction] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  async function draft() {
    setBusy('draft');
    setError('');
    try {
      const v = await window.desk.draft(item.key, instruction);
      if (v[0]) setText(v[0]);
    } catch (e) {
      setError(String(e.message || e));
    }
    setBusy('');
  }

  async function publish() {
    setBusy('publish');
    setError('');
    try {
      const r = await window.desk.publish(item.key, text);
      setNote(r.filled ? 'Відкрив вікно і вставив текст. Перевір і натисни кнопку публікації на сайті.' : 'Відкрив вікно, текст у буфері обміну. Встав його і натисни кнопку публікації на сайті.');
    } catch (e) {
      setError(String(e.message || e));
    }
    setBusy('');
  }

  const thread = (item.context && item.context.thread) || [];

  return (
    <div className={`card ${item.dismissed ? 'dim' : ''}`}>
      <div className="cardhead" onClick={() => setOpen(!open)}>
        <span className={`pill ${item.platform}`}>{item.platform === 'substack' ? 'Substack' : 'LinkedIn'}</span>
        <span className="pill kind">{{ comment: 'коментар', message: 'повідомлення', reply: 'відповідь' }[item.kind] || item.kind}</span>
        <div className="grow">
          <div className="title">{item.author ? `${item.author}: ` : ''}{item.text.slice(0, 160)}</div>
          <div className="muted small">{item.title}</div>
        </div>
      </div>
      {open && (
        <div className="cardbody">
          {thread.length > 1 && (
            <div className="thread">
              {thread.map((m, idx) => (
                <div key={idx} className={`msg ${m.mine ? 'mine' : ''}`}>
                  <b>{m.mine ? 'Ти' : m.author || 'Хтось'}:</b> {m.text}
                </div>
              ))}
            </div>
          )}
          {thread.length <= 1 && <p className="fulltext">{item.text}</p>}
          <div className="row">
            <input className="grow" placeholder="Підказка для чернетки, наприклад: згадай хук з лімітом" value={instruction} onChange={(e) => setInstruction(e.target.value)} />
            <button disabled={!hasKey || busy} onClick={draft}>{busy === 'draft' ? 'Пишу...' : 'Згенерувати відповідь'}</button>
          </div>
          {!hasKey && <p className="muted small">Щоб генерувати, додай ключ Anthropic API в налаштуваннях.</p>}
          {drafts.length > 1 && (
            <div className="variants">
              {drafts.map((d, idx) => (
                <button key={idx} className="secondary small" onClick={() => setText(d.text)}>Варіант {idx + 1}</button>
              ))}
            </div>
          )}
          <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder="Текст відповіді" />
          {/\[ASK ANDRII|SHOW ANDRII/.test(text) && <p className="warn">У чернетці є місце, де потрібен твій факт або рішення. Заміни його перед публікацією.</p>}
          <div className="row">
            <button disabled={!text.trim() || busy || /\[ASK ANDRII|SHOW ANDRII/.test(text)} onClick={publish}>
              {busy === 'publish' ? 'Відкриваю...' : 'Опублікувати'}
            </button>
            <button className="secondary" onClick={() => window.desk.openExternal(item.url)}>Відкрити в браузері</button>
            <button className="secondary" onClick={() => window.desk.dismiss(item.key, !item.dismissed)}>{item.dismissed ? 'Повернути' : 'Приховати'}</button>
          </div>
          {note && <p className="ok">{note}</p>}
          {error && <p className="err">{error}</p>}
        </div>
      )}
    </div>
  );
}
