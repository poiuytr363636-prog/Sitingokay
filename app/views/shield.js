'use client';

import { useEffect, useState } from 'react';
import { RefreshCw, ShieldAlert, ShieldCheck, ShieldOff } from 'lucide-react';
import { Empty, Heading, Notice, request, useResource } from './shared';

const units = ['секунд', 'минут'];

function left(seconds) {
  if (!seconds || seconds < 0) return '';
  if (seconds < 120) return `${seconds} сек`;
  if (seconds < 7200) return `${Math.round(seconds / 60)} мин`;
  if (seconds < 172800) return `${Math.round(seconds / 3600)} ч`;
  return `${Math.round(seconds / 86400)} дн`;
}

export default function Shield() {
  const [failure, setFailure] = useState('');
  const [saved, setSaved] = useState('');
  const { data, error, reload } = useResource('/api/admin/shield', 15000);
  const [automute, setAutomute] = useState(false);
  const [hours, setHours] = useState(24);

  useEffect(() => {
    if (!data?.settings) return;
    setAutomute(Boolean(data.settings.automute));
    setHours(data.settings.hours);
  }, [data?.settings?.automute, data?.settings?.hours]);

  async function run(body, question) {
    if (question && !window.confirm(question)) return;
    setFailure('');
    setSaved('');
    try {
      await request('/api/admin/shield', 'POST', body);
      if (body.action === undefined) setSaved('Настройки сохранены.');
      await reload();
    } catch (problem) {
      setFailure(problem.message);
    }
  }

  const settings = data?.settings;
  const flagged = data?.flagged || [];

  return <>
    <Heading icon={ShieldCheck} title="Защита" hint="Шифрование запросов игрока и реакция на хуки">
      <button className="button" onClick={reload}><RefreshCw size={14} />Обновить</button>
    </Heading>
    <Notice text={failure || error || saved} />

    <section className="card">
      <h2>Что уже включено</h2>
      <ul className="plain">
        <li>Тело каждого запроса из игры шифруется ChaCha20, а сам запрос подписан HMAC-SHA256.</li>
        <li>Сервер отбрасывает запросы без подписи, с чужим ключом, со сбитыми часами и повторы.</li>
        <li>Клиент ищет подмену HttpService, времени, криптографии и обработчиков `game` и присылает отчёт.</li>
        <li>Старые токены продолжают работать и сами меняются на новые с шифрованием.</li>
      </ul>
    </section>

    <section className="card">
      <h2>Мут за обнаруженные хуки</h2>
      <p className="muted">
        Если включено, игроку с найденными хуками сразу выдаётся мут на выбранный срок. Администраторов это не касается.
        Значок «хук» в «Игроках» появляется в любом случае.
      </p>
      <form className="toolbar" onSubmit={(event) => { event.preventDefault(); run({ automute, hours }); }}>
        <label className="check">
          <input type="checkbox" checked={automute} onChange={(event) => setAutomute(event.target.checked)} />
          Включить авто-мут
        </label>
        <input type="number" min="1" max="720" value={hours} onChange={(event) => setHours(event.target.value)} aria-label="Срок мута в часах" />
        <span className="muted">часов</span>
        <button className="button primary">Сохранить</button>
      </form>
      {settings && <p className="muted">Сейчас: {settings.automute ? `включён, мут на ${settings.hours} ч` : 'выключен'}</p>}
    </section>

    <section className="card">
      <h2>Замеченные хуки</h2>
      {!flagged.length && <div className="dashed"><Empty icon={ShieldAlert} text={!data ? 'Загрузка…' : 'Пока никого не поймали'} /></div>}
      <div className="list">
        {flagged.map((entry) => <article className="card row" key={entry.uid}>
          <span className="badge danger"><ShieldAlert size={12} />хук</span>
          <div className="row-main">
            <strong>{entry.name}</strong>
            <span className="muted">Roblox ID {entry.uid} · {(entry.tamper?.flags || []).join(', ') || 'без подробностей'}</span>
            <span className="muted">{entry.tamper?.at ? new Date(entry.tamper.at).toLocaleString('ru-RU') : ''}{entry.muted > 0 ? ` · мут ${left(entry.muted)}` : ''}</span>
          </div>
          <div className="row-actions">
            {entry.muted > 0 && <button className="button compact" onClick={() => run({ action: 'unmute', uid: entry.uid })}><ShieldOff size={14} />Снять мут</button>}
            <button className="button compact" onClick={() => run({ action: 'clear', uid: entry.uid }, `Убрать ${entry.name} из списка?`)}>Скрыть</button>
          </div>
        </article>)}
      </div>
    </section>

    {settings?.auto?.length > 0 && <section className="card">
      <h2>История авто-мутов</h2>
      <div className="list">
        {[...settings.auto].reverse().map((entry, index) => <div className="row" key={`${entry.uid}-${entry.at}-${index}`}>
          <div className="row-main">
            <strong>ID {entry.uid}</strong>
            <span className="muted">{(entry.flags || []).join(', ')} · мут {entry.hours} ч · {new Date(entry.at).toLocaleString('ru-RU')}</span>
          </div>
        </div>)}
      </div>
    </section>}
  </>;
}
