'use client';

import { useState } from 'react';
import { Crown, RefreshCw, Trash2, UsersRound, X } from 'lucide-react';
import { Avatar, Empty, Heading, Notice, request, useResource } from './shared';

export default function Groups() {
  const [failure, setFailure] = useState('');
  const { data, error, reload } = useResource('/api/admin/groups', 20000);

  async function remove(question, body) {
    if (!window.confirm(question)) return;
    setFailure('');
    try {
      await request('/api/admin/groups', 'DELETE', body);
      await reload();
    } catch (problem) {
      setFailure(problem.message);
    }
  }

  return <>
    <Heading icon={UsersRound} title="Группы" hint="Видны только участникам и вам">
      <button className="button" onClick={reload}><RefreshCw size={15} />Обновить</button>
    </Heading>
    <Notice text={failure || error} />
    {!data?.groups.length && <Empty icon={UsersRound} text={!data ? 'Загрузка…' : 'Групп пока нет'} />}
    <div className="group-grid">
      {(data?.groups || []).map((group) => <article className="card group" key={group.id}>
        <div className="group-head">
          <Avatar name={group.name} seed={parseInt(group.id.slice(0, 6), 16)} />
          <div className="row-main"><strong>{group.name}</strong><span className="muted">{group.members.length} из 10</span></div>
          <button className="button danger compact" onClick={() => remove(`Удалить группу «${group.name}» вместе с перепиской?`, { id: group.id })}><Trash2 size={14} />Удалить</button>
        </div>
        <ul className="members">
          {group.people.map((person) => <li key={person.uid}>
            <Avatar name={person.display} seed={person.uid} />
            <span className="row-main"><span>{person.display}</span><span className="muted">@{person.name}</span></span>
            {person.uid === group.creator && <Crown size={15} className="crown" aria-label="Создатель" />}
            <button className="icon-button" onClick={() => remove(`Убрать ${person.display} из группы?`, { id: group.id, uid: person.uid })} aria-label={`Убрать ${person.display}`} title="Убрать из группы"><X size={15} /></button>
          </li>)}
        </ul>
      </article>)}
    </div>
  </>;
}
