'use client';

import { useState } from 'react';
import { Ban, Gavel, RefreshCw, Search, ShieldAlert, ShieldCheck, Users } from 'lucide-react';
import Moderation, { remaining } from './moderation';
import { Avatar, CopyButton, Empty, Heading, Notice, request, useResource } from './shared';

export default function Players() {
  const [query, setQuery] = useState('');
  const [failure, setFailure] = useState('');
  const [player, setPlayer] = useState(null);
  const punished = useResource('/api/admin/moderate', 20000);
  const { data, error, reload } = useResource('/api/admin/visitors', 20000);
  const ids = (data?.visitors || []).map((visitor) => visitor.playerId).filter(Boolean);
  const avatars = useResource(ids.length ? `/api/admin/avatars?ids=${[...new Set(ids)].sort().join(',')}` : '/api/admin/avatars?ids=').data?.avatars || {};
  const needle = query.trim().toLowerCase();
  const visitors = (data?.visitors || []).filter((visitor) => `${visitor.name} ${visitor.playerId} ${visitor.ip} ${visitor.country}`.toLowerCase().includes(needle));

  async function change_ban(visitor) {
    const action = visitor.banned ? 'unban' : 'ban';
    if (action === 'ban' && !window.confirm(`Заблокировать IP ${visitor.ip} на 3 дня?`)) return;
    setFailure('');
    try {
      await request('/api/admin/bans', 'POST', { ip: visitor.ip, action });
      await reload();
    } catch (problem) {
      setFailure(problem.message);
    }
  }

  return <>
    <Heading icon={Users} title="Игроки" hint="Последние подключения за 3 дня">
      <label className="search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Имя, ID, IP или страна" aria-label="Поиск игроков" /></label>
      <button className="button" onClick={reload}><RefreshCw size={15} />Обновить</button>
    </Heading>
    <Notice text={failure || error} />
    {!visitors.length && <Empty icon={Users} text={!data ? 'Загрузка…' : needle ? 'Никого не нашлось' : 'Подключений пока нет'} />}
    {punished.data?.sanctions.length > 0 && <section className="card">
      <h2>Наказанные</h2>
      <div className="chips">
        {punished.data.sanctions.map((entry) => <button className="button" key={entry.uid} onClick={() => setPlayer({ uid: entry.uid, name: entry.name })}>
          {entry.name}
          {entry.banned ? <span className="badge danger">бан {remaining(entry.banned)}</span> : null}
          {entry.muted ? <span className="badge">мут {remaining(entry.muted)}</span> : null}
        </button>)}
      </div>
    </section>}
    <div className="list">
      {visitors.map((visitor) => <article className="card row" key={`${visitor.ip}-${visitor.playerId}`}>
        {avatars[visitor.playerId] ? <img className="avatar" src={avatars[visitor.playerId]} alt="" /> : <Avatar name={visitor.name} seed={visitor.playerId} />}
        <div className="row-main">
          <div className="row-title">
            <strong>{visitor.name || 'Неизвестный'}</strong>
            {visitor.online && <span className="badge success">онлайн</span>}
            {visitor.banned && <span className="badge danger">заблокирован</span>}
            {visitor.shield && <span className="badge"><ShieldCheck size={12} />защита</span>}
            {visitor.tamper && <span className="badge danger" title={(visitor.tamper.flags || []).join(', ')}>хук <ShieldAlert size={12} /></span>}
          </div>
          <span>Roblox ID {visitor.playerId} · {visitor.country || 'страна неизвестна'} · IP {visitor.ip}</span>
          <span className="muted">{new Date(visitor.seenAt).toLocaleString('ru-RU')} · {visitor.device || 'устройство неизвестно'}</span>
          <div className="chips">
            <CopyButton value={String(visitor.playerId)} label="Копировать ID" />
            <CopyButton value={visitor.ip} label="Копировать IP" />
            {visitor.device && <CopyButton value={visitor.device} label="Копировать устройство" />}
          </div>
        </div>
        <div className="row-actions">
          <button className="button primary" onClick={() => setPlayer({ uid: Number(visitor.playerId), name: visitor.name })}><Gavel size={15} />Бан / мут</button>
          <button className={visitor.banned ? 'button' : 'button danger'} onClick={() => change_ban(visitor)}>{visitor.banned ? <ShieldCheck size={15} /> : <Ban size={15} />}{visitor.banned ? 'Разбанить IP' : 'Бан IP'}</button>
        </div>
      </article>)}
    </div>
    <p className="footnote">Имя и ID присылает сама игра. За одним IP может быть несколько людей.</p>
    {player && <Moderation player={player} onClose={() => setPlayer(null)} onChange={punished.reload} />}
  </>;
}
