import React, { useState } from 'react';
import { useApp, uid, fmt, toneOf } from '../store';
import { Badge, Empty, Field, Icon, Modal, Page, Sel, Tabs } from '../ui';
import { TODAY } from '../demo/data';
import type { Task } from '../types';
export function TaskForm({ onClose, preset }: { onClose: () => void; preset?: Partial<Task> }) {
  const { db, set, me, assignable, opts, toast, vis, can, role } = useApp();
  const [t, setT] = useState<Task>({ id: '', title: '', desc: '', type: 'general', assigneeId: me.id, due: TODAY, priority: 'medium', done: false, createdBy: me.id, ...preset });
  const [err, setErr] = useState('');
  const kind = t.link?.kind || '';
  const targets = kind === 'enquiry' ? db.enquiries.filter(e => vis('enquiries', e)).map(e => ({ id: e.id, label: e.name })) : kind === 'student' ? db.students.filter(s => vis('students', s)).map(s => ({ id: s.id, label: s.name })) : kind === 'application' ? db.applications.filter(a => vis('applications', a)).map(a => ({ id: a.id, label: `${db.students.find(s => s.id === a.studentId)?.name} · ${db.lists.universities.find(u => u.id === a.university)?.label}` })) : [];
  const linkOptions = ([{ id: 'enquiry', label: 'Enquiry' }, { id: 'student', label: 'Student' }, { id: 'application', label: 'Application' }] as const).filter(o => db.perms[role].scopes[o.id === 'enquiry' ? 'enquiries' : o.id === 'student' ? 'students' : 'applications'] !== 'none');
  const save = () => { if (t.id ? !can('edit') : !can('create')) return setErr('You do not have permission to save this task.'); if (!t.title.trim()) return setErr('Give the task a title.'); if (!t.due) return setErr('Choose a due date.'); if (kind && !targets.some(x => x.id === t.link?.id)) return setErr('Choose an accessible related record or clear the relationship.');
    set(d => { if (t.id) Object.assign(d.tasks.find(x => x.id === t.id)!, t); else d.tasks.unshift({ ...t, id: uid('t') }); }); toast(t.id ? 'Task updated' : 'Task created'); onClose(); };
  return <Modal title={t.id ? 'Edit task' : 'New task'} onClose={onClose} foot={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>{t.id ? 'Save task' : 'Create task'}</button></>}>
    <div className="form"><Field label="Title" err={err} span><input className="in" autoFocus value={t.title} onChange={e => { setT({ ...t, title: e.target.value }); setErr(''); }} /></Field>
      <Field label="Type"><Sel v={t.type} on={v => setT({ ...t, type: v })} o={opts('taskTypes', t.type)} /></Field><Field label="Priority"><Sel v={t.priority} on={v => setT({ ...t, priority: v as any })} o={[{ id: 'high', label: 'High' }, { id: 'medium', label: 'Medium' }, { id: 'low', label: 'Low' }]} /></Field>
      <Field label="Assigned to"><Sel v={t.assigneeId} disabled={!can('assign')} on={v => setT({ ...t, assigneeId: v })} o={assignable().map(u => ({ id: u.id, label: u.name }))} /></Field><Field label="Due date"><input type="date" className="in" value={t.due} onChange={e => setT({ ...t, due: e.target.value })} /></Field>
      <Field label="Related to"><Sel v={kind} disabled={!!t.id && !can('edit')} ph="Nothing" on={v => setT({ ...t, link: v ? { kind: v as any, id: '' } : undefined })} o={linkOptions} /></Field>
      <Field label="Record">{kind ? <Sel v={t.link?.id || ''} ph="Choose…" on={v => setT({ ...t, link: { kind: kind as any, id: v } })} o={targets} /> : <input className="in" disabled placeholder="—" />}</Field>
      <Field label="Description" span><textarea className="in" value={t.desc} onChange={e => setT({ ...t, desc: e.target.value })} /></Field></div></Modal>;
}
export function Tasks() {
  const { db, set, vis, can, lbl, uname, me, role, go, toast } = useApp();
  const [f, setF] = useState('open'); const [scope, setScope] = useState('mine'); const [edit, setEdit] = useState<Task | 'new' | null>(null);
  const all = db.tasks.filter(t => vis('tasks', t) && (scope === 'all' || t.assigneeId === me.id));
  const flt = { overdue: (t: Task) => !t.done && t.due < TODAY, today: (t: Task) => !t.done && t.due === TODAY, upcoming: (t: Task) => !t.done && t.due > TODAY, done: (t: Task) => t.done, open: (t: Task) => !t.done } as Record<string, (t: Task) => boolean>;
  const rows = all.filter(flt[f]).sort((a, b) => a.due.localeCompare(b.due));
  const toggle = (t: Task) => { set(d => { const x = d.tasks.find(y => y.id === t.id)!; x.done = !x.done; }); toast(t.done ? 'Task reopened' : 'Task completed'); };
  const ref = (t: Task) => { if (!t.link) return null; const l = t.link; const nm = l.kind === 'enquiry' ? db.enquiries.find(e => e.id === l.id)?.name : l.kind === 'student' ? db.students.find(s => s.id === l.id)?.name : (() => { const a = db.applications.find(x => x.id === l.id); return a ? `${db.students.find(s => s.id === a.studentId)?.name} · ${lbl('universities', a.university)}` : ''; })();
    return nm ? <> · <a href="#" onClick={e => { e.preventDefault(); l.kind === 'enquiry' ? go('enquiries') : l.kind === 'student' ? go('students', l.id) : go('applications'); }}>{nm}</a></> : null; };
  const tabs: [string, string][] = [['open', `Open (${all.filter(flt.open).length})`], ['overdue', `Overdue (${all.filter(flt.overdue).length})`], ['today', `Due today (${all.filter(flt.today).length})`], ['upcoming', 'Upcoming'], ['done', 'Completed']];
  return <Page title="My Tasks" sub="Follow-ups, document chasing and deadlines in one place." action={can('create') && <button className="btn" onClick={() => setEdit('new')}><Icon n="plus" s={16} />New task</button>}>
    <div className="bar"><Tabs tabs={tabs} v={f} on={setF} />{role !== 'employee' && <div style={{ marginLeft: 'auto' }}><Sel v={scope} on={setScope} o={[{ id: 'mine', label: 'My tasks' }, { id: 'all', label: 'Everyone I can see' }]} cls="" /></div>}</div>
    <div className="card tcard">{rows.length ? rows.map(t => <div key={t.id} className={'tk' + (t.done ? ' done' : '')}>
      {can('edit') && <button className={'chk' + (t.done ? ' on' : '')} onClick={() => toggle(t)} aria-label={t.done ? 'Mark as open' : 'Mark as done'}><Icon n="check" s={14} /></button>}
      <div className="body"><div className="t"><b>{t.title}</b></div><div className="sub">{lbl('taskTypes', t.type)} · {uname(t.assigneeId)}{ref(t)}</div></div>
      <Badge tone={t.priority === 'high' ? 'bad' : t.priority === 'medium' ? 'warn' : 'info'}>{t.priority}</Badge>
      <Badge tone={!t.done && t.due < TODAY ? 'bad' : t.due === TODAY ? 'warn' : 'info'}>{fmt(t.due)}</Badge>
      {can('edit') && <button className="ib" onClick={() => setEdit(t)} aria-label="Edit task"><Icon n="edit" s={16} /></button>}</div>) : <Empty title="No tasks here" text="Nothing matches this filter." />}</div>
    {edit && <TaskForm onClose={() => setEdit(null)} preset={edit === 'new' ? undefined : edit} />}
  </Page>;
}
