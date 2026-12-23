'use client';

import { useState } from 'react';
import { Gavel, KeyRound, RefreshCw } from 'lucide-react';
import Moderation from './moderation';
import { Empty, Heading, Notice, duration, request, useResource } from './shared';

const confirmations = {
  revoke: 'Отозвать ключ? Игрок потеряет доступ, пока не возьмёт новый у бота.',
  reset: 'Сбросить привязку? Ключ будет отозван, а Discord можно будет привязать к другому Roblox.',
};

export default function Keys() {
  const [failure, setFailure] = useState('');
  const [player, setPlayer] = useState(null);
  const { data, error, reload } = useResource('/api/admin/keys');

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

  return <>
    <Heading title="Ключи" hint="Кто получал доступ через Discord-бота">
      <button className="button" onClick={reload}><RefreshCw size={15} />Обновить</button>
    </Heading>
    <Notice text={failure || error} />
    {!data?.keys.length && <Empty icon={KeyRound} text={!data ? 'Загрузка…' : 'Пока никто не получал ключ'} />}
    <div className="list">
      {(data?.keys || []).map((entry) => <article className="card row" key={entry.discord}>
        <span className="avatar"><KeyRound size={16} /></span>
        <div className="row-main">
          <div className="row-title"><strong>{entry.name || 'Ещё не вошёл в игре'}</strong><span className={entry.active ? 'badge success' : 'badge'}>{entry.active ? `осталось ${duration(entry.expires_in)}` : 'ключ не действует'}</span></div>
          <span>Discord ID {entry.discord}</span>
          <span className="muted">{entry.uid ? `Roblox ID ${entry.uid}` : 'Roblox ещё не привязан'}</span>
        </div>
        <div className="row-actions">
          {entry.uid && <button className="button primary" onClick={() => setPlayer({ uid: entry.uid, name: entry.name })}><Gavel size={15} />Бан / мут</button>}
          {entry.active && <button className="button" onClick={() => change(entry.discord, 'revoke')}>Отозвать</button>}
          <button className="button danger" onClick={() => change(entry.discord, 'reset')}>Сбросить</button>
        </div>
      </article>)}
    </div>
    {player && <Moderation player={player} onClose={() => setPlayer(null)} />}
  </>;
}
