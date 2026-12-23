'use client';

import { useEffect, useRef, useState } from 'react';
import { Gavel, Hash, MessageCircle, RefreshCw, Search, Send, Trash2, User, Users } from 'lucide-react';
import Moderation from './moderation';
import { Avatar, Empty, Heading, Notice, request, useResource } from './shared';

const public_channels = ['global', 'russian', 'english'];

function room_icon(room) {
  if (room.startsWith('dm:')) return User;
  if (room.startsWith('grp:')) return Users;
  return Hash;
}

export default function Messages({ helper }) {
  const [room, setRoom] = useState('global');
  const [query, setQuery] = useState('');
  const [text, setText] = useState('');
  const [failure, setFailure] = useState('');
  const [player, setPlayer] = useState(null);
  const [limit, setLimit] = useState(300);
  const rooms = useResource('/api/admin/rooms', 20000);
  const feed = useResource(`/api/admin/messages?room=${encodeURIComponent(room)}&limit=${limit}`, 8000);
  const loaded = useRef([]);
  const list = useRef(null);
  if (feed.data) loaded.current = feed.data.messages;
  const messages = feed.data?.messages || loaded.current.filter((message) => message.room === room);
  const needle = query.trim().toLowerCase();
  const visible = needle ? messages.filter((message) => `${message.display} ${message.name} ${message.uid} ${message.text}`.toLowerCase().includes(needle)) : messages;
  const newest = messages.at(-1)?.id;

  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [newest, room]);

  async function run(action) {
    setFailure('');
    try {
      await action();
      await feed.reload();
      return true;
    } catch (error) {
      setFailure(error.message);
      return false;
    }
  }

  function remove(id) {
    if (!window.confirm('Удалить это сообщение?')) return;
    run(() => request('/api/admin/messages', 'DELETE', { room, id }));
  }

  async function submit(event) {
    event.preventDefault();
    if (!text.trim()) return;
    if (await run(() => request('/api/admin/messages', 'POST', { room, text }))) setText('');
  }

  return <>
    <Heading icon={MessageCircle} title="Сообщения" hint={helper ? 'Общие каналы вашего чата' : 'Каналы, личные переписки и группы'}>
      <label className="search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Имя, ID или текст" aria-label="Поиск по сообщениям" /></label>
      <button className="button" onClick={() => { rooms.reload(); feed.reload(); }}><RefreshCw size={15} />Обновить</button>
    </Heading>
    <Notice text={failure || rooms.error || feed.error} />
    <div className="chat card">
      <nav className="rooms" aria-label="Комнаты">
        {(rooms.data?.rooms || []).map((item) => {
          const Icon = room_icon(item.room);
          return <button key={item.room} className={item.room === room ? 'room active' : 'room'} onClick={() => { setRoom(item.room); setLimit(300); }}><Icon size={15} /><span>{item.label}</span></button>;
        })}
      </nav>
      <div className="feed">
        <div className="feed-list" ref={list}>
          {feed.data?.more && <button className="button compact older" onClick={() => setLimit(limit + 500)}>Показать более старые</button>}
          {!visible.length && <Empty icon={MessageCircle} text={!feed.data ? 'Загрузка…' : needle ? 'Ничего не найдено' : 'Сообщений пока нет'} />}
          {visible.map((message) => <article className="message" key={message.id}>
            <Avatar name={message.display} seed={message.uid} />
            <div className="message-body">
              <div className="message-meta"><strong>{message.display}</strong><span>@{message.name} · {message.uid} · {new Date(message.ts).toLocaleString('ru-RU')}{message.edited ? ' · изменено' : ''}</span></div>
              {message.text && <p>{message.text}</p>}
              {message.image && <img src={`/api/admin/images?id=${message.image.id}`} alt="Вложение" />}
              {message.cfg && <p className="muted">Конфиг: {message.cfg.name}</p>}
            </div>
            {message.uid > 0 && <button className="button compact" onClick={() => setPlayer({ uid: message.uid, name: message.display })}><Gavel size={14} />Бан / мут</button>}
            <button className="icon-button" onClick={() => remove(message.id)} aria-label="Удалить сообщение" title="Удалить сообщение"><Trash2 size={15} /></button>
          </article>)}
        </div>
        {public_channels.includes(room)
          ? <form className="composer" onSubmit={submit}><input value={text} onChange={(event) => setText(event.target.value)} maxLength={500} placeholder="Написать от имени администратора…" aria-label="Сообщение" /><button className="button primary" disabled={!text.trim()}><Send size={15} />Отправить</button></form>
          : <p className="composer-note">В личные и групповые переписки писать нельзя, только просмотр и удаление.</p>}
      </div>
    </div>
    {player && <Moderation player={player} onClose={() => setPlayer(null)} onChange={feed.reload} />}
  </>;
}
