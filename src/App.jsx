import { useEffect, useState } from 'react';
import Articles from './pages/Articles.jsx';
import Inbox from './pages/Inbox.jsx';
import Studio from './pages/Studio.jsx';
import Settings from './pages/Settings.jsx';

const PAGES = [
  { id: 'inbox', label: 'Чекає на мене' },
  { id: 'articles', label: 'Статті і статистика' },
  { id: 'studio', label: 'Нова стаття' },
  { id: 'settings', label: 'Акаунти і налаштування' },
];

export default function App() {
  const [state, setState] = useState(null);
  const [page, setPage] = useState('inbox');

  useEffect(() => {
    window.desk.getState().then(setState);
    return window.desk.onState(setState);
  }, []);

  if (!state) return <div className="loading">Завантаження...</div>;

  const waiting = Object.values(state.inbox).filter((i) => !i.dismissed).length;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">Content Desk</div>
        {PAGES.map((p) => (
          <button key={p.id} className={`nav ${page === p.id ? 'active' : ''}`} onClick={() => setPage(p.id)}>
            {p.label}
            {p.id === 'inbox' && waiting > 0 && <span className="badge">{waiting}</span>}
          </button>
        ))}
        <div className="scanbox">
          {['substack', 'linkedin'].map((p) => (
            <ScanStatus key={p} platform={p} scan={state.scans[p]} running={state.running.includes(p)} />
          ))}
          <button className="secondary" disabled={state.running.length > 0} onClick={() => window.desk.scan()}>
            {state.running.length ? 'Сканую...' : 'Сканувати зараз'}
          </button>
        </div>
      </aside>
      <main className="main">
        {page === 'inbox' && <Inbox state={state} />}
        {page === 'articles' && <Articles state={state} />}
        {page === 'studio' && <Studio state={state} />}
        {page === 'settings' && <Settings state={state} />}
      </main>
    </div>
  );
}

function ScanStatus({ platform, scan, running }) {
  const label = platform === 'substack' ? 'Substack' : 'LinkedIn';
  let text = 'ще не сканувався';
  if (running) text = 'сканую...';
  else if (scan && scan.ok) text = `${timeAgo(scan.at)}`;
  else if (scan && scan.error) text = `помилка: ${scan.error}`;
  return (
    <div className={`scanline ${scan && scan.ok === false ? 'err' : ''}`} title={scan && scan.error}>
      <b>{label}</b> {text}
    </div>
  );
}

export function timeAgo(iso) {
  if (!iso) return '';
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'щойно';
  if (m < 60) return `${m} хв тому`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} год тому`;
  return `${Math.round(h / 24)} дн тому`;
}
