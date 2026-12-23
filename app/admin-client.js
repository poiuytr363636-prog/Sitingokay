'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Chat from './chat-client';

export default function Admin({ ready, signedIn }) {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [visitors, setVisitors] = useState([]);
  const [view, setView] = useState('visitors');
  const [avatars, setAvatars] = useState({});
  const [messages, setMessages] = useState([]);

  async function loadVisitors() {
    try {
      const response = await fetch('/api/admin/visitors', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setVisitors(data.visitors);
      const ids = data.visitors.map((visitor) => visitor.playerId).filter(Boolean);
      if (ids.length) {
        const avatarResponse = await fetch(`/api/admin/avatars?ids=${encodeURIComponent(ids.join(','))}`);
        if (avatarResponse.ok) setAvatars((await avatarResponse.json()).avatars);
      }
    } catch (failure) { setError(failure.message); }
  }

  useEffect(() => { if (signedIn) loadVisitors(); }, [signedIn]);

  async function login(event) {
    event.preventDefault();
    setError('');
    try {
      const response = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setPassword('');
      router.refresh();
    } catch (failure) { setError(failure.message); }
  }

  async function ban(ip, action) {
    setError('');
    try {
      const response = await fetch('/api/admin/bans', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ip, action }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setError(action === 'ban' ? 'IP заблокирован на 3 дня.' : 'Блокировка снята.');
    } catch (failure) { setError(failure.message); }
  }

  async function loadMessages() {
    setError('');
    try {
      const response = await fetch('/api/messages', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setMessages(data.messages);
    } catch (failure) { setError(failure.message); }
  }

  async function deleteMessage(id) {
    if (!window.confirm('Удалить это сообщение?')) return;
    try {
      const response = await fetch('/api/admin/messages', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setMessages((current) => current.filter((message) => message.id !== id));
    } catch (failure) { setError(failure.message); }
  }

  async function logout() {
    await fetch('/api/admin/logout', { method: 'POST' });
    router.refresh();
  }

  if (!ready) return <main className="admin-login"><section className="modal setup-card"><div className="modal-icon">✳</div><h2>Настройка Orbit</h2><p>Перед первым входом добавьте переменные окружения в настройках проекта Vercel и выполните повторное развёртывание.</p><div className="setup-variables"><strong>Upstash Redis</strong><code>UPSTASH_REDIS_REST_URL</code><code>UPSTASH_REDIS_REST_TOKEN</code><strong>Доступ администратора</strong><code>ADMIN_USERNAME</code><code>ADMIN_PASSWORD</code><strong>Независимые случайные секреты</strong><code>SESSION_SECRET</code><code>DATA_ENCRYPTION_KEY</code><code>CHAT_ACCESS_KEY</code></div><small>Пароль администратора — не менее 16 символов; каждый секрет — не менее 32 случайных символов. Не отправляйте их в чат и не добавляйте в репозиторий. Не меняйте ключ шифрования без сохранения старого: прежние записи станут недоступны.</small></section></main>;

  if (!signedIn) return <main className="admin-login"><form className="modal login-card" onSubmit={login}><div className="modal-icon">✳</div><h2>Вход в Orbit</h2><p>Панель доступна только администратору.</p><label htmlFor="username">ЛОГИН</label><input id="username" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required /><label htmlFor="password">ПАРОЛЬ</label><input id="password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /><button className="primary-button">Войти</button>{error && <p className="admin-error">{error}</p>}</form></main>;

  return <main className="admin-shell"><header className="admin-header"><strong>✳ orbit / администратор</strong><div><button onClick={() => setView('visitors')}>Подключения</button><button onClick={() => { setView('messages'); loadMessages(); }}>Модерация</button><button onClick={() => setView('chat')}>Чат</button><button onClick={logout}>Выйти</button></div></header>{view === 'chat' ? <div className="admin-chat"><Chat /></div> : view === 'messages' ? <section className="admin-content"><div className="admin-title"><div><h1>Модерация</h1><p>Последние 100 сообщений общего чата.</p></div><button className="secondary-button" onClick={loadMessages}>Обновить</button></div>{error && <p className="admin-error">{error}</p>}{messages.length === 0 && <p>Сообщений пока нет.</p>}{messages.map((message) => <article className="visitor" key={message.id}><div><strong>{message.name}</strong><span>{new Date(message.createdAt).toLocaleString('ru-RU')}</span><p className="admin-message">{message.text}</p></div><div className="visitor-actions"><button onClick={() => deleteMessage(message.id)}>Удалить</button></div></article>)}</section> : <section className="admin-content"><div className="admin-title"><div><h1>Подключения</h1><p>Последние 100 записей. Хранение — до 3 дней.</p></div><button className="secondary-button" onClick={loadVisitors}>Обновить</button></div><p className="admin-notice">Имя и ID передаются клиентом и не подтверждают личность. IP может принадлежать нескольким людям. Блокировка действует 3 дня.</p>{error && <p className="admin-error">{error}</p>}<div className="visitor-list">{visitors.length === 0 && <p>Записей пока нет.</p>}{visitors.map((visitor, index) => <article className="visitor" key={`${visitor.ip}-${visitor.playerId}-${index}`}><div className="visitor-info">{avatars[visitor.playerId] ? <img className="visitor-avatar" src={avatars[visitor.playerId]} alt="" /> : <div className="visitor-avatar visitor-avatar-empty">✳</div>}<div><strong>{visitor.name || 'Неизвестный пользователь'}</strong><span>Roblox ID: {visitor.playerId || 'не указан'} · {visitor.country || 'страна неизвестна'}</span><span>IP: {visitor.ip} · {new Date(visitor.seenAt).toLocaleString('ru-RU')}</span><span>{visitor.device || 'Устройство неизвестно'}</span></div></div><div className="visitor-actions"><button onClick={() => ban(visitor.ip, 'ban')}>Заблокировать IP</button><button onClick={() => ban(visitor.ip, 'unban')}>Разблокировать</button></div></article>)}</div></section>}</main>;
}
