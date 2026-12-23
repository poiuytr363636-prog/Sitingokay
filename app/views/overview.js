'use client';

import { useState } from 'react';
import { Check, Copy, Image as ImageIcon, KeyRound, MessageSquare, Radio, Users } from 'lucide-react';
import { Heading, Notice, useResource } from './shared';

const player_steps = [
  ['Зайти на сервер', 'Игрок заходит на ваш Discord-сервер.'],
  ['Нажать Chat Key', 'Бот запоминает Discord ID и выдаёт ключ, который видит только сам игрок. Ключ действует 7 дней.'],
  ['Запустить скрипт', 'Игрок выполняет строку загрузки в Roblox и вставляет ключ в открывшееся окно.'],
  ['Общаться', 'Доступны каналы global, russian и english, личные сообщения, друзья и группы до 10 человек.'],
];

const owner_notes = [
  ['Сообщения', 'Вы читаете все каналы, личные и групповые переписки. Кнопка «Бан / мут» есть у каждого сообщения.'],
  ['Группы', 'Группу видят только те, кого в неё добавили. Вы на сайте видите все группы и можете удалить любую или убрать участника.'],
  ['Игроки', 'Видны имя, ID Roblox, IP, страна и устройство за 3 дня. Можно выдать бан или мут игроку, а также забанить IP.'],
  ['Ключи', 'Один Discord привязывается к одному Roblox. Ключ можно отозвать, а привязку сбросить.'],
  ['Защита', 'Антиспам: не больше 5 сообщений за 10 секунд, повторы отклоняются, за упорный спам автомут на 5 минут. Поток запросов с одного IP отсекается.'],
  ['Админ в игре', 'Discord ID из переменной ADMIN_DISCORD_IDS получают в чате кнопки удаления, мута и бана.'],
  ['Лимиты', 'Хранится до 1000 сообщений и 10 фото, старые удаляются сами. Данные в базе зашифрованы.'],
];

export default function Overview() {
  const { data, error } = useResource('/api/admin/overview', 15000);
  const [copied, setCopied] = useState(false);
  const loader = `loadstring(game:HttpGet("${typeof window === 'undefined' ? '' : window.location.origin}/orbit.lua"))()`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(loader);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const stats = [
    [Radio, 'Сейчас онлайн', data?.online],
    [Users, 'Всего игроков', data?.players],
    [MessageSquare, 'Сообщений из 1000', data?.messages],
    [ImageIcon, 'Фото из 10', data?.photos],
    [KeyRound, 'Получали ключ', data?.holders],
  ];

  return <>
    <Heading title="Обзор" hint="Состояние чата и как всё устроено" />
    <Notice text={error} />
    {data && !data.keys_enabled && <Notice tone="warning" text="Ключи выключены: чат открыт всем. Добавьте BOT_SECRET в Vercel и сделайте Redeploy." />}
    <div className="stats">
      {stats.map(([Icon, label, value]) => <div className="card stat" key={label}><Icon size={18} /><strong>{value ?? '—'}</strong><span>{label}</span></div>)}
    </div>
    <section className="card">
      <h2>Строка для игроков</h2>
      <div className="loader"><code>{loader}</code><button className="button primary" onClick={copy}>{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? 'Скопировано' : 'Копировать'}</button></div>
    </section>
    <div className="columns">
      <section className="card">
        <h2>Путь игрока</h2>
        <ol className="steps">{player_steps.map(([title, text]) => <li key={title}><strong>{title}</strong><p>{text}</p></li>)}</ol>
      </section>
      <section className="card">
        <h2>Что можете вы</h2>
        <dl className="notes">{owner_notes.map(([title, text]) => <div key={title}><dt>{title}</dt><dd>{text}</dd></div>)}</dl>
      </section>
    </div>
  </>;
}
