'use client';

import { useEffect, useRef, useState } from 'react';
import { Gavel, KeyRound, LayoutGrid, List, Plus, RefreshCw, Search, X } from 'lucide-react';
import Moderation from './moderation';
import { Empty, Heading, Notice, duration, request, useResource } from './shared';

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

function Create({ onClose, onDone }) {
  const [discord, setDiscord] = useState('');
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
      setIssued(await request('/api/admin/keys', 'POST', { discord: discord.trim(), action: 'create' }));
      onDone();
    } catch (failure) {
      setError(failure.message);
    }
    setBusy(false);
  }

  return <div className="backdrop" onClick={onClose}>
    <form className="card dialog" role="dialog" aria-modal="true" aria-label="Создать ключ" onClick={(event) => event.stopPropagation()} onSubmit={submit}>
      <div className="dialog-head">
        <div><h2>Создать ключ</h2><p className="muted">На 7 дней, для одного Discord</p></div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Закрыть"><X size={17} /></button>
      </div>
      <input value={discord} onChange={(event) => { setDiscord(event.target.value); setIssued(null); setCopied(false); }} placeholder="Discord ID, например 123456789012345678" aria-label="Discord ID" inputMode="numeric" pattern="\s*\d{15,22}\s*" required autoFocus />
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
  const { data, error, reload } = useResource('/api/admin/keys');

  useEffect(() => {
    const focus = (event) => {
      if (event.key !== '/' || event.target.tagName === 'INPUT') return;
      event.preventDefault();
      search.current?.focus();
    };
    window.addEventListener('keydown', focus);
    return () => window.removeEventListener('keydown', focus);
  }, []);

  async function change(discord, action) {
    if (!window.confirm(confirmations[action])) return;
    setFailure('');
    try {
      await request('/api/admin/keys', 'POST', { discord, action });
      await reload();
    } catch (problem) {
      setFailure(problem.message);
    }
  }

  const needle = query.trim().toLowerCase();
  const matches = filters.find(([id]) => id === filter)[2];
  const keys = (data?.keys || []).filter((entry) => matches(entry) && `${entry.discord} ${entry.uid || ''} ${entry.name || ''}`.toLowerCase().includes(needle));

  return <>
    <Heading icon={KeyRound} title="Ключи" hint="Выдавайте, ищите и отзывайте ключи чата">
      <button className="button" onClick={reload}><RefreshCw size={14} />Обновить</button>
      <button className="button primary" onClick={() => setCreating(true)}><Plus size={14} />Создать ключ</button>
    </Heading>
    <Notice text={failure || error} />
    <div className="toolbar">
      <label className="search wide"><Search size={15} /><input ref={search} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск: Discord ID, Roblox ID или имя" aria-label="Поиск ключей" /><kbd>/</kbd></label>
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
          <div className="row-title"><strong>{entry.name || 'Ещё не вошёл в игре'}</strong><span className={entry.active ? 'badge success' : 'badge'}>{entry.active ? `осталось ${duration(entry.expires_in)}` : 'не действует'}</span></div>
          <span>Discord ID {entry.discord}</span>
          <span className="muted">{entry.uid ? `Roblox ID ${entry.uid}` : 'Roblox ещё не привязан'}</span>
        </div>
        <div className="row-actions">
          {entry.uid && <button className="button compact" onClick={() => setPlayer({ uid: entry.uid, name: entry.name })}><Gavel size={13} />Бан / мут</button>}
          {entry.active && <button className="button compact" onClick={() => change(entry.discord, 'revoke')}>Отозвать</button>}
          <button className="button danger compact" onClick={() => change(entry.discord, 'reset')}>Сбросить</button>
        </div>
      </article>)}
    </div>
    {creating && <Create onClose={() => setCreating(false)} onDone={reload} />}
    {player && <Moderation player={player} onClose={() => setPlayer(null)} />}
  </>;
}
