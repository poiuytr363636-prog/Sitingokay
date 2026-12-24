'use client';

import { useState } from 'react';
import { RefreshCw, UserCog } from 'lucide-react';
import { Avatar, CopyButton, Empty, Heading, Notice, request, useResource } from './shared';

export default function Helpers({ onHelpers, onView }) {
  const [name, setName] = useState('');
  const [issued, setIssued] = useState(null);
  const [failure, setFailure] = useState('');
  const { data, error, reload } = useResource('/api/admin/helpers', 15000);
  const origin = typeof window === 'undefined' ? '' : window.location.origin;

  async function run(body, question) {
    if (question && !window.confirm(question)) return;
    setFailure('');
    try {
      const result = await request('/api/admin/helpers', 'POST', body);
      setIssued(result.key ? result : null);
      setName('');
      await reload();
      onHelpers();
    } catch (problem) {
      setFailure(problem.message);
    }
  }

  return <>
    <Heading icon={UserCog} title="Помощники" hint="У каждого свой отдельный чат, игроки и ключи. Своя гуишка — через SDK">
      <a className="button" href="/docs" target="_blank" rel="noreferrer">API и SDK</a>
      <button className="button" onClick={reload}><RefreshCw size={14} />Обновить</button>
    </Heading>
    <Notice text={failure || error} />
    <form className="toolbar" onSubmit={(event) => { event.preventDefault(); run({ action: 'create', name }); }}>
      <input className="grow" value={name} onChange={(event) => setName(event.target.value)} maxLength={32} placeholder="Имя помощника" aria-label="Имя помощника" required />
      <button className="button primary">Добавить помощника</button>
    </form>
    {issued && <section className="card">
      <h2>Ключ помощника (чат {issued.id})</h2>
      <p className="muted">Показывается один раз. Передайте его лично: по нему помощник входит на этот сайт.</p>
      <div className="loader"><code>{issued.key}</code><CopyButton value={issued.key} label="Копировать ключ" /></div>
    </section>}
    {!data?.helpers.length && <div className="dashed"><Empty icon={UserCog} text={!data ? 'Загрузка…' : 'Помощников пока нет'} /></div>}
    <div className="list">
      {(data?.helpers || []).map((helper) => <article className="card row" key={helper.id}>
        <Avatar name={helper.name} seed={helper.id} />
        <div className="row-main">
          <strong>{helper.name}</strong>
          <span className="muted">{origin}/api/{helper.id}</span>
          <span className="muted">Онлайн {helper.online} · игроков {helper.players} · сообщений {helper.messages} · ключей {helper.keys}</span>
        </div>
        <div className="row-actions">
          <button className="button compact" onClick={() => onView(helper.id)}>Открыть чат</button>
          <CopyButton value={`loadstring(game:HttpGet("${origin}/api/${helper.id}"))()`} label="Копировать строку" />
          <CopyButton value={`local Orbit = loadstring(game:HttpGet("${origin}/api/${helper.id}/sdk.lua"))()
local chat = Orbit.connect()
chat:OnMessage(function(message) print(message.name, message.text) end)
chat:Start()`} label="Копировать SDK" />
          <button className="button compact" onClick={() => run({ action: 'renew', id: helper.id }, 'Выдать новый ключ? Старый перестанет работать.')}>Новый ключ</button>
          <button className="button danger compact" onClick={() => run({ action: 'delete', id: helper.id }, `Удалить помощника ${helper.name}? Его чат сразу перестанет работать.`)}>Удалить</button>
        </div>
      </article>)}
    </div>
  </>;
}
