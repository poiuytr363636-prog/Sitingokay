'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Globe, ScrollText, ShieldCheck, KeyRound, LayoutDashboard, LogOut, MessageSquare, Orbit, UserCog, Users, UsersRound } from 'lucide-react';
import Snow from './views/snow';
import WorldMap from './views/map';
import Shield from './views/shield';
import Journal from './views/audit';
import Helpers from './views/helpers';
import Groups from './views/groups';
import Keys from './views/keys';
import Messages from './views/messages';
import Overview from './views/overview';
import Players from './views/players';
import { Notice, request } from './views/shared';

const sections = [
  { id: 'overview', label: 'Обзор', icon: LayoutDashboard, view: Overview },
  { id: 'messages', label: 'Сообщения', icon: MessageSquare, view: Messages },
  { id: 'groups', label: 'Группы', icon: UsersRound, view: Groups, owner: true },
  { id: 'players', label: 'Игроки', icon: Users, view: Players },
  { id: 'shield', label: 'Защита', icon: ShieldCheck, view: Shield },
  { id: 'audit', label: 'Журнал', icon: ScrollText, view: Journal },
  { id: 'map', label: 'Карта', icon: Globe, view: WorldMap },
  { id: 'keys', label: 'Ключи', icon: KeyRound, view: Keys },
  { id: 'helpers', label: 'Помощники', icon: UserCog, view: Helpers, owner: true },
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
  const [code, setCode] = useState('');
  const [need2fa, setNeed2fa] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const response = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password, code }) });
      const data = await response.json();
      if (data.need2fa) setNeed2fa(true);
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
      <p>Для владельца и помощников.</p>
      <label htmlFor="username">Логин <span className="muted">(помощнику не нужен)</span></label>
      <input id="username" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} />
      <label htmlFor="password">Пароль или ключ помощника</label>
      <div className="password">
        <input id="password" type={revealed ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        <button type="button" className="icon-button" onClick={() => setRevealed(!revealed)} aria-label={revealed ? 'Скрыть пароль' : 'Показать пароль'}>{revealed ? <EyeOff size={16} /> : <Eye size={16} />}</button>
      </div>
      {need2fa && <>
        <label htmlFor="code">Код из приложения-аутентификатора</label>
        <input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} placeholder="123456" required />
      </>}
      <button className="button primary wide" disabled={busy}>{busy ? 'Входим…' : 'Войти'}</button>
      <Notice text={error} />
    </form>
  </main>;
}

function Panel({ session }) {
  const router = useRouter();
  const [section, setSection] = useState('overview');
  const [space, setSpace] = useState(session.space);
  const [helpers, setHelpers] = useState([]);
  const allowed = sections.filter((item) => !session.helper || !item.owner);
  const View = sections.find((item) => item.id === section).view;

  const loadHelpers = useCallback(() => {
    if (!session.helper) request('/api/admin/helpers').then((data) => setHelpers(data.helpers)).catch(() => null);
  }, [session.helper]);

  useEffect(loadHelpers, [loadHelpers]);

  function view(id) {
    if (id) setSection('overview');
    document.cookie = `orbit_space=${id}; path=/; SameSite=Strict; Secure${id ? '' : '; max-age=0'}`;
    setSpace(id);
  }

  async function logout() {
    await request('/api/admin/logout', 'POST').catch(() => null);
    router.refresh();
  }

  return <div className="shell">
    <header className="topbar">
      <div className="brand"><span className="logo"><Orbit size={18} /></span><span>Orbit</span>
        {session.helper ? <span className="badge">{session.name}</span> : helpers.length > 0 && <select value={space} onChange={(event) => view(event.target.value)} aria-label="Чей чат смотреть">
          <option value="">Мой чат</option>
          {helpers.map((helper) => <option key={helper.id} value={helper.id}>{helper.name}</option>)}
        </select>}
      </div>
      <nav>{allowed.map(({ id, label, icon: Icon }) => <button key={id} className={id === section ? 'nav active' : 'nav'} onClick={() => setSection(id)} aria-current={id === section ? 'page' : undefined}><Icon size={17} /><span>{label}</span></button>)}</nav>
      <button className="nav logout" onClick={logout}><LogOut size={17} /><span>Выйти</span></button>
    </header>
    <main className="content"><div className="panel" key={`${section}-${space}`}><View helper={session.helper} onHelpers={loadHelpers} onView={view} /></div></main>
  </div>;
}

export default function Admin({ ready, missing, session }) {
  const view = !ready ? <Setup missing={missing} /> : !session ? <Login /> : <Panel session={session} />;
  return <><Snow />{view}</>;
}
