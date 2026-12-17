import { useMemo, useState } from 'react';

const COLS = [
  { k: 'views', label: 'Перегляди' },
  { k: 'opens', label: 'Відкриття' },
  { k: 'reactions', label: 'Реакції' },
  { k: 'comments', label: 'Коменти' },
  { k: 'shares', label: 'Поширення' },
];

export default function Articles({ state }) {
  const [platform, setPlatform] = useState('substack');
  const [query, setQuery] = useState('');

  const history = useMemo(() => {
    const h = {};
    for (const s of state.statsHistory) (h[s.key] ||= []).push(s);
    return h;
  }, [state.statsHistory]);

  const list = Object.values(state.articles)
    .filter((a) => a.platform === platform)
    .filter((a) => !query || (a.title || '').toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')) || 0);

  const total = (k) => list.reduce((s, a) => s + ((a.stats && a.stats[k]) || 0), 0);
  const cols = platform === 'linkedin' ? COLS.filter((c) => c.k !== 'opens') : COLS;

  return (
    <div>
      <header className="pagehead">
        <h1>Статті і статистика</h1>
        <div className="tabs">
          {['substack', 'linkedin'].map((p) => (
            <button key={p} className={`tab ${platform === p ? 'active' : ''}`} onClick={() => setPlatform(p)}>
              {p === 'substack' ? 'Substack' : 'LinkedIn'}
            </button>
          ))}
        </div>
      </header>
      <div className="totals">
        <div className="total"><span>{list.length}</span>публікацій</div>
        {cols.map((c) => (
          <div key={c.k} className="total"><span>{total(c.k).toLocaleString('uk-UA')}</span>{c.label.toLowerCase()}</div>
        ))}
      </div>
      <input className="search" placeholder="Пошук за назвою" value={query} onChange={(e) => setQuery(e.target.value)} />
      {list.length === 0 && <p className="muted">Даних ще немає. Підключи акаунт і запусти сканування.</p>}
      {list.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th>Назва</th>
              <th>Дата</th>
              {cols.map((c) => <th key={c.k} className="num">{c.label}</th>)}
              <th>Динаміка переглядів</th>
            </tr>
          </thead>
          <tbody>
            {list.map((a) => {
              const h = history[a.key] || [];
              const prev = h.length > 1 ? h[h.length - 2] : null;
              return (
                <tr key={a.key}>
                  <td>
                    <a href="#" onClick={(e) => { e.preventDefault(); window.desk.openExternal(a.url); }}>{a.title}</a>
                    <div className="muted small">{a.kind}</div>
                  </td>
                  <td className="nowrap">{a.publishedAt ? new Date(a.publishedAt).toLocaleDateString('uk-UA') : a.age || ''}</td>
                  {cols.map((c) => {
                    const v = a.stats ? a.stats[c.k] : null;
                    const d = prev && v != null && prev[c.k] != null ? v - prev[c.k] : 0;
                    return (
                      <td key={c.k} className="num">
                        {v == null ? '' : v.toLocaleString('uk-UA')}
                        {d > 0 && <span className="delta">+{d}</span>}
                      </td>
                    );
                  })}
                  <td><Spark points={h.map((s) => s.views || 0)} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <p className="muted small">Застосунок зберігає знімок цифр після кожного сканування, тому динаміка з'являється з другого сканування.</p>
    </div>
  );
}

function Spark({ points }) {
  if (points.length < 2) return <span className="muted small">мало даних</span>;
  const w = 110, h = 26;
  const max = Math.max(...points), min = Math.min(...points);
  const span = max - min || 1;
  const d = points.map((p, i) => `${(i / (points.length - 1)) * w},${h - ((p - min) / span) * (h - 4) - 2}`).join(' ');
  return (
    <svg width={w} height={h} className="spark" aria-label={`від ${min} до ${max}`}>
      <polyline points={d} fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}
