'use client';

import { useState } from 'react';
import { Activity, ChartColumn, Check, Copy, KeyRound, LogIn, MessageSquare, UsersRound } from 'lucide-react';
import { Empty, Heading, Notice, useResource } from './shared';

const metrics = [
  { id: 'runs', label: 'Загрузки скрипта', icon: Activity, color: '#a566e8' },
  { id: 'keys', label: 'Выдано ключей', icon: KeyRound, color: '#22c58b' },
  { id: 'logins', label: 'Входы по ключу', icon: LogIn, color: '#e5b514' },
  { id: 'messages', label: 'Сообщения', icon: MessageSquare, color: '#c4a5f5' },
  { id: 'groups', label: 'Новые группы', icon: UsersRound, color: '#ec4899' },
];

const periods = [7, 14, 30];

const player_steps = [
  ['Зайти на сервер', 'Игрок заходит на ваш Discord-сервер.'],
  ['Нажать Chat Key', 'Бот запоминает Discord ID и выдаёт ключ, который видит только сам игрок. Ключ действует 7 дней.'],
  ['Запустить скрипт', 'Игрок выполняет строку загрузки в Roblox и вставляет ключ в открывшееся окно.'],
  ['Общаться', 'Доступны каналы global, russian и english, личные сообщения, друзья и группы до 10 человек.'],
];

const owner_notes = [
  ['Сообщения', 'Вы читаете все каналы, личные и групповые переписки. Кнопка «Бан / мут» есть у каждого сообщения.'],
  ['Группы', 'Группу видят только те, кого в неё добавили. Вы видите все группы и можете удалить любую или убрать участника.'],
  ['Игроки', 'Видны имя, ID Roblox, IP, страна и устройство за 3 дня. Можно выдать бан или мут игроку, а также забанить IP.'],
  ['Ключи', 'Один Discord привязывается к одному Roblox. Ключ можно выдать, отозвать, а привязку сбросить.'],
  ['Защита', 'Антиспам: не больше 5 сообщений за 10 секунд, повторы отклоняются, за упорный спам автомут на 5 минут. Поток запросов с одного IP отсекается.'],
  ['Админ в игре', 'Discord ID из переменной ADMIN_DISCORD_IDS получают в чате кнопки удаления, мута и бана.'],
  ['Лимиты', 'На каждого игрока до 1000 сообщений и 10 фото, его старые удаляются сами. Всё хранится 30 дней.'],
];

const helper_steps = [
  ['Создать ключ', 'Откройте «Ключи», нажмите «Создать ключ» и выберите срок.'],
  ['Отдать игроку', 'Отправьте игроку строку загрузки и его ключ.'],
  ['Игрок входит', 'После ввода ключа в разделе «Ключи» появятся его Roblox ID, ник, IP и устройство.'],
  ['Следить за порядком', 'В «Сообщениях» и «Игроках» можно удалять сообщения, выдавать мут и бан.'],
];

const helper_notes = [
  ['Ваш чат', 'Игроки, сообщения и ключи отдельные, другие помощники их не видят.'],
  ['Что видно', 'Только общие каналы. Личные сообщения и группы вам недоступны.'],
  ['Лимиты', 'На каждого игрока до 1000 сообщений и 10 фото, его старые удаляются сами. Всё хранится 30 дней.'],
  ['Личные данные', 'IP и устройства игроков никому не передавайте.'],
];

const sum = (values) => values.reduce((total, value) => total + value, 0);
const short = (date) => new Date(`${date}T00:00:00Z`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function points(values, top, width, height) {
  return values.map((value, index) => `${(index / (values.length - 1)) * width},${height - (value / top) * (height - 4) - 2}`).join(' ');
}

function Spark({ values, color }) {
  const line = points(values, Math.max(1, ...values), 100, 40);
  return <svg className="spark" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true" style={{ color }}>
    <polygon points={`0,40 ${line} 100,40`} fill="currentColor" opacity=".13" />
    <polyline points={line} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
  </svg>;
}

function Chart({ days, series, hidden }) {
  const shown = metrics.filter((metric) => !hidden.includes(metric.id));
  const top = Math.max(1, ...shown.flatMap((metric) => series[metric.id]));
  if (!shown.some((metric) => series[metric.id].some(Boolean))) return <Empty icon={ChartColumn} text="Пока нет активности. График появится, когда игроки начнут пользоваться чатом." />;
  return <div className="chart">
    <span className="footnote">макс. {top}</span>
    <svg viewBox="0 0 600 180" preserveAspectRatio="none" role="img" aria-label="Активность по дням">
      {[2, 90, 178].map((y) => <line key={y} x1="0" x2="600" y1={y} y2={y} className="grid-line" />)}
      {shown.map((metric) => <polyline key={metric.id} points={points(series[metric.id], top, 600, 180)} fill="none" stroke={metric.color} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />)}
      {days.map((date, index) => <rect key={date} x={(index - .5) * (600 / (days.length - 1))} width={600 / (days.length - 1)} height="180" fill="transparent" className="column">
        <title>{`${short(date)}\n${shown.map((metric) => `${metric.label}: ${series[metric.id][index]}`).join('\n')}`}</title>
      </rect>)}
    </svg>
    <div className="axis footnote"><span>{short(days[0])}</span><span>{short(days[Math.floor(days.length / 2)])}</span><span>{short(days.at(-1))}</span></div>
  </div>;
}

export default function Overview({ helper }) {
  const { data, error } = useResource('/api/admin/overview', 15000);
  const [period, setPeriod] = useState(30);
  const [hidden, setHidden] = useState([]);
  const [copied, setCopied] = useState(false);
  const path = data?.space ? `/api/${data.space}` : '/orbit.lua';
  const loader = `loadstring(game:HttpGet("${typeof window === 'undefined' ? '' : window.location.origin}${path}"))()`;
  const days = data?.days.slice(-period);
  const series = data && Object.fromEntries(metrics.map((metric) => [metric.id, data.series[metric.id].slice(-period)]));

  async function copy() {
    try {
      await navigator.clipboard.writeText(loader);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  function change(id) {
    const all = data.series[id];
    if (period * 2 > all.length) return 'за всё время истории';
    const difference = sum(all.slice(-period)) - sum(all.slice(-period * 2, -period));
    return `${difference > 0 ? '+' : ''}${difference} к прошлым ${period} дням`;
  }

  return <>
    <Heading icon={ChartColumn} title="Обзор" hint="Загрузки, ключи, входы и сообщения за выбранный период">
      <div className="heading-side">
        <div className="segmented">{periods.map((value) => <button key={value} className={value === period ? 'active' : ''} aria-pressed={value === period} onClick={() => setPeriod(value)}>{value} дней</button>)}</div>
        {days && <span className="footnote">{short(days[0])} – {short(days.at(-1))} · UTC · <span className="live">●</span> обновляется</span>}
      </div>
    </Heading>
    <Notice text={error} />
    {data && !data.keys_enabled && <Notice tone="warning" text="Ключи выключены: чат открыт всем. Добавьте BOT_SECRET в Vercel и сделайте Redeploy." />}
    <p className="now">
      <span><b>{data?.online ?? '—'}</b> сейчас онлайн</span>
      <span><b>{data?.players ?? '—'}</b> всего игроков</span>
      <span><b>{data?.messages ?? '—'}</b> / {data?.limits.messages ?? '—'} сообщений</span>
      <span><b>{data?.photos ?? '—'}</b> / {data?.limits.photos ?? '—'} фото</span>
      <span><b>{data?.holders ?? '—'}</b> получали ключ</span>
    </p>
    <div className="stats">
      {metrics.map(({ id, label, icon: Icon, color }) => <article className="card stat" key={id}>
        <div className="stat-label"><span>{label}</span><Icon size={14} style={{ color }} /></div>
        <strong>{series ? sum(series[id]) : '—'}</strong>
        {series && <Spark values={series[id]} color={color} />}
        <span className="footnote">{data ? change(id) : 'Загрузка…'}</span>
      </article>)}
    </div>
    <section className="card">
      <div className="card-head">
        <div><h2><Activity size={15} />Активность по дням</h2><p className="footnote">За последние {period} дней. Подсчёт идёт с момента этого обновления.</p></div>
        <div className="legend">{metrics.map(({ id, label, color }) => <button key={id} className={hidden.includes(id) ? 'off' : ''} aria-pressed={!hidden.includes(id)} onClick={() => setHidden(hidden.includes(id) ? hidden.filter((item) => item !== id) : [...hidden, id])}><i style={{ background: color }} />{label}</button>)}</div>
      </div>
      {series ? <Chart days={days} series={series} hidden={hidden} /> : <Empty icon={ChartColumn} text="Загрузка…" />}
    </section>
    <section className="card">
      <h2>Строка для игроков{data?.space ? ` · чат ${data.space}` : ''}</h2>
      <div className="loader"><code>{loader}</code><button className="button primary" onClick={copy}>{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? 'Скопировано' : 'Копировать'}</button></div>
    </section>
    <section className="card">
      <h2>Встроить в свою гуишку</h2>
      <p className="muted">Чат загружается скрытым, а кнопка в вашем меню открывает и закрывает его. Right Shift тоже работает.</p>
      <pre className="snippet">{`getgenv().OrbitHidden = true\nlocal chat = ${loader}\n\n-- в обработчике кнопки вашей гуишки:\nchat:Toggle()`}</pre>
    </section>
    <details className="card" open={helper}>
      <summary>{helper ? 'С чего начать' : 'Как всё работает'}</summary>
      <div className="columns">
        <ol className="steps">{(helper ? helper_steps : player_steps).map(([title, text]) => <li key={title}><strong>{title}</strong><p>{text}</p></li>)}</ol>
        <dl className="notes">{(helper ? helper_notes : owner_notes).map(([title, text]) => <div key={title}><dt>{title}</dt><dd>{text}</dd></div>)}</dl>
      </div>
    </details>
  </>;
}
