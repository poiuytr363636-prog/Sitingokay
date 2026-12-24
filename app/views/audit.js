'use client';

import { useState } from 'react';
import { RefreshCw, Search, ScrollText } from 'lucide-react';
import { Empty, Heading, Notice, useResource } from './shared';

const names = {
  'POST /api/admin/moderate': 'наказание игрока',
  'POST /api/admin/keys': 'действие с ключами',
  'POST /api/admin/groups': 'действие с группами',
  'POST /api/admin/helpers': 'действие с помощниками',
  'POST /api/admin/bans': 'блокировка IP',
  'POST /api/admin/shield': 'настройки защиты',
  'POST /api/admin/messages': 'удаление сообщений',
  'POST /api/admin/images': 'удаление картинок',
  'POST /api/admin/rooms': 'действие с комнатами',
};

export default function Journal() {
  const [query, setQuery] = useState('');
  const { data, error, reload } = useResource('/api/admin/audit', 20000);
  const needle = query.trim().toLowerCase();
  const entries = (data?.entries || [])
    .map((entry) => ({ ...entry, label: names[entry.action] || entry.action }))
    .filter((entry) => !needle || `${entry.who} ${entry.label} ${entry.ip} ${entry.space}`.toLowerCase().includes(needle));

  return <>
    <Heading icon={ScrollText} title="Журнал" hint="Кто что делал в панели, последние 200 действий">
      <label className="search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Кто, действие или IP" aria-label="Поиск по журналу" /></label>
      <button className="button" onClick={reload}><RefreshCw size={15} />Обновить</button>
    </Heading>
    <Notice text={error} />
    {!entries.length && <div className="dashed"><Empty icon={ScrollText} text={!data ? 'Загрузка…' : needle ? 'Ничего не нашлось' : 'Пока пусто'} /></div>}
    <div className="list">
      {entries.map((entry, index) => <article className="card row" key={`${entry.at}-${index}`}>
        <div className="row-main">
          <strong>{entry.label}</strong>
          <span className="muted">{entry.who || 'неизвестно'}{entry.space ? ` · чат ${entry.space}` : ''}{entry.ip ? ` · IP ${entry.ip}` : ''}</span>
        </div>
        <span className="muted">{entry.at ? new Date(entry.at).toLocaleString('ru-RU') : ''}</span>
      </article>)}
    </div>
    <p className="footnote">Записи журнала лежат в зашифрованном виде и хранятся 30 дней. Пароли и ключи в журнал не попадают.</p>
  </>;
}
