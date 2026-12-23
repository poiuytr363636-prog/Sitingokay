'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, ChevronDown, Code2, Copy, Globe2, Hash, Heart, Menu, MessageCircle, MoreHorizontal, Search, Send, Settings2, Shield, Sparkles, X } from 'lucide-react';

const channel = { name: 'общий-чат', description: 'Место, где начинается общение' };

function Avatar({ name, small = false }) {
  const colors = ['#786bef', '#eb9b72', '#6badd0', '#d785a0', '#68b99d'];
  let hash = 0;
  for (const character of name) hash += character.charCodeAt(0);
  return <span className={`avatar ${small ? 'avatar-small' : ''}`} style={{ background: colors[hash % colors.length] }}>{name.slice(0, 1).toUpperCase()}</span>;
}

function formatTime(date) {
  return new Date(date).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

export default function Home() {
  const [name, setName] = useState('');
  const [draftName, setDraftName] = useState('');
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [status, setStatus] = useState('Подключение...');
  const [showSettings, setShowSettings] = useState(false);
  const [showScript, setShowScript] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [copied, setCopied] = useState('');
  const [sending, setSending] = useState(false);
  const end = useRef(null);
  const firstLoad = useRef(true);

  useEffect(() => {
    const saved = localStorage.getItem('orbit_name') || '';
    setName(saved);
    setDraftName(saved);
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch('/api/messages', { cache: 'no-store' });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        if (!active) return;
        setMessages(data.messages);
        setStatus('На связи');
        if (firstLoad.current) {
          firstLoad.current = false;
          setTimeout(() => end.current?.scrollIntoView(), 50);
        }
      } catch (error) {
        if (active) setStatus(error.message || 'Нет соединения');
      }
    }
    load();
    const timer = setInterval(load, 4000);
    return () => { active = false; clearInterval(timer); };
  }, []);

  function saveName(event) {
    event.preventDefault();
    const value = draftName.trim().slice(0, 24);
    if (!value) return;
    localStorage.setItem('orbit_name', value);
    setName(value);
    setShowSettings(false);
  }

  async function sendMessage(event) {
    event.preventDefault();
    if (!name) { setShowSettings(true); return; }
    if (!text.trim() || sending) return;
    setSending(true);
    try {
      const response = await fetch('/api/messages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, text }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setMessages((current) => [...current.filter((message) => message.id !== data.message.id), data.message]);
      setText('');
      setTimeout(() => end.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    } catch (error) {
      setStatus(error.message || 'Ошибка отправки');
    } finally {
      setSending(false);
    }
  }

  async function copyText(value, kind) {
    try { await navigator.clipboard.writeText(value); setCopied(kind); setTimeout(() => setCopied(''), 2000); } catch { setCopied(''); }
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const loader = `loadstring(game:HttpGet("${origin}/orbit.lua"))()`;
  const example = `local http = game:GetService("HttpService")\nlocal endpoint = "${origin}/api/messages"\n\nlocal response = request({\n    Url = endpoint,\n    Method = "POST",\n    Headers = { ["Content-Type"] = "application/json", ["X-Orbit-Key"] = "ВАШ_КЛЮЧ" },\n    Body = http:JSONEncode({ name = "Игрок", text = "Привет!" })\n})\nprint(response.StatusCode, response.Body)`;

  return <main className="app-shell">
    <aside className={`sidebar ${showMobileMenu ? 'sidebar-open' : ''}`}>
      <div className="brand"><div className="brand-icon"><MessageCircle size={21} fill="currentColor" /></div><span>orbit<span className="brand-dot">.</span></span><button className="mobile-close icon-button" onClick={() => setShowMobileMenu(false)} aria-label="Закрыть меню"><X size={19} /></button></div>
      <div className="workspace"><div className="workspace-icon"><Sparkles size={18} /></div><div><strong>Пространство Orbit</strong><span>Твоё место для общения</span></div><ChevronDown size={16} className="workspace-chevron" /></div>
      <div className="nav-label">ПРОСТРАНСТВО</div>
      <button className="nav-item active" onClick={() => setShowMobileMenu(false)}><MessageCircle size={18} /><span>Сообщения</span><span className="nav-count">1</span></button>
      <div className="nav-label channel-label">КАНАЛЫ <span>ОБЩИЕ</span></div>
      <button className="channel-item selected" onClick={() => setShowMobileMenu(false)}><Hash size={17} /><span>общий-чат</span></button>
      <div className="sidebar-spacer" />
      <div className="roblox-card"><div className="roblox-card-icon"><Code2 size={19} /></div><strong>Общайся из Roblox</strong><p>Оставайся на связи, даже когда ты в игре.</p><button onClick={() => setShowScript(true)}>Получить скрипт <ArrowRight size={15} /></button></div>
      <div className="sidebar-bottom"><button className="profile" onClick={() => setShowSettings(true)}><Avatar name={name || 'Г'} small /><span><strong>{name || 'Гость'}</strong><small>Настроить профиль</small></span><Settings2 size={17} /></button></div>
    </aside>

    <section className="chat-list"><div className="list-heading"><div><span className="eyebrow">ТВОЁ ПРОСТРАНСТВО</span><h1>Сообщения <span>✳</span></h1></div><button className="icon-button mobile-menu" onClick={() => setShowMobileMenu(true)} aria-label="Открыть меню"><Menu size={21} /></button></div><div className="search-box"><Search size={17} /><span>Твои беседы</span><kbd>1</kbd></div><div className="list-section">ВСЕ СООБЩЕНИЯ <span>01</span></div><button className="conversation"><div className="conversation-icon"><Hash size={23} /></div><div className="conversation-copy"><div><strong>Общий чат</strong><span>сейчас</span></div><p>Загляни, здесь тебе рады 👋</p></div><span className="conversation-dot" /></button><div className="list-footer"><Shield size={15} /><span>Сообщения хранятся до 3 дней</span></div></section>

    <section className="chat"><header className="chat-header"><div className="chat-heading-icon"><Hash size={20} /></div><div className="chat-heading"><strong>{channel.name}</strong><span><i />{status}</span></div><div className="header-actions"><span className="public-badge"><Globe2 size={14} /> Открытый чат</span><button className="icon-button" onClick={() => setShowScript(true)} aria-label="Скрипт Roblox"><Code2 size={19} /></button><button className="icon-button" onClick={() => setShowSettings(true)} aria-label="Настройки профиля"><MoreHorizontal size={21} /></button></div></header>
      <div className="message-area"><div className="welcome"><div className="welcome-symbol"><span>✳</span></div><div className="welcome-tag"><Sparkles size={13} /> РАДЫ ТЕБЯ ВИДЕТЬ</div><h2>Общение начинается здесь<span>.</span></h2><p>Знакомься, делись идеями и просто будь собой.<br />Это пространство создано для тебя.</p><div className="welcome-chips"><span><Globe2 size={14} /> Все на одной волне</span><span><Heart size={14} /> Хорошие люди</span></div></div><div className="date-divider"><span /> НАЧАЛО БЕСЕДЫ <span /></div><div className="intro-message"><div className="orbit-avatar">✳</div><div><div className="message-meta"><strong>Orbit</strong><em>КОМАНДА</em></div><div className="intro-bubble">Привет! Это общий чат Orbit 👋<br />Напиши что-нибудь, чтобы начать общение.</div></div></div>{messages.map((message) => <div className="message" key={message.id}><Avatar name={message.name} small /><div><div className="message-meta"><strong>{message.name}</strong><time>{formatTime(message.createdAt)}</time></div><p>{message.text}</p></div></div>)}<div ref={end} /></div>
      <div className="composer-area"><form className="composer" onSubmit={sendMessage}><span className="composer-hash">#</span><input value={text} onChange={(event) => setText(event.target.value)} placeholder="Написать в общий чат..." maxLength={500} aria-label="Сообщение" /><button type="submit" disabled={sending || !text.trim()} aria-label="Отправить"><Send size={18} /></button></form><div className="composer-caption"><span>Публичный чат · сообщения хранятся до 3 дней</span><span>Enter для отправки</span></div></div>
    </section>
    {showSettings && <div className="modal-backdrop" onClick={() => setShowSettings(false)}><div className="modal" onClick={(event) => event.stopPropagation()}><button className="modal-close icon-button" onClick={() => setShowSettings(false)} aria-label="Закрыть"><X size={19} /></button><div className="modal-icon"><Settings2 size={22} /></div><h2>Твой профиль</h2><p>Как тебя будут видеть другие участники чата?</p><form onSubmit={saveName}><label htmlFor="display-name">ТВОЁ ИМЯ</label><input id="display-name" value={draftName} onChange={(event) => setDraftName(event.target.value)} placeholder="Например, Алекс" maxLength={24} autoFocus /><button className="primary-button">Сохранить имя <ArrowRight size={17} /></button></form><small>Имя хранится только в этом браузере и не защищено паролем.</small></div></div>}
    {showScript && <div className="modal-backdrop" onClick={() => setShowScript(false)}><div className="modal integration-modal" onClick={(event) => event.stopPropagation()}><button className="modal-close icon-button" onClick={() => setShowScript(false)} aria-label="Закрыть"><X size={19} /></button><div className="modal-icon"><Code2 size={22} /></div><h2>Подключить Roblox</h2><p>Используй интерфейс на базе Aether UI или подключи свой скрипт к общему чату.</p><label>ГОТОВЫЙ СКРИПТ</label><div className="script-box">{loader}</div><button className="primary-button" onClick={() => copyText(loader, 'loader')}>{copied === 'loader' ? <><Check size={17} /> Скопировано</> : <><Copy size={17} /> Скопировать скрипт</>}</button><div className="integration-divider" /><label>API ДЛЯ СВОЕГО СКРИПТА</label><p><strong>GET</strong> /api/messages возвращает последние 100 сообщений в поле messages. <strong>POST</strong> принимает JSON с полями name и text. Передавай ключ в заголовке X-Orbit-Key. Сообщения хранятся не более 3 дней.</p><pre className="script-box code-example">{example}</pre><button className="secondary-button" onClick={() => copyText(example, 'example')}>{copied === 'example' ? <><Check size={16} /> Скопировано</> : <><Copy size={16} /> Скопировать пример отправки</>}</button><small>Готовый скрипт загружает Aether UI с GitHub и использует отдельную вкладку Orbit вместо встроенного чата Aether. API требует ключ доступа, но имя можно указать любое. Не отправляй личные данные. Нужен исполнитель с поддержкой HTTP-запросов; сторонние исполнители могут нарушать правила Roblox.</small></div></div>}
  </main>;
}
