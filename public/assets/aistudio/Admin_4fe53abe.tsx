import React, { useState } from 'react';
import { useApp, uid, usage, managedUserIds } from '../store';
import { Badge, Col, Confirm, Empty, Field, Icon, Modal, Page, Sel, Table, Tabs } from '../ui';
import type { Field as CF, FieldType, ListKey, Module, Role, RolePerm, Scope, User } from '../types';
const ROLES = [{ id: 'admin', label: 'Administrator' }, { id: 'manager', label: 'Manager' }, { id: 'employee', label: 'Employee' }];
export function Team() {
  const { db, set, can, me, role, toast, vis } = useApp(); const [edit, setEdit] = useState<User | 'new' | null>(null); const [off, setOff] = useState<User | null>(null);
  const managed = managedUserIds(db, me.id); const rows = db.users.filter(u => role === 'admin' || managed.has(u.id)); const tn = (id: string) => db.teams.find(t => t.id === id)?.name || '—'; const managerName = (id: string) => { const user = db.users.find(x => x.id === id); return user && (role === 'admin' || managed.has(id)) ? user.name : '—'; }; const mg = db.users.filter(u => u.role !== 'employee');
  const cols: Col<User>[] = [{ h: 'Name', s: u => u.name, r: u => <><span className="nm">{u.name}</span><span className="sub">{u.email}</span></> }, { h: 'Role', s: u => u.role, r: u => ROLES.find(r => r.id === u.role)?.label }, { h: 'Team', s: u => tn(u.teamId), r: u => tn(u.teamId) }, { h: 'Reports to', r: u => managerName(u.managerId) },
    { h: 'Open tasks', r: u => db.tasks.filter(t => t.assigneeId === u.id && !t.done && vis('tasks', t)).length }, { h: 'Account', r: u => <Badge tone={u.active ? 'ok' : 'bad'}>{u.active ? 'Active' : 'Deactivated'}</Badge> },
    { h: '', r: u => can('manageTeam') && <span style={{ display: 'flex', gap: 6 }}><button className="btn ghost sm" onClick={() => setEdit(u)}>Edit</button>{u.id !== me.id && (u.active ? <button className="btn ghost sm" onClick={() => setOff(u)}>Deactivate</button> : <button className="btn ghost sm" onClick={() => { set(d => (d.users.find(x => x.id === u.id)!.active = true)); toast('Account activated'); }}>Activate</button>)}</span> }];
  return <Page title="Team" sub={role === 'admin' ? 'Accounts, roles and reporting lines.' : 'Your team members. Only administrators can change accounts.'} action={can('manageTeam') && <button className="btn" onClick={() => setEdit('new')}><Icon n="plus" s={16} />Add employee</button>}>
    <Table cols={cols} rows={rows} empty={<Empty title="No team members" />} />
    {edit && <UserForm init={edit === 'new' ? undefined : edit} mg={mg} onClose={() => setEdit(null)} />}
    {off && <Confirm title="Deactivate account?" text={`${off.name} will no longer be able to sign in. Their records and history stay in the system.`} label="Deactivate" onNo={() => setOff(null)} onYes={() => { set(d => (d.users.find(x => x.id === off.id)!.active = false)); toast('Account deactivated'); setOff(null); }} />}</Page>;
}
function UserForm({ init, mg, onClose }: { init?: User; mg: User[]; onClose: () => void }) {
  const { db, set, toast } = useApp(); const [u, setU] = useState<User>(init || { id: '', name: '', email: '', role: 'employee', teamId: db.teams[0].id, managerId: '', active: true }); const [err, setErr] = useState('');
  const save = () => { if (!u.name.trim() || !/^\S+@\S+\.\S+$/.test(u.email)) return setErr('Enter a name and a valid email.'); if (u.managerId && managedUserIds(db, u.id || '__new__').has(u.managerId)) return setErr('An employee cannot report to themselves or one of their own reports.'); set(d => { if (u.id) Object.assign(d.users.find(x => x.id === u.id)!, u); else d.users.push({ ...u, id: uid('u') }); }); toast(u.id ? 'Employee updated' : 'Employee added'); onClose(); };
  return <Modal title={u.id ? 'Edit employee' : 'Add employee'} onClose={onClose} foot={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>{u.id ? 'Save changes' : 'Add employee'}</button></>}>
    <div className="form"><Field label="Full name" err={err} span><input className="in" autoFocus value={u.name} onChange={e => { setU({ ...u, name: e.target.value }); setErr(''); }} /></Field><Field label="Email" span><input className="in" value={u.email} onChange={e => setU({ ...u, email: e.target.value })} /></Field>
      <Field label="Role template"><Sel v={u.role} on={v => setU({ ...u, role: v as Role })} o={ROLES} /></Field><Field label="Team"><Sel v={u.teamId} on={v => setU({ ...u, teamId: v })} o={db.teams.map(t => ({ id: t.id, label: t.name }))} /></Field>
      <Field label="Reports to" span><Sel v={u.managerId} on={v => setU({ ...u, managerId: v })} ph="Nobody" o={mg.filter(m => m.id !== u.id).map(m => ({ id: m.id, label: m.name }))} /></Field></div></Modal>;
}
const KEYS: [ListKey, string][] = [['countries', 'Countries'], ['universities', 'Universities'], ['programs', 'Programs'], ['studyLevels', 'Study levels'], ['leadSources', 'Lead sources'], ['enquiryStatuses', 'Enquiry statuses'], ['studentStatuses', 'Student statuses'], ['applicationStatuses', 'Application statuses'], ['intakes', 'Intake periods'], ['docCategories', 'Document categories'], ['taskTypes', 'Task types']];
function Lists() {
  const { db, set, toast } = useApp(); const [k, setK] = useState<ListKey>('countries'); const [nw, setNw] = useState(''); const [par, setPar] = useState(''); const [del, setDel] = useState<string | null>(null); const items = db.lists[k];
  const add = () => { if (!nw.trim()) return; if (k === 'universities' && !par) return toast('Choose a country before adding a university.'); if (items.some(i => i.label.toLowerCase() === nw.trim().toLowerCase())) return toast('That option already exists'); set(d => d.lists[k].push({ id: nw.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + uid('').slice(-3), label: nw.trim(), active: true, ...(k === 'universities' ? { parent: par } : {}) })); setNw(''); toast('Option added'); };
  const up = (id: string, f: (o: any) => void) => set(d => f(d.lists[k].find(o => o.id === id)!));
  return <div className="split"><div className="lists">{KEYS.map(([id, l]) => <button key={id} className={k === id ? 'on' : ''} onClick={() => setK(id)}>{l}</button>)}</div>
    <div className="card"><p className="muted" style={{ marginBottom: 8 }}>Changes apply to every dropdown straight away. Options in use can be deactivated but not deleted.</p>
      {items.map(o => { const n = usage(db, k, o.id); return <div key={o.id} className={'row' + (o.active ? '' : ' off')}><input className="in" aria-label="Option label" value={o.label} onChange={e => up(o.id, x => (x.label = e.target.value))} />
        {k === 'universities' && <Sel v={o.parent || ''} disabled={n > 0} on={v => { if (v) up(o.id, x => (x.parent = v)); }} ph="Choose country" o={db.lists.countries} />}<span className="muted" style={{ whiteSpace: 'nowrap', fontSize: 13 }}>{n} in use</span>
        <button className="btn ghost sm" onClick={() => up(o.id, x => (x.active = !x.active))}>{o.active ? 'Deactivate' : 'Activate'}</button>{n === 0 && <button className="btn ghost sm" onClick={() => setDel(o.id)}>Delete</button>}</div>; })}
      <div className="row"><input className="in" placeholder={`Add to ${KEYS.find(x => x[0] === k)![1].toLowerCase()}…`} value={nw} onChange={e => setNw(e.target.value)} onKeyDown={e => e.key === 'Enter' && add()} />{k === 'universities' && <Sel v={par} on={setPar} ph="Choose country" o={db.lists.countries.filter(c => c.active)} />}<button className="btn" onClick={add}>Add option</button></div></div>
    {del && <Confirm title="Delete option?" text="This option isn’t used by any record, so it can be removed safely." label="Delete" onNo={() => setDel(null)} onYes={() => { set(d => (d.lists[k] = d.lists[k].filter(o => o.id !== del))); setDel(null); toast('Option deleted'); }} />}</div>;
}
const TYPES: [FieldType, string][] = [['text', 'Short text'], ['long', 'Long text'], ['number', 'Number'], ['date', 'Date'], ['dropdown', 'Dropdown'], ['multi', 'Multi-select'], ['checkbox', 'Checkbox']];
function Fields() {
  const { db, set, toast } = useApp(); const [edit, setEdit] = useState<CF | 'new' | null>(null);
  return <div><div className="card" style={{ marginBottom: 16 }}><h2>Standard fields</h2><p className="muted">Built in and always available: name, contact number, email, date of birth, nationality, address, qualifications, study preferences, documents and management details.</p></div>
    <div className="card"><div className="ph" style={{ marginBottom: 8 }}><h2>Custom fields</h2><button className="btn" onClick={() => setEdit('new')}><Icon n="plus" s={16} />Add field</button></div>
      {db.fields.map(f => <div key={f.id} className={'row' + (f.active ? '' : ' off')}><span style={{ flex: 1 }}><b>{f.label}</b><span className="muted"> · {TYPES.find(t => t[0] === f.type)![1]}{f.required ? ' · required' : ''}</span></span><button className="btn ghost sm" onClick={() => setEdit(f)}>Edit</button><button className="btn ghost sm" onClick={() => { set(d => (d.fields.find(x => x.id === f.id)!.active = !f.active)); toast(f.active ? 'Field deactivated' : 'Field activated'); }}>{f.active ? 'Deactivate' : 'Activate'}</button></div>)}</div>
    {edit && <FieldForm init={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}</div>;
}
function FieldForm({ init, onClose }: { init?: CF; onClose: () => void }) {
  const { set, toast } = useApp(); const [f, setF] = useState<CF & { o: string }>({ id: '', label: '', type: 'text', help: '', required: false, active: true, options: [], ...init, o: (init?.options || []).join(', ') } as any); const [err, setErr] = useState('');
  const pick = f.type === 'dropdown' || f.type === 'multi';
  const save = () => { const opts = f.o.split(',').map(x => x.trim()).filter(Boolean); if (!f.label.trim()) return setErr('Give the field a label.'); if (pick && opts.length < 2) return setErr('Add at least two options, separated by commas.');
    const { o, ...rec } = f; set(d => { const r = { ...rec, options: pick ? opts : [] }; if (f.id) Object.assign(d.fields.find(x => x.id === f.id)!, r); else d.fields.push({ ...r, id: uid('cf') }); }); toast(f.id ? 'Field updated' : 'Field added'); onClose(); };
  return <Modal title={f.id ? 'Edit custom field' : 'Add custom field'} onClose={onClose} foot={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>{f.id ? 'Save field' : 'Add field'}</button></>}>
    <div className="form"><Field label="Label" err={err} span><input className="in" autoFocus value={f.label} onChange={e => { setF({ ...f, label: e.target.value }); setErr(''); }} /></Field><Field label="Type" span><Sel v={f.type} on={v => setF({ ...f, type: v as FieldType })} o={TYPES.map(([id, label]) => ({ id, label }))} /></Field>
      {pick && <Field label="Options" help="Separate with commas." span><input className="in" value={f.o} onChange={e => setF({ ...f, o: e.target.value })} /></Field>}<Field label="Help text" span><input className="in" value={f.help} onChange={e => setF({ ...f, help: e.target.value })} /></Field>
      <label className="ck"><input type="checkbox" checked={f.required} onChange={e => setF({ ...f, required: e.target.checked })} />Required</label><label className="ck"><input type="checkbox" checked={f.active} onChange={e => setF({ ...f, active: e.target.checked })} />Active</label></div></Modal>;
}
const MODS: [Module, string][] = [['enquiries', 'Enquiries'], ['students', 'Students'], ['applications', 'Applications'], ['tasks', 'Tasks']];
const SCOPES: { id: Scope; label: string }[] = [{ id: 'all', label: 'All organisation records' }, { id: 'team', label: 'Team records' }, { id: 'assigned', label: 'Assigned records' }, { id: 'created', label: 'Records they created' }, { id: 'none', label: 'No access' }];
const ACTS: [keyof RolePerm['actions'], string][] = [['create', 'Create records'], ['edit', 'Edit records'], ['assign', 'Assign to others'], ['viewTeam', 'See the Team section'], ['manageTeam', 'Manage employee accounts'], ['manageSettings', 'Manage settings']];
function Perms() {
  const { db, set, toast } = useApp();
  return <div><p className="muted" style={{ marginBottom: 12 }}>Role templates control navigation and which records each role can see. In the real product these rules are enforced on the server for every API request. Switch roles in the top bar to try them.</p>
    <div className="perm">{ROLES.map(r => { const p = db.perms[r.id as Role]; return <div className="card" key={r.id}><h2>{r.label}</h2>
      {MODS.map(([m, l]) => <Field key={m} label={`${l} visibility`}><Sel v={p.scopes[m]} on={v => { set(d => (d.perms[r.id as Role].scopes[m] = v as Scope)); toast('Permissions updated'); }} o={SCOPES} cls="" /></Field>)}
      <div className="fl" style={{ margin: '8px 0 4px' }}>Actions</div>{ACTS.map(([a, l]) => <label className="ck" key={a}><input type="checkbox" checked={p.actions[a]} disabled={r.id === 'admin' && (a === 'manageSettings' || a === 'manageTeam')} onChange={e => { set(d => (d.perms[r.id as Role].actions[a] = e.target.checked)); toast('Permissions updated'); }} />{l}</label>)}</div>; })}</div></div>;
}
export function Settings() {
  const { can } = useApp(); const [tab, setTab] = useState('lists');
  if (!can('manageSettings')) return <Page title="Settings"><Empty title="You don’t have access to settings" text="Ask an administrator to change dropdown lists, fields or permissions." /></Page>;
  return <Page title="Settings" sub="Configure lists, student fields and who can see what."><Tabs v={tab} on={setTab} tabs={[['lists', 'Manage lists'], ['fields', 'Custom student fields'], ['perms', 'Permissions']]} />{tab === 'lists' ? <Lists /> : tab === 'fields' ? <Fields /> : <Perms />}</Page>;
}
