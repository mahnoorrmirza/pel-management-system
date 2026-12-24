import React, { useState } from 'react';
import { useApp, uid, fmt, toneOf, VISA } from '../store';
import { Badge, Col, Empty, Field, Icon, Modal, Page, Search, Sel, Table } from '../ui';
import type { Application } from '../types';
export function AppForm({ init, studentId, onClose }: { init?: Application; studentId?: string; onClose: () => void }) {
  const { db, set, me, vis, opts, lbl, toast, can } = useApp();
  const [a, setA] = useState<Application>(init || { id: '', studentId: studentId || '', country: '', university: '', program: '', intake: '', deadline: '', submitted: '', status: 'draft', offer: '', visa: 'not-started', notes: '', createdBy: me.id });
  const [err, setErr] = useState<Record<string, string>>({}); const p = (k: keyof Application) => (v: string) => setA({ ...a, [k]: v, ...(k === 'country' ? { university: '' } : {}) });
  const unis = opts('universities', a.university).filter(u => !a.country || u.parent === a.country || u.id === a.university);
  const save = () => { const x: Record<string, string> = {}; if (!a.studentId) x.studentId = 'Choose a student.'; if (!a.country) x.country = 'Choose a country.'; if (!a.university) x.university = 'Choose a university.'; const selectedUniversity = db.lists.universities.find(u => u.id === a.university); if (selectedUniversity && selectedUniversity.parent !== a.country) x.university = 'Choose a university registered under the selected country.'; if (a.id ? !can('edit') : !can('create')) x.permission = 'You do not have permission to save this application.'; setErr(x); if (Object.keys(x).length) return;
    set(d => { if (a.id) { const o = d.applications.find(y => y.id === a.id)!; if (o.status !== a.status) d.activity.unshift({ id: uid('x'), at: new Date().toISOString().slice(0, 10), by: me.id, kind: 'event', studentId: a.studentId, applicationId: a.id, text: `Application to ${lbl('universities', a.university)} moved to ${lbl('applicationStatuses', a.status)}` }); Object.assign(o, a); }
      else { const id = uid('a'); d.applications.unshift({ ...a, id }); d.activity.unshift({ id: uid('x'), at: new Date().toISOString().slice(0, 10), by: me.id, kind: 'event', studentId: a.studentId, applicationId: id, text: `Added application to ${lbl('universities', a.university)}` }); } });
    toast(a.id ? 'Application updated' : 'Application added'); onClose(); };
  return <Modal title={a.id ? 'Edit application' : 'Add application'} wide onClose={onClose} foot={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>{a.id ? 'Save changes' : 'Add application'}</button></>}>
    <div className="form"><Field label="Student" err={err.studentId} span><Sel v={a.studentId} disabled={!!a.id && !can('assign')} on={p('studentId')} ph="Choose a student…" o={db.students.filter(s => vis('students', s) || s.id === a.studentId).map(s => ({ id: s.id, label: s.name }))} /></Field>
      <Field label="Country" err={err.country}><Sel v={a.country} on={p('country')} ph="Choose…" o={opts('countries', a.country)} /></Field><Field label="University" err={err.university}><Sel v={a.university} on={p('university')} ph="Choose…" o={unis} /></Field>
      <Field label="Program"><Sel v={a.program} on={p('program')} ph="Choose…" o={opts('programs', a.program)} /></Field><Field label="Intake"><Sel v={a.intake} on={p('intake')} ph="Choose…" o={opts('intakes', a.intake)} /></Field>
      <Field label="Application deadline"><input type="date" className="in" value={a.deadline} onChange={e => p('deadline')(e.target.value)} /></Field><Field label="Submission date"><input type="date" className="in" value={a.submitted} onChange={e => p('submitted')(e.target.value)} /></Field>
      <Field label="Status"><Sel v={a.status} on={p('status')} o={opts('applicationStatuses', a.status)} /></Field><Field label="Visa progress"><Sel v={a.visa} on={p('visa')} o={VISA} /></Field>
      <Field label="Admission offer details" span><textarea className="in" value={a.offer} onChange={e => p('offer')(e.target.value)} placeholder="Conditions, scholarship, deposit…" /></Field>
      <Field label="Notes" span><textarea className="in" value={a.notes} onChange={e => p('notes')(e.target.value)} /></Field></div>{err.permission && <em className="err">{err.permission}</em>}</Modal>;
}
export function Applications() {
  const { db, set, vis, can, lbl, opts, go, toast, me } = useApp();
  const [q, setQ] = useState(''), [st, setSt] = useState(''), [co, setCo] = useState(''); const [edit, setEdit] = useState<Application | 'new' | null>(null);
  const sn = (id: string) => db.students.find(s => s.id === id)?.name || '';
  const rows = db.applications.filter(a => vis('applications', a) && (!st || a.status === st) && (!co || a.country === co) && [sn(a.studentId), lbl('universities', a.university), lbl('programs', a.program)].join(' ').toLowerCase().includes(q.toLowerCase()));
  const setStatus = (a: Application, v: string) => { set(d => { d.applications.find(x => x.id === a.id)!.status = v; d.activity.unshift({ id: uid('x'), at: new Date().toISOString().slice(0, 10), by: me.id, kind: 'event', studentId: a.studentId, applicationId: a.id, text: `Application to ${lbl('universities', a.university)} moved to ${lbl('applicationStatuses', v)}` }); }); toast('Status updated'); };
  const cols: Col<Application>[] = [
    { h: 'Student', s: a => sn(a.studentId), r: a => <a href="#" className="nm" onClick={e => { e.preventDefault(); e.stopPropagation(); go('students', a.studentId); }}>{sn(a.studentId)}</a> },
    { h: 'University', s: a => lbl('universities', a.university), r: a => <>{lbl('universities', a.university)}<span className="sub">{lbl('countries', a.country)} · {lbl('programs', a.program)}</span></> },
    { h: 'Intake', s: a => a.intake, r: a => lbl('intakes', a.intake) || '—' }, { h: 'Deadline', s: a => a.deadline || '9', r: a => fmt(a.deadline) },
    { h: 'Status', s: a => a.status, r: a => can('edit') ? <span onClick={e => e.stopPropagation()}><Sel v={a.status} on={v => setStatus(a, v)} o={opts('applicationStatuses', a.status)} /></span> : <Badge tone={toneOf(a.status)}>{lbl('applicationStatuses', a.status)}</Badge> },
    { h: 'Visa', r: a => <Badge tone={toneOf(a.visa)}>{VISA.find(v => v.id === a.visa)?.label}</Badge> }];
  return <Page title="Applications" sub="Every university application, linked to its student." action={can('create') && <button className="btn" onClick={() => setEdit('new')}><Icon n="plus" s={16} />Add application</button>}>
    <div className="bar"><Search v={q} on={setQ} ph="Search student, university or program" /><Sel v={st} on={setSt} ph="All statuses" o={db.lists.applicationStatuses} /><Sel v={co} on={setCo} ph="All countries" o={db.lists.countries} /></div>
    <Table cols={cols} rows={rows} onRow={a => can('edit') && setEdit(a)} empty={<Empty title="No applications found" text="Add an application from here or from a student profile." />} />
    {edit && <AppForm init={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}</Page>;
}
