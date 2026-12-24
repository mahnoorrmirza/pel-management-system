import React, { useState } from 'react';
import { useApp, uid, fmt, toneOf } from '../store';
import { Badge, Col, Empty, Field, Icon, Modal, Page, Search, Sel, Table } from '../ui';
import { TODAY } from '../demo/data';
import type { Enquiry, Student } from '../types';
function EnquiryForm({ init, onClose }: { init?: Enquiry; onClose: () => void }) {
  const { set, me, opts, assignable, can, toast, db, role } = useApp();
  const [e, setE] = useState<Enquiry>(init || { id: '', name: '', phone: '', email: '', source: '', destination: '', level: '', program: '', assigneeId: me.id, createdBy: me.id, status: 'new', followUp: '', notes: '', createdAt: TODAY });
  const [err, setErr] = useState<Record<string, string>>({}); const tasksEnabled = db.perms[role].scopes.tasks !== 'none'; const p = (k: keyof Enquiry) => (v: string) => setE({ ...e, [k]: v });
  const save = () => { const x: Record<string, string> = {}; if (!e.name.trim()) x.name = 'Enter the student’s name.'; if (e.email && !/^\S+@\S+\.\S+$/.test(e.email)) x.email = 'Enter a valid email address.'; if (e.phone && !/^[0-9+\-\s]{7,}$/.test(e.phone)) x.phone = 'Use digits only, at least 7.'; setErr(x); if (Object.keys(x).length) return;
    if (e.id ? !can('edit') : !can('create')) return toast('You do not have permission to save this enquiry.');
    set(d => { let rec: Enquiry; let previousFollowUp = ''; if (e.id) { rec = d.enquiries.find(y => y.id === e.id)!; previousFollowUp = rec.followUp; Object.assign(rec, e); } else { rec = { ...e, id: uid('e') }; d.enquiries.unshift(rec); d.activity.unshift({ id: uid('x'), at: TODAY, by: me.id, kind: 'event', text: `Created enquiry for ${e.name}`, enquiryId: rec.id }); }
      const generated = d.tasks.find(task => !task.done && ((task.generatedFrom?.kind === 'enquiry-follow-up' && task.generatedFrom.id === rec.id) || (!task.generatedFrom && task.link?.kind === 'enquiry' && task.link.id === rec.id && task.type === 'follow-up')));
      if (tasksEnabled && !e.followUp && generated) {
        // Removing the date cancels only the auto-generated pending follow-up.
        d.tasks = d.tasks.filter(task => task.id !== generated.id);
      } else if (tasksEnabled && e.followUp) {
        if (generated) { generated.due = e.followUp; generated.assigneeId = e.assigneeId; generated.title = `Follow up with ${e.name}`; generated.generatedFrom = { kind: 'enquiry-follow-up', id: rec.id }; }
        else if (!e.id || previousFollowUp !== e.followUp) d.tasks.unshift({ id: uid('t'), title: `Follow up with ${e.name}`, desc: '', type: 'follow-up', assigneeId: e.assigneeId, due: e.followUp, priority: 'medium', done: false, link: { kind: 'enquiry', id: rec.id }, createdBy: me.id, generatedFrom: { kind: 'enquiry-follow-up', id: rec.id } });
      }
    });
    toast(e.id ? 'Enquiry updated' : 'Enquiry created'); onClose(); };
  return <Modal title={e.id ? 'Edit enquiry' : 'New enquiry'} wide onClose={onClose} foot={<><button className="btn ghost" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>{e.id ? 'Save changes' : 'Create enquiry'}</button></>}>
    <p className="muted" style={{ marginBottom: 14 }}>Only the name is required. Add the rest when you have it.</p>
    <div className="form"><Field label="Full name" err={err.name}><input className="in" autoFocus value={e.name} onChange={ev => p('name')(ev.target.value)} /></Field><Field label="Contact number" err={err.phone}><input className="in" inputMode="tel" value={e.phone} onChange={ev => p('phone')(ev.target.value)} /></Field>
      <Field label="Email" err={err.email}><input className="in" value={e.email} onChange={ev => p('email')(ev.target.value)} /></Field><Field label="Enquiry source"><Sel v={e.source} on={p('source')} ph="Not sure" o={opts('leadSources', e.source)} /></Field>
      <Field label="Preferred destination"><Sel v={e.destination} on={p('destination')} ph="Undecided" o={opts('countries', e.destination)} /></Field><Field label="Intended study level"><Sel v={e.level} on={p('level')} ph="Undecided" o={opts('studyLevels', e.level)} /></Field>
      <Field label="Preferred program"><Sel v={e.program} on={p('program')} ph="Undecided" o={opts('programs', e.program)} /></Field><Field label="Assigned to"><Sel v={e.assigneeId} disabled={!can('assign')} on={p('assigneeId')} o={assignable().map(u => ({ id: u.id, label: u.name }))} /></Field>
      <Field label="Status"><Sel v={e.status} on={p('status')} o={opts('enquiryStatuses', e.status).filter(o => o.id !== 'converted' || e.status === 'converted')} /></Field><Field label="Next follow-up" help={tasksEnabled ? 'Creates or updates a follow-up task.' : 'Task access is disabled for this role.'}><input type="date" disabled={!tasksEnabled} className="in" value={e.followUp} onChange={ev => p('followUp')(ev.target.value)} /></Field>
      <Field label="Notes" span><textarea className="in" value={e.notes} onChange={ev => p('notes')(ev.target.value)} /></Field></div></Modal>;
}
export function Enquiries() {
  const { db, set, vis, can, lbl, opts, uname, assignable, me, go, toast, role } = useApp();
  const [q, setQ] = useState(''), [st, setSt] = useState(''), [as, setAs] = useState(''); const [edit, setEdit] = useState<Enquiry | 'new' | null>(null);
  const rows = db.enquiries.filter(e => vis('enquiries', e) && (!st || e.status === st) && (!as || e.assigneeId === as) && [e.name, e.phone, e.email, lbl('programs', e.program)].join(' ').toLowerCase().includes(q.toLowerCase()));
  const canConvert = can('create') && can('edit') && db.perms[role].scopes.students !== 'none';
  const convert = (e: Enquiry) => {
    if (!canConvert) return toast('You do not have permission to register students.');
    if (db.enquiries.find(x => x.id === e.id)?.studentId) return toast('Already converted');
    const sid = uid('s');
    const student: Student = { id: sid, name: e.name, phone: e.phone, email: e.email, address: '', dob: '', nationality: '', education: [], countries: e.destination ? [e.destination] : [], level: e.level, program: e.program, intakes: [], docs: [], custom: {}, assigneeId: e.assigneeId, createdBy: me.id, status: 'registered', registeredAt: TODAY, enquiryId: e.id };
    if (!vis('students', student)) return toast('Your current student visibility settings do not allow this assignment. Ask an administrator to adjust the scope or assignment.');
    set(d => { const en = d.enquiries.find(x => x.id === e.id)!; if (en.studentId) return; en.studentId = sid; en.status = 'converted';
      d.students.unshift(student);
      d.activity.unshift({ id: uid('x'), at: TODAY, by: me.id, kind: 'event', text: 'Converted enquiry to student', studentId: sid }); if (e.notes) d.activity.unshift({ id: uid('x'), at: TODAY, by: me.id, kind: 'note', text: `From enquiry: ${e.notes}`, studentId: sid }); });
    toast(`${e.name} is now a student`); go('students', sid);
  };
  const cols: Col<Enquiry>[] = [
    { h: 'Name', s: e => e.name, r: e => <><span className="nm">{e.name}</span><span className="sub">{e.phone || e.email || 'No contact yet'}</span></> },
    { h: 'Interest', s: e => lbl('countries', e.destination), r: e => <>{lbl('countries', e.destination) || '—'}<span className="sub">{lbl('programs', e.program)}</span></> },
    { h: 'Status', s: e => e.status, r: e => e.studentId || !can('edit') ? <Badge tone={toneOf(e.status)}>{lbl('enquiryStatuses', e.status)}</Badge> : <span onClick={ev => ev.stopPropagation()}><Sel v={e.status} on={v => { set(d => { d.enquiries.find(x => x.id === e.id)!.status = v; }); toast('Status updated'); }} o={opts('enquiryStatuses', e.status).filter(o => o.id !== 'converted')} /></span> },
    { h: 'Assigned to', s: e => uname(e.assigneeId), r: e => uname(e.assigneeId) },
    { h: 'Follow-up', s: e => e.followUp || '9', r: e => e.followUp ? <Badge tone={e.followUp < TODAY ? 'bad' : e.followUp === TODAY ? 'warn' : 'info'}>{fmt(e.followUp)}</Badge> : '—' },
    { h: '', r: e => <span onClick={ev => ev.stopPropagation()} style={{ display: 'flex', gap: 6 }}>{e.studentId ? (vis('students', db.students.find(s => s.id === e.studentId)) ? <button className="btn ghost sm" onClick={() => go('students', e.studentId)}>View student</button> : <Badge>Converted</Badge>) : canConvert && e.status !== 'lost' && <button className="btn sm" onClick={() => convert(e)}>Convert to student</button>}</span> },
  ];
  return <Page title="Enquiries" sub="Prospective students, from first contact to registration." action={can('create') && <button className="btn" onClick={() => setEdit('new')}><Icon n="plus" s={16} />New enquiry</button>}>
    <div className="bar"><Search v={q} on={setQ} ph="Search name, phone, email or program" /><Sel v={st} on={setSt} ph="All statuses" o={db.lists.enquiryStatuses} /><Sel v={as} on={setAs} ph="Anyone" o={db.users.filter(u => rows.some(r => r.assigneeId === u.id) || as === u.id).map(u => ({ id: u.id, label: u.name }))} /></div>
    <Table cols={cols} rows={rows} onRow={e => can('edit') && setEdit(e)} empty={<Empty title="No enquiries found" text="Try a different search or filter." action={can('create') && <button className="btn" onClick={() => setEdit('new')}>New enquiry</button>} />} />
    {edit && <EnquiryForm init={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}</Page>;
}
