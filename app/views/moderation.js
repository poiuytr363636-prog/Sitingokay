'use client';

import { useEffect, useState } from 'react';
import { Ban, MicOff, Trash2, X } from 'lucide-react';
import { Notice, duration, request, useResource } from './shared';

const terms = [['10 минут', 10], ['1 час', 60], ['1 день', 1440], ['7 дней', 10080], ['30 дней', 43200], ['Навсегда', 0]];
const units = [['минут', 1], ['часов', 60], ['дней', 1440]];
const longest = 525600;

const groups = [
  { type: 'mute', title: 'Мут', hint: 'читает, но не пишет', icon: MicOff, field: 'muted' },
  { type: 'ban', title: 'Бан', hint: 'чат полностью закрыт', icon: Ban, field: 'banned' },
];

export function remaining(seconds) {
  return seconds < 0 ? 'навсегда' : `ещё ${duration(seconds)}`;
}

export default function Moderation({ player, onClose, onChange }) {
  const { data, error, reload } = useResource(`/api/admin/moderate?uid=${player.uid}`);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState({ text: '', tone: 'success' });
  const [amount, setAmount] = useState('30');
  const [unit, setUnit] = useState(1);
  const custom = Math.round(Number(amount) * unit);
  const valid = custom >= 1 && custom <= longest;
  const label = `${amount} ${units.find(([, value]) => value === unit)[0]}`;

  useEffect(() => {
    const close = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose]);

  async function run(body, describe) {
    setBusy(true);
    try {
      const response = await request('/api/admin/moderate', 'POST', { uid: player.uid, ...body });
      setResult({ text: describe(response), tone: 'success' });
      await reload();
      onChange?.();
    } catch (failure) {
      setResult({ text: failure.message, tone: 'danger' });
    }
    setBusy(false);
  }

  function purge() {
    if (!window.confirm(`Удалить все сообщения игрока ${player.name}?`)) return;
    run({ action: 'purge' }, (response) => `Удалено сообщений: ${response.removed}`);
  }

  return <div className="backdrop" onClick={onClose}>
    <div className="card dialog" role="dialog" aria-modal="true" aria-label={`Действия с игроком ${player.name}`} onClick={(event) => event.stopPropagation()}>
      <div className="dialog-head">
        <div><h2>{player.name}</h2><p className="muted">Roblox ID {player.uid}</p></div>
        <button className="icon-button" onClick={onClose} aria-label="Закрыть" autoFocus><X size={17} /></button>
      </div>
      {groups.map(({ type, title, hint, icon: Icon, field }) => <section key={type}>
        <div className="dialog-label"><Icon size={15} /><strong>{title}</strong><span className="muted">{hint}</span>{data?.[field] ? <span className="badge danger">{remaining(data[field])}</span> : null}</div>
        <div className="terms">
          {terms.map(([text, minutes]) => <button key={text} className="button" disabled={busy} onClick={() => run({ action: 'punish', type, minutes }, () => `${title} выдан: ${text.toLowerCase()}`)}>{text}</button>)}
          {data?.[field] ? <button className="button primary" disabled={busy} onClick={() => run({ action: 'pardon', type }, () => `${title} снят`)}>Снять</button> : null}
        </div>
        <div className="custom-term">
          <input type="number" min="1" value={amount} onChange={(event) => setAmount(event.target.value)} aria-label={`Свой срок: ${title.toLowerCase()}`} />
          <select value={unit} onChange={(event) => setUnit(Number(event.target.value))} aria-label="Единица времени">{units.map(([text, value]) => <option key={value} value={value}>{text}</option>)}</select>
          <button className="button primary" disabled={busy || !valid} onClick={() => run({ action: 'punish', type, minutes: custom }, () => `${title} выдан: ${label}`)}>{title} на этот срок</button>
        </div>
      </section>)}
      <button className="button danger" disabled={busy} onClick={purge}><Trash2 size={15} />Удалить все его сообщения</button>
      <Notice text={result.text || error} tone={result.text ? result.tone : 'danger'} />
    </div>
  </div>;
}
