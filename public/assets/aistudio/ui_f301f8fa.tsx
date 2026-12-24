import React, { useEffect, useState } from 'react';
const P: Record<string, string> = {
  overview: 'M4 13h6V4H4zM14 20h6V11h-6zM14 4h6v4h-6zM4 20h6v-4H4z', enquiries: 'M4 5h16v11H8l-4 4z', students: 'M16 20v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM20 20v-2a4 4 0 0 0-3-3.9',
  applications: 'M6 3h9l4 4v14H6zM14 3v5h5', tasks: 'M9 11l3 3 8-8M20 12v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h11', team: 'M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6', sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z', plus: 'M12 5v14M5 12h14', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5', x: 'M6 6l12 12M18 6L6 18', menu: 'M4 6h16M4 12h16M4 18h16',
  back: 'M15 6l-6 6 6 6', check: 'M5 12l5 5 9-10', edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
};
export const Icon = ({ n, s = 18 }: { n: string; s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n]} /></svg>;
export function Modal({ title, onClose, children, foot, wide }: { title: string; onClose: () => void; children: React.ReactNode; foot?: React.ReactNode; wide?: boolean }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  return <div className="ovl" onMouseDown={e => e.target === e.currentTarget && onClose()}><div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title}>
    <div className="mh"><h3>{title}</h3><button className="ib" onClick={onClose} aria-label="Close"><Icon n="x" /></button></div><div className="mb">{children}</div>{foot && <div className="mf">{foot}</div>}</div></div>;
}
export const Confirm = ({ title, text, label, onYes, onNo }: { title: string; text: string; label: string; onYes: () => void; onNo: () => void }) =>
  <Modal title={title} onClose={onNo} foot={<><button className="btn ghost" onClick={onNo}>Cancel</button><button className="btn danger" onClick={onYes}>{label}</button></>}><p className="muted">{text}</p></Modal>;
export const Field = ({ label, err, help, children, span }: { label: string; err?: string; help?: string; children: React.ReactNode; span?: boolean }) =>
  <label className={'fld' + (span ? ' span' : '')}><span className="fl">{label}</span>{children}{help && <small>{help}</small>}{err && <em className="err">{err}</em>}</label>;
export const Badge = ({ tone = 'info', children }: { tone?: string; children: React.ReactNode }) => <span className={'badge ' + tone}>{children}</span>;
export const Sel = ({ v, on, o, ph, cls, disabled }: { v: string; on: (v: string) => void; o: { id: string; label: string }[]; ph?: string; cls?: string; disabled?: boolean }) =>
  <select className={'in ' + (cls || '')} value={v} disabled={disabled} onChange={e => on(e.target.value)}>{ph !== undefined && <option value="">{ph}</option>}{o.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select>;
export const Tabs = ({ tabs, v, on }: { tabs: [string, string][]; v: string; on: (v: string) => void }) =>
  <div className="tabs" role="tablist">{tabs.map(([id, l]) => <button key={id} role="tab" aria-selected={v === id} className={v === id ? 'on' : ''} onClick={() => on(id)}>{l}</button>)}</div>;
export const Empty = ({ title, text, action }: { title: string; text?: string; action?: React.ReactNode }) => <div className="empty"><strong>{title}</strong>{text && <p>{text}</p>}{action}</div>;
export const Search = ({ v, on, ph }: { v: string; on: (v: string) => void; ph: string }) => <div className="search"><Icon n="search" s={16} /><input value={v} onChange={e => on(e.target.value)} placeholder={ph} aria-label={ph} /></div>;
export const Page = ({ title, sub, action, children }: { title: string; sub?: string; action?: React.ReactNode; children: React.ReactNode }) =>
  <div className="page"><div className="ph"><div><h1>{title}</h1>{sub && <p className="muted">{sub}</p>}</div>{action}</div>{children}</div>;
export interface Col<T> { h: string; r: (x: T) => React.ReactNode; s?: (x: T) => string | number }
export function Table<T extends { id: string }>({ cols, rows, onRow, empty, size = 8 }: { cols: Col<T>[]; rows: T[]; onRow?: (x: T) => void; empty: React.ReactNode; size?: number }) {
  const [sc, setSc] = useState(-1); const [dir, setDir] = useState(1); const [pg, setPg] = useState(0);
  let r = rows; if (sc >= 0 && cols[sc].s) { const f = cols[sc].s!; r = [...rows].sort((a, b) => (f(a) > f(b) ? dir : f(a) < f(b) ? -dir : 0)); }
  const pages = Math.max(1, Math.ceil(r.length / size)); const p = Math.min(pg, pages - 1);
  if (!rows.length) return <div className="card">{empty}</div>;
  return <div className="card tcard"><div className="twrap"><table className="tbl"><thead><tr>{cols.map((c, i) => <th key={i} className={c.s ? 'srt' : ''} onClick={() => c.s && (sc === i ? setDir(-dir) : (setSc(i), setDir(1)))} aria-sort={sc === i ? (dir > 0 ? 'ascending' : 'descending') : undefined}>{c.h}{sc === i ? (dir > 0 ? ' ↑' : ' ↓') : ''}</th>)}</tr></thead>
    <tbody>{r.slice(p * size, p * size + size).map(x => <tr key={x.id} className={onRow ? 'click' : ''} onClick={() => onRow?.(x)}>{cols.map((c, i) => <td key={i} data-l={c.h}>{c.r(x)}</td>)}</tr>)}</tbody></table></div>
    {pages > 1 && <div className="pager"><span className="muted">{r.length} records</span><div><button className="btn ghost sm" disabled={p === 0} onClick={() => setPg(p - 1)}>Previous</button><span className="pn">{p + 1} / {pages}</span><button className="btn ghost sm" disabled={p >= pages - 1} onClick={() => setPg(p + 1)}>Next</button></div></div>}</div>;
}
export const Stat = ({ n, l, onClick }: { n: number; l: string; onClick?: () => void }) => <button className="stat" onClick={onClick}><b>{n}</b><span>{l}</span></button>;
