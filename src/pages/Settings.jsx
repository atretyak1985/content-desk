import { useState } from 'react';
import { timeAgo } from '../App.jsx';

export default function Settings({ state }) {
  const s = state.settings;
  const [key, setKey] = useState('');
  const [keyMsg, setKeyMsg] = useState('');
  const [form, setForm] = useState({
    linkedinProfile: s.linkedinProfile,
    substackPublication: s.substackPublication,
    substackUserId: s.substackUserId,
    substackHours: s.scanIntervalHours.substack,
    linkedinHours: s.scanIntervalHours.linkedin,
    model: s.model,
    voiceNotes: s.voiceNotes,
  });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function saveKey(value) {
    setKeyMsg('Перевіряю ключ...');
    try {
      await window.desk.setApiKey(value);
      setKey('');
      setKeyMsg(value ? 'Ключ працює і збережений у Keychain.' : 'Ключ видалено.');
    } catch (e) {
      setKeyMsg(`Не вийшло: ${e.message || e}`);
    }
  }

  function save() {
    window.desk.saveSettings({
      linkedinProfile: form.linkedinProfile.trim(),
      substackPublication: form.substackPublication.trim(),
      substackUserId: Number(form.substackUserId),
      scanIntervalHours: { substack: Number(form.substackHours), linkedin: Number(form.linkedinHours) },
      model: form.model.trim(),
      voiceNotes: form.voiceNotes,
    });
  }

  return (
    <div className="settings">
      <h1>Акаунти і налаштування</h1>

      <section className="card pad">
        <h3>Акаунти</h3>
        <p className="muted small">Вхід відкривається у вікні застосунку. Сесія зберігається тільки на цьому Mac, пароль застосунок не бачить.</p>
        {[
          { id: 'substack', label: 'Substack' },
          { id: 'linkedin', label: 'LinkedIn' },
        ].map((p) => {
          const sc = state.scans[p.id] || {};
          return (
            <div className="row" key={p.id}>
              <b className="w120">{p.label}</b>
              <span className="grow muted small">
                {sc.ok ? `останнє сканування ${timeAgo(sc.at)}: ${sc.counts.articles} публікацій, ${sc.counts.pending} чекають` : sc.error ? `помилка: ${sc.error}` : 'ще не підключено'}
              </span>
              <button className="secondary" onClick={() => window.desk.login(p.id)}>Увійти</button>
              <button className="secondary" disabled={state.running.includes(p.id)} onClick={() => window.desk.scan(p.id)}>Сканувати</button>
            </div>
          );
        })}
      </section>

      <section className="card pad">
        <h3>Claude</h3>
        <p className="muted small">{state.hasApiKey ? 'Ключ Anthropic API збережений.' : 'Ключа ще немає. Його можна створити на platform.claude.com.'}</p>
        <div className="row">
          <input className="grow" type="password" placeholder="sk-ant-..." value={key} onChange={(e) => setKey(e.target.value)} />
          <button disabled={!key} onClick={() => saveKey(key)}>Зберегти ключ</button>
          {state.hasApiKey && <button className="secondary" onClick={() => saveKey('')}>Видалити</button>}
        </div>
        {keyMsg && <p className="small">{keyMsg}</p>}
        <label>Модель<input value={form.model} onChange={set('model')} /></label>
        <label>Додаткові правила голосу (підуть у кожну чернетку)
          <textarea rows={4} value={form.voiceNotes} onChange={set('voiceNotes')} />
        </label>
      </section>

      <section className="card pad">
        <h3>Джерела і розклад</h3>
        <label>LinkedIn профіль (частина адреси після /in/)<input value={form.linkedinProfile} onChange={set('linkedinProfile')} /></label>
        <label>Substack публікація<input value={form.substackPublication} onChange={set('substackPublication')} /></label>
        <label>Substack user id<input value={form.substackUserId} onChange={set('substackUserId')} /></label>
        <div className="row">
          <label className="grow">Сканувати Substack кожні, год<input type="number" min="0" value={form.substackHours} onChange={set('substackHours')} /></label>
          <label className="grow">Сканувати LinkedIn кожні, год<input type="number" min="0" value={form.linkedinHours} onChange={set('linkedinHours')} /></label>
        </div>
        <p className="muted small">0 вимикає автоматичне сканування. LinkedIn краще не сканувати частіше, ніж кілька разів на день.</p>
        <button onClick={save}>Зберегти</button>
      </section>
    </div>
  );
}
