import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Ctx, inScope, managedUserIds } from './store';
import type { AppCtx } from './store';
import { seed } from './demo/data';
import { Icon } from './ui';
import type { DB, ListKey, Module, Role } from './types';
import { Overview } from './pages/Overview'; import { Enquiries } from './pages/Enquiries'; import { Students } from './pages/Students'; import { Applications } from './pages/Applications'; import { Tasks } from './pages/Tasks'; import { Team, Settings } from './pages/Admin';
const NAV: [string, string, string][] = [['overview', 'Overview', 'overview'], ['enquiries', 'Enquiries', 'enquiries'], ['students', 'Students', 'students'], ['applications', 'Applications', 'applications'], ['tasks', 'My Tasks', 'tasks'], ['team', 'Team', 'team'], ['settings', 'Settings', 'settings']];
const DEMO_USER: Record<Role, string> = { admin: 'u1', manager: 'u2', employee: 'u3' };
export default function App() {
  const [db, setDb] = useState<DB>(seed); const [role, setRole] = useState<Role>('admin'); const [page, setPage] = useState('overview'); const [sel, setSel] = useState<string | null>(null); const [msg, setMsg] = useState(''); const [open, setOpen] = useState(false); const [ready, setReady] = useState(false);
  const [theme, setTheme] = useState<string>(() => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]); useEffect(() => { const t = setTimeout(() => setReady(true), 450); return () => clearTimeout(t); }, []);
  const set = useCallback((f: (d: DB) => void) => setDb(d => { const n = structuredClone(d); f(n); return n; }), []);
  const toast = useCallback((m: string) => { setMsg(m); setTimeout(() => setMsg(''), 2200); }, []);
  const me = db.users.find(u => u.id === DEMO_USER[role])!; const perm = db.perms[role];
  const can = (a: keyof typeof perm.actions) => perm.actions[a];
  const vis = (m: Module, rec: any): boolean => {
    if (!rec || perm.scopes[m] === 'none') return false;
    if (m === 'applications') {
      const student = db.students.find(s => s.id === rec.studentId);
      // An application never reveals a student record the current role cannot see.
      if (!student || !inScope(db, me, perm.scopes.students, student.assigneeId, student.createdBy)) return false;
      return inScope(db, me, perm.scopes.applications, student.assigneeId, rec.createdBy);
    }
    if (m === 'tasks' && rec.link) {
      const linked = rec.link.kind === 'enquiry'
        ? db.enquiries.find(x => x.id === rec.link.id)
        : rec.link.kind === 'student'
          ? db.students.find(x => x.id === rec.link.id)
          : db.applications.find(x => x.id === rec.link.id);
      const linkedModule = rec.link.kind === 'enquiry' ? 'enquiries' : rec.link.kind === 'student' ? 'students' : 'applications';
      if (!linked || !vis(linkedModule, linked)) return false;
    }
    return inScope(db, me, perm.scopes[m], rec.assigneeId || '', rec.createdBy || '');
  };
  const lbl = (k: ListKey, id: string) => db.lists[k].find(o => o.id === id)?.label || '';
  const opts = (k: ListKey, cur?: string | string[]) => db.lists[k].filter(o => o.active || (Array.isArray(cur) ? cur.includes(o.id) : o.id === cur));
  const assignable = () => { const managed = managedUserIds(db, me.id); return db.users.filter(u => u.active && (can('assign') ? (role === 'admin' || managed.has(u.id)) : u.id === me.id)); };
  const go = (p: string, id?: string) => { setPage(p); setSel(id || null); setOpen(false); window.scrollTo(0, 0); };
  const allowed = (p: string) => p === 'settings' ? can('manageSettings') : p === 'team' ? can('viewTeam') : ['enquiries', 'students', 'applications', 'tasks'].includes(p) ? perm.scopes[p as Module] !== 'none' : true;
  const cur = allowed(page) ? page : 'overview';
  const ctx: AppCtx = { db, set, me, role, can, vis, lbl, opts, assignable, uname: id => db.users.find(u => u.id === id)?.name || 'Unassigned', toast, go, sel, setSel };
  const dueN = perm.scopes.tasks === 'none' ? 0 : db.tasks.filter(t => !t.done && vis('tasks', t) && t.assigneeId === me.id && t.due <= new Date().toISOString().slice(0, 10)).length;
  const View = { overview: Overview, enquiries: Enquiries, students: Students, applications: Applications, tasks: Tasks, team: Team, settings: Settings }[cur]!;
  return <Ctx.Provider value={ctx}><div className="app">
    <aside className={'side' + (open ? ' open' : '')}><div className="brand"><div className="logo">P</div><div><b>Pak Euro Links</b><small>Management System</small></div></div>
      <nav className="nav" aria-label="Main">{NAV.filter(n => allowed(n[0])).map(([id, l, ic]) => <button key={id} className={cur === id ? 'on' : ''} aria-current={cur === id ? 'page' : undefined} onClick={() => go(id)}><Icon n={ic} />{l}{id === 'tasks' && dueN > 0 && <span className="cnt">{dueN}</span>}</button>)}</nav>
      <div className="demo">Prototype with demo data. Nothing is saved to a database.</div></aside>
    {open && <div className="ovl" style={{ zIndex: 30 }} onClick={() => setOpen(false)} />}
    <div className="main"><header className="top"><button className="ib burger" onClick={() => setOpen(true)} aria-label="Open menu"><Icon n="menu" /></button><div className="sp" />
      <label className="role"><span>Demo role</span><select className="in" value={role} onChange={e => { setRole(e.target.value as Role); setSel(null); toast(`Viewing as ${e.target.value}`); }} aria-label="Demo role"><option value="admin">Administrator</option><option value="manager">Manager</option><option value="employee">Employee</option></select></label>
      <div className="who"><b>{me.name}</b><span className="muted">{db.teams.find(t => t.id === me.teamId)?.name}</span></div>
      <button className="ib" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}><Icon n={theme === 'dark' ? 'sun' : 'moon'} /></button></header>
      {ready ? <View key={cur + role} /> : <div className="page"><div className="grid g4"><div className="skel" /><div className="skel" /><div className="skel" /><div className="skel" /></div></div>}</div>
    {msg && <div className="toast" role="status">{msg}</div>}</div></Ctx.Provider>;
}
