'use client';

import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Gavel, Globe, RefreshCw, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import Moderation from './moderation';
import { Avatar, CopyButton, Empty, Heading, Notice, useResource } from './shared';
import { land, points } from './world-data';

const names = new Intl.DisplayNames(['ru'], { type: 'region' });

function countryName(code) {
  return points[code] ? names.of(code) : 'Страна неизвестна';
}

function Face({ player, avatars }) {
  const source = avatars[player.playerId];
  return source ? <img className="avatar" src={source} alt="" /> : <Avatar name={player.name} seed={player.playerId} />;
}

function Profile({ player, onClose, onModerate }) {
  const { data } = useResource(`/api/admin/roblox?id=${player.playerId}`);
  const profile = data?.profile;
  const card = useRef(null);
  useEffect(() => { card.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, []);
  return <section ref={card} className="card profile" aria-label={`Профиль ${player.name}`}>
    <button className="icon-button profile-close" onClick={onClose} aria-label="Закрыть профиль"><X size={16} /></button>
    <div className="profile-picture">{data?.avatar ? <img src={data.avatar} alt={`Персонаж ${player.name}`} /> : <Avatar name={player.name} seed={player.playerId} />}</div>
    <div className="profile-body">
      <h2>{profile?.display || player.name}{profile?.verified && <span className="badge success">проверен</span>}{profile?.banned && <span className="badge danger">забанен в Roblox</span>}</h2>
      {profile && <p className="muted">@{profile.name}</p>}
      {data && !profile && <p className="muted">Roblox сейчас не отдал профиль.</p>}
      {!data && <p className="muted">Загружаем профиль Roblox…</p>}
      {profile?.about && <p className="about">{profile.about}</p>}
      <dl className="facts">
        <dt>Roblox ID</dt><dd>{player.playerId}</dd>
        {profile?.created && <><dt>Аккаунт создан</dt><dd>{new Date(profile.created).toLocaleDateString('ru-RU')}</dd></>}
        {data?.friends != null && <><dt>Друзья</dt><dd>{data.friends}</dd></>}
        {data?.followers != null && <><dt>Подписчики</dt><dd>{data.followers}</dd></>}
        <dt>Страна</dt><dd>{countryName(player.country)}</dd>
        <dt>Защита</dt><dd>{player.shield ? 'запросы подписаны и зашифрованы' : 'старый клиент, без шифрования'}</dd>
        {player.tamper && <><dt>Хуки</dt><dd className="danger-text">{(player.tamper.flags || []).join(', ') || 'обнаружены'}</dd></>}
        <dt>IP</dt><dd>{player.ip}</dd>
        <dt>Устройство</dt><dd>{player.device || 'неизвестно'}</dd>
        <dt>Был в чате</dt><dd>{new Date(player.seenAt).toLocaleString('ru-RU')}</dd>
      </dl>
      <div className="chips">
        <button className="button primary" onClick={onModerate}><Gavel size={14} />Мут / бан</button>
        <a className="button" href={`https://www.roblox.com/users/${player.playerId}/profile`} target="_blank" rel="noreferrer"><ExternalLink size={14} />Профиль Roblox</a>
        <CopyButton value={String(player.playerId)} label="Копировать ID" />
      </div>
    </div>
  </section>;
}

export default function WorldMap() {
  const { data, error, reload } = useResource('/api/admin/visitors', 15000);
  const [country, setCountry] = useState(null);
  const [selected, setSelected] = useState(null);
  const [zoom, setZoom] = useState(false);
  const [moderated, setModerated] = useState(null);

  const unique = new Map();
  for (const visitor of data?.visitors || []) if (!unique.has(visitor.playerId)) unique.set(visitor.playerId, visitor);
  const players = [...unique.values()];
  const ids = players.map((player) => player.playerId).sort().join(',');
  const avatars = useResource(`/api/admin/avatars?ids=${ids}`).data?.avatars || {};

  const countries = new Map();
  for (const player of players) {
    const code = points[player.country] ? player.country : '';
    if (!countries.has(code)) countries.set(code, []);
    countries.get(code).push(player);
  }
  const ranking = [...countries].sort((left, right) => right[1].length - left[1].length);
  const shown = country === null ? players : countries.get(country) || [];
  const focus = zoom && points[country];
  const scale = focus ? 3 : 1;
  const view = focus ? `${Math.min(667, Math.max(0, focus[0] - 167))} ${Math.min(293, Math.max(0, focus[1] - 73))} 333 147` : '0 0 1000 440';
  const current = selected && players.find((player) => player.playerId === selected);

  function choose(code) {
    setCountry(code);
    setZoom(Boolean(code));
  }

  return <>
    <Heading icon={Globe} title="Карта" hint="Откуда заходили в чат за последние 3 дня">
      {country !== null && <button className="button" onClick={() => choose(null)}>Весь мир</button>}
      <button className="button" onClick={reload}><RefreshCw size={14} />Обновить</button>
    </Heading>
    <Notice text={error} />
    <div className="world">
      <svg viewBox={view} role="img" aria-label="Карта мира с игроками">
        <defs>
          <pattern id="dots" width={focus ? 3 : 6} height={focus ? 3 : 6} patternUnits="userSpaceOnUse"><circle cx={focus ? 1.5 : 3} cy={focus ? 1.5 : 3} r={focus ? 0.85 : 1.7} /></pattern>
        </defs>
        <path className="land" d={land} fill="url(#dots)" />
        {ranking.filter(([code]) => code).map(([code, list]) => {
          const [left, top] = points[code];
          const online = list.some((player) => player.online);
          const radius = (9 + Math.min(8, list.length)) / scale;
          return <g key={code} className={`pin${online ? ' online' : ''}${code === country ? ' active' : ''}`} transform={`translate(${left} ${top})`} onClick={() => choose(code)} onKeyDown={(event) => event.key === 'Enter' && choose(code)} tabIndex={0} role="button" aria-label={`${countryName(code)}: ${list.length}`}>
            <title>{`${countryName(code)}: ${list.length}\n${list.slice(0, 8).map((player) => player.name).join('\n')}`}</title>
            {online && <circle className="pulse" r={radius} />}
            <circle className="body" r={radius} />
            <text dy=".35em" fontSize={11 / scale}>{list.length}</text>
          </g>;
        })}
      </svg>
    </div>
    <p className="now">
      <span><b>{players.length}</b> игроков</span>
      <span><b>{players.filter((player) => player.online).length}</b> онлайн</span>
      <span><b>{ranking.filter(([code]) => code).length}</b> стран</span>
    </p>
    <div className="chips">
      {ranking.map(([code, list]) => <button key={code || 'none'} className={code === country ? 'chip active' : 'chip'} onClick={() => choose(code)}>{code ? countryName(code) : 'Неизвестно'} · {list.length}</button>)}
    </div>
    {current && <Profile key={current.playerId} player={current} onClose={() => setSelected(null)} onModerate={() => setModerated({ uid: Number(current.playerId), name: current.name })} />}
    {!players.length && <div className="dashed"><Empty icon={Globe} text={!data ? 'Загрузка…' : 'Пока никто не заходил'} /></div>}
    <div className="player-grid">
      {shown.map((player) => <button key={player.playerId} className={player.playerId === selected ? 'card player active' : 'card player'} onClick={() => setSelected(player.playerId)}>
        <Face player={player} avatars={avatars} />
        <span className="row-main"><strong>{player.name}</strong><span className="muted">{countryName(player.country)}</span></span>
        {player.tamper && <span className="badge danger" title="обнаружены хуки"><ShieldAlert size={12} /></span>}
        {player.shield && !player.tamper && <span className="badge" title="запросы зашифрованы"><ShieldCheck size={12} /></span>}
        {player.online && <span className="live" title="онлайн">●</span>}
      </button>)}
    </div>
    <p className="footnote">Страна определяется по IP и может не совпадать с настоящей, например при VPN.</p>
    {moderated && <Moderation player={moderated} onClose={() => setModerated(null)} />}
  </>;
}
