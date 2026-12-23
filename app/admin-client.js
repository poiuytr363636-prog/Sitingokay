'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, KeyRound, LayoutDashboard, LogOut, MessageSquare, Orbit, Users, UsersRound } from 'lucide-react';
import Snow from './views/snow';
import Groups from './views/groups';
import Keys from './views/keys';
import Messages from './views/messages';
import Overview from './views/overview';
import Players from './views/players';
import { Notice, request } from './views/shared';

const sections = [
  { id: 'overview', label: 'Обзор', icon: LayoutDashboard, view: Overview },
  { id: 'messages', label: 'Сообщения', icon: MessageSquare, view: Messages },
  { id: 'groups', label: 'Группы', icon: UsersRound, view: Groups },
  { id: 'players', label: 'Игроки', icon: Users, view: Players },
  { id: 'keys', label: 'Ключи', icon: KeyRound, view: Keys },
];

function Setup({ missing }) {
  return <main className="gate">
    <section className="card gate-card">
      <span className="logo"><Orbit size={24} /></span>
      <h1>Настройка Orbit</h1>
      <p>Добавьте переменные в Vercel (Settings → Environment Variables, Production) и сделайте Redeploy. Сейчас не хватает:</p>
      <ul className="missing">{missing.map(([name, length]) => <li key={name}><code>{name}</code><span>{length > 1 ? `от ${length} символов` : 'не задана'}</span></li>)}</ul>
    </section>
  </main>;
}

function Login() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const response = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      router.refresh();
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  }

  return <main className="gate">
    <form className="card gate-card" onSubmit={submit}>
      <span className="logo"><Orbit size={24} /></span>
      <h1>Вход в Orbit</h1>
      <p>Панель доступна только администратору.</p>
      <label htmlFor="username">Логин</label>
      <input id="username" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required />
      <label htmlFor="password">Пароль</label>
      <div className="password">
        <input id="password" type={revealed ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        <button type="button" className="icon-button" onClick={() => setRevealed(!revealed)} aria-label={revealed ? 'Скрыть пароль' : 'Показать пароль'}>{revealed ? <EyeOff size={16} /> : <Eye size={16} />}</button>
      </div>
      <button className="button primary wide" disabled={busy}>{busy ? 'Входим…' : 'Войти'}</button>
      <Notice text={error} />
    </form>
  </main>;
}

function Panel() {
  const router = useRouter();
  const [section, setSection] = useState('overview');
  const View = sections.find((item) => item.id === section).view;

  async function logout() {
    await request('/api/admin/logout', 'POST').catch(() => null);
    router.refresh();
  }

  return <div className="shell">
    <header className="topbar">
      <div className="brand"><span className="logo"><Orbit size={18} /></span><span>Orbit</span></div>
      <nav>{sections.map(({ id, label, icon: Icon }) => <button key={id} className={id === section ? 'nav active' : 'nav'} onClick={() => setSection(id)} aria-current={id === section ? 'page' : undefined}><Icon size={17} /><span>{label}</span></button>)}</nav>
      <button className="nav logout" onClick={logout}><LogOut size={17} /><span>Выйти</span></button>
    </header>
    <main className="content"><div className="panel" key={section}><View /></div></main>
  </div>;
}

export default function Admin({ ready, missing, signed_in }) {
  const view = !ready ? <Setup missing={missing} /> : !signed_in ? <Login /> : <Panel />;
  return <><Snow />{view}</>;
}
