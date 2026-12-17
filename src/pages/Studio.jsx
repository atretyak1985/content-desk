import { useEffect, useRef, useState } from 'react';

const MODES = [
  { id: 'interview', label: 'Інтерв\'ю', hint: 'Claude ставить одне питання за раз, ти відповідаєш' },
  { id: 'research', label: 'Ресерч', hint: 'Пошук у вебі: що вже писали інші, з посиланнями' },
  { id: 'topics', label: 'Теми і заголовки', hint: '2-3 теми з напругою і варіанти заголовків' },
  { id: 'draft', label: 'Чернетка', hint: 'Зібрати статтю з твоїх відповідей, з позначеними припущеннями' },
];

export default function Studio({ state }) {
  const projects = Object.values(state.studio).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const [current, setCurrent] = useState(projects[0] && projects[0].id);
  const [title, setTitle] = useState('');
  const project = current && state.studio[current];

  async function create() {
    const id = await window.desk.studioCreate(title);
    setTitle('');
    setCurrent(id);
  }

  return (
    <div className="studio">
      <div className="studiolist">
        <h1>Нова стаття</h1>
        <div className="row">
          <input className="grow" placeholder="Робоча назва або тема" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && create()} />
          <button onClick={create}>Створити</button>
        </div>
        {projects.map((p) => (
          <button key={p.id} className={`nav ${current === p.id ? 'active' : ''}`} onClick={() => setCurrent(p.id)}>
            {p.title}
          </button>
        ))}
      </div>
      {project ? <Project project={project} hasKey={state.hasApiKey} /> : <p className="muted">Створи статтю, щоб почати інтерв'ю.</p>}
    </div>
  );
}

function Project({ project, hasKey }) {
  const [mode, setMode] = useState('interview');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const end = useRef(null);

  useEffect(() => { end.current && end.current.scrollIntoView({ behavior: 'smooth' }); }, [project.messages.length, busy]);

  async function send() {
    setBusy(true);
    setError('');
    const t = text;
    setText('');
    try {
      await window.desk.studioSend(project.id, mode, t);
    } catch (e) {
      setText(t);
      setError(String(e.message || e));
    }
    setBusy(false);
  }

  return (
    <div className="project">
      <header className="pagehead">
        <h2>{project.title}</h2>
        <div className="row">
          {project.draft && <button className="secondary" onClick={() => navigator.clipboard.writeText(project.draft)}>Скопіювати чернетку</button>}
          <button className="secondary" onClick={() => confirm('Видалити цю статтю з застосунку?') && window.desk.studioDelete(project.id)}>Видалити</button>
        </div>
      </header>
      <div className="chat">
        {project.messages.length === 0 && <p className="muted">Почни з інтерв'ю: натисни «Надіслати» з порожнім полем, і Claude поставить перше питання. Або встав свій сирий текст.</p>}
        {project.messages.map((m, i) => (
          <div key={i} className={`bubble ${m.role}`}>
            <div className="muted small">{m.role === 'user' ? 'Ти' : 'Claude'} · {MODES.find((x) => x.id === m.mode)?.label}</div>
            <div className="pre">{m.content}</div>
          </div>
        ))}
        {busy && <div className="bubble assistant muted">Думаю...</div>}
        <div ref={end} />
      </div>
      {project.sources && project.sources.length > 0 && (
        <details className="sources">
          <summary>Джерела з ресерчу ({project.sources.length})</summary>
          {project.sources.map((s, i) => (
            <div key={i}><a href="#" onClick={(e) => { e.preventDefault(); window.desk.openExternal(s.url); }}>{s.title || s.url}</a></div>
          ))}
        </details>
      )}
      <div className="composer">
        <div className="tabs">
          {MODES.map((m) => (
            <button key={m.id} title={m.hint} className={`tab ${mode === m.id ? 'active' : ''}`} onClick={() => setMode(m.id)}>{m.label}</button>
          ))}
        </div>
        <p className="muted small">{MODES.find((m) => m.id === mode).hint}</p>
        <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="Твоя відповідь, сирий текст або уточнення" onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === 'Enter' && send()} />
        <div className="row">
          <button disabled={busy || !hasKey} onClick={send}>{busy ? 'Чекаю...' : 'Надіслати (Cmd+Enter)'}</button>
          {!hasKey && <span className="muted small">Потрібен ключ Anthropic API в налаштуваннях.</span>}
        </div>
        {error && <p className="err">{error}</p>}
      </div>
    </div>
  );
}
