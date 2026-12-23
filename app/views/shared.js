'use client';

import { useCallback, useEffect, useState } from 'react';

export async function request(url, method, body) {
  const response = await fetch(url, { method: method || 'GET', cache: 'no-store', headers: body && { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) window.location.reload();
  if (!response.ok) throw new Error(data.error || 'Сервер не отвечает.');
  return data;
}

export function useResource(url, interval) {
  const [state, setState] = useState({ url: null, data: null, error: '' });

  const reload = useCallback(async () => {
    try {
      const data = await request(url);
      setState({ url, data, error: '' });
    } catch (failure) {
      setState((current) => ({ ...current, url, error: failure.message }));
    }
  }, [url]);

  useEffect(() => {
    reload();
    if (!interval) return undefined;
    const timer = setInterval(() => { if (!document.hidden) reload(); }, interval);
    return () => clearInterval(timer);
  }, [reload, interval]);

  const fresh = state.url === url;
  return { data: fresh ? state.data : null, error: fresh ? state.error : '', reload };
}

export function Heading({ icon: Icon, title, hint, children }) {
  return <header className="heading">
    <span className="tile"><Icon size={20} /></span>
    <div className="heading-text"><h1>{title}</h1><p>{hint}</p></div>
    <div className="heading-actions">{children}</div>
  </header>;
}

export function Notice({ text, tone = 'danger' }) {
  if (!text) return null;
  return <p className={`notice notice-${tone}`} role="status">{text}</p>;
}

export function CopyButton({ value, label }) {
  const [copied, setCopied] = useState(false);
  return <button type="button" className="chip" title="Скопировать" onClick={() => navigator.clipboard.writeText(value).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>{copied ? 'Скопировано' : label}</button>;
}

export function Avatar({ name, seed }) {
  return <span className="avatar" style={{ '--hue': (Number(seed) * 47) % 360 }}>{(name || '?').slice(0, 1).toUpperCase()}</span>;
}

export function Empty({ icon: Icon, text }) {
  return <div className="empty"><Icon size={28} /><p>{text}</p></div>;
}

export function duration(seconds) {
  const hours = Math.floor(seconds / 3600);
  if (hours >= 24) return `${Math.floor(hours / 24)} д ${hours % 24} ч`;
  if (hours) return `${hours} ч`;
  return `${Math.max(1, Math.floor(seconds / 60))} мин`;
}
