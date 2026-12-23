'use client';

import { useEffect, useRef, useState } from 'react';
import { Gavel, KeyRound, LayoutGrid, List, Plus, RefreshCw, Search, X } from 'lucide-react';
import Moderation from './moderation';
import { CopyButton, Empty, Heading, Notice, duration, request, useResource } from './shared';

const confirmations = {
  revoke: 'Отозвать ключ? Игрок потеряет доступ, пока не возьмёт новый у бота.',
  reset: 'Сбросить привязку? Ключ будет отозван, а Discord можно будет привязать к другому Roblox.',
};

const filters = [
  ['all', 'Все', () => true],
  ['active', 'Активные', (entry) => entry.active],
  ['used', 'Привязанные', (entry) => Boolean(entry.uid)],
  ['expired', 'Неактивные', (entry) => !entry.active],
];

const terms = [['1 час', 1], ['1 день', 24], ['7 дней', 168], ['30 дней', 720]];

function Create({ temporary, onClose, onDone }) {
  const [discord, setDiscord] = useState('');
  const [label, setLabel] = useState('');
  const [hours, setHours] = useState(24);
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const close = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose]);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      setIssued(await request('/api/admin/keys', 'POST', temporary ? { label, hours, action: 'create' } : { discord: discord.trim(), action: 'create' }));
      onDone();
    } catch (failure) {
      setError(failure.message);
    }
    setBusy(false);
  }

  return <div className="backdrop" onClick={onClose}>
    <form className="card dialog" role="dialog" aria-modal="true" aria-label="Создать ключ" onClick={(event) => event.stopPropagation()} onSubmit={submit}>
      <div className="dialog-head">
        <div><h2>Создать ключ</h2><p className="muted">{temporary ? 'Временный, для одного игрока' : 'На 7 дней, для одного Discord'}</p></div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Закрыть"><X size={17} /></button>
      </div>
      {temporary ? <>
        <input value={label} onChange={(event) => { setLabel(event.target.value); setIssued(null); setCopied(false); }} maxLength={32} placeholder="Для кого (необязательно)" aria-label="Для кого ключ" autoFocus />
        <div className="terms">{terms.map(([text, value]) => <button type="button" key={value} className={value === hours ? 'button primary' : 'button'} aria-pressed={value === hours} onClick={() => { setHours(value); setIssued(null); }}>{text}</button>)}</div>
      </> : <input value={discord} onChange={(event) => { setDiscord(event.target.value); setIssued(null); setCopied(false); }} placeholder="Discord ID, например 123456789012345678" aria-label="Discord ID" inputMode="numeric" pattern="\s*\d{15,22}\s*" required autoFocus />}
      {issued && <>
        <p className="muted">{issued.created ? 'Новый ключ:' : 'У этого Discord уже есть ключ:'} действует {duration(issued.expires_in)}</p>
        <div className="loader"><code>{issued.key}</code><button type="button" className="button" onClick={() => navigator.clipboard.writeText(issued.key).then(() => setCopied(true))}>{copied ? 'Скопировано' : 'Копировать'}</button></div>
      </>}
      <Notice text={error} />
      <button className="button primary" disabled={busy}>{busy ? 'Создаём…' : 'Получить ключ'}</button>
    </form>
  </div>;
}

export default function Keys() {
  const [failure, setFailure] = useState('');
  const [player, setPlayer] = useState(null);
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [layout, setLayout] = useState('grid');
  const search = useRef(null);
  const { data, error, reload } = useResource('/api/admin/keys', 15000);

  useEffect(() => {
    const focus = (event) => {
      if (event.key !== '/' || event.target.tagName === 'INPUT') return;
      event.preventDefault();
      search.current?.focus();
    };
    window.addEventListener('keydown', focus);
    return () => window.removeEventListener('keydown', focus);
  }, []);

  async function change(discord, action, hours) {
    const question = data.temporary && action === 'reset' ? 'Удалить ключ и отвязать игрока?' : confirmations[action];
    if (question && !window.confirm(question)) return;
    setFailure('');
    try {
      await request('/api/admin/keys', 'POST', { discord, action, hours });
      await reload();
    } catch (problem) {
      setFailure(problem.message);
    }
  }

  const needle = query.trim().toLowerCase();
  const matches = filters.find(([id]) => id === filter)[2];
  const keys = (data?.keys || []).filter((entry) => matches(entry) && `${entry.discord} ${entry.uid || ''} ${entry.name || ''} ${entry.label || ''} ${entry.ip || ''}`.toLowerCase().includes(needle));

  return <>
    <Heading icon={KeyRound} title="Ключи" hint="Выдавайте, ищите и отзывайте ключи чата">
      <button className="button" onClick={reload}><RefreshCw size={14} />Обновить</button>
      <button className="button primary" disabled={!data} onClick={() => setCreating(true)}><Plus size={14} />Создать ключ</button>
    </Heading>
    <Notice text={failure || error} />
    <div className="toolbar">
      <label className="search wide"><Search size={15} /><input ref={search} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск: имя, ID или IP" aria-label="Поиск ключей" /><kbd>/</kbd></label>
      <div className="segmented">
        <button className={layout === 'grid' ? 'active' : ''} onClick={() => setLayout('grid')} aria-label="Плиткой" aria-pressed={layout === 'grid'}><LayoutGrid size={15} /></button>
        <button className={layout === 'list' ? 'active' : ''} onClick={() => setLayout('list')} aria-label="Списком" aria-pressed={layout === 'list'}><List size={15} /></button>
      </div>
    </div>
    <div className="toolbar between">
      <div className="segmented">{filters.map(([id, label]) => <button key={id} className={id === filter ? 'active' : ''} aria-pressed={id === filter} onClick={() => setFilter(id)}>{label}</button>)}</div>
      <span className="footnote">Найдено: {keys.length}</span>
    </div>
    {!keys.length && <div className="dashed"><Empty icon={KeyRound} text={!data ? 'Загрузка…' : data.keys.length ? 'Под фильтры ничего не подходит' : 'Пока никто не получал ключ'} /></div>}
    <div className={layout === 'grid' ? 'key-grid' : 'list'}>
      {keys.map((entry) => <article className="card row" key={entry.discord}>
        <span className="tile"><KeyRound size={16} /></span>
        <div className="row-main">
          <div className="row-title"><strong>{entry.label || entry.name || 'Ещё не вошёл в игре'}</strong><span className={entry.active ? 'badge success' : 'badge'}>{entry.active ? `осталось ${duration(entry.expires_in)}` : 'не действует'}</span></div>
          {!data.temporary && <span>Discord ID {entry.discord}</span>}
          <span className="muted">{entry.uid ? `Roblox ID ${entry.uid}${entry.name ? ` · ${entry.name}` : ''}` : 'Roblox ещё не привязан'}</span>
          {entry.ip && <span className="muted">IP {entry.ip} · {entry.country || 'страна неизвестна'}</span>}
          {entry.device && <span className="muted">{entry.device}</span>}
          <div className="chips">
            {entry.key && <CopyButton value={entry.key} label="Копировать ключ" />}
            {entry.uid && <CopyButton value={String(entry.uid)} label="ID" />}
            {entry.ip && <CopyButton value={entry.ip} label="IP" />}
            {entry.device && <CopyButton value={entry.device} label="Устройство" />}
          </div>
        </div>
        <div className="row-actions">
          {entry.uid && <button className="button compact" onClick={() => setPlayer({ uid: entry.uid, name: entry.name })}><Gavel size={13} />Бан / мут</button>}
          {entry.active && <button className="button compact" onClick={() => change(entry.discord, 'revoke')}>Отозвать</button>}
          {data.temporary && <button className="button compact" onClick={() => change(entry.discord, 'extend', 24)}>+ 1 день</button>}
          {data.temporary && <button className="button compact" onClick={() => change(entry.discord, 'extend', 168)}>+ 7 дней</button>}
          <button className="button danger compact" onClick={() => change(entry.discord, 'reset')}>{data.temporary ? 'Удалить' : 'Сбросить'}</button>
        </div>
      </article>)}
    </div>
    {creating && <Create temporary={data?.temporary} onClose={() => setCreating(false)} onDone={reload} />}
    {player && <Moderation player={player} onClose={() => setPlayer(null)} />}
  </>;
}
