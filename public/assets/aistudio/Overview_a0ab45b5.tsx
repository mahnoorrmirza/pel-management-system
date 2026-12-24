import React from 'react';
import { useApp, fmt, toneOf } from '../store';
import { Badge, Page, Stat, Empty } from '../ui';
import { TODAY, iso } from '../demo/data';
const COLORS = ['#2A57A3', '#B8923A', '#7C8DA8', '#1B7550', '#9A5B00', '#5B3FA8', '#0B8A8A', '#B3392F'];
export function Overview() {
  const { db, vis, go, lbl, uname, me, role } = useApp();
  const enq = db.enquiries.filter(e => vis('enquiries', e)), stu = db.students.filter(s => vis('students', s)), apps = db.applications.filter(a => vis('applications', a)), tasks = db.tasks.filter(t => vis('tasks', t) && !t.done);
  const open = enq.filter(e => !['converted', 'lost'].includes(e.status));
  const inProg = apps.filter(a => !['enrolled', 'rejected', 'draft'].includes(a.status));
  const due = tasks.filter(t => t.due <= TODAY);
  const soon = apps.filter(a => a.deadline >= TODAY && a.deadline <= iso(30) && ['draft'].includes(a.status)).sort((a, b) => a.deadline.localeCompare(b.deadline)).slice(0, 5);
  const act = db.activity.filter(x => {
    if (x.applicationId) return apps.some(a => a.id === x.applicationId);
    if (x.studentId) return stu.some(s => s.id === x.studentId);
    if (x.enquiryId) return enq.some(e => e.id === x.enquiryId);
    // Unlinked activity has no record-level scope; show it only to an administrator.
    return role === 'admin';
  }).slice(0, 6);
  const by = db.lists.applicationStatuses.map(o => ({ o, n: apps.filter(a => a.status === o.id).length })).filter(x => x.n);
  const sname = (id: string) => db.students.find(s => s.id === id)?.name || '';
  return <Page title={`Good day, ${me.name.split(' ')[0]}`} sub={role === 'admin' ? 'Showing the whole organisation.' : role === 'manager' ? 'Showing your team’s records.' : 'Showing the records assigned to you.'}>
    <div className="grid g4" style={{ marginBottom: 16 }}>
      <Stat n={open.length} l="Open enquiries" onClick={() => go('enquiries')} /><Stat n={stu.filter(s => s.status !== 'completed').length} l="Active students" onClick={() => go('students')} />
      <Stat n={inProg.length} l="Applications in progress" onClick={() => go('applications')} /><Stat n={due.length} l="Tasks due today or overdue" onClick={() => go('tasks')} />
    </div>
    <div className="grid g2" style={{ marginBottom: 16 }}>
      <div className="card"><h2>Application status</h2>{by.length ? <><div className="seg">{by.map((x, i) => <div key={x.o.id} title={x.o.label} style={{ width: `${(x.n / apps.length) * 100}%`, background: COLORS[i % 8] }} />)}</div>
        <div className="leg">{by.map((x, i) => <span key={x.o.id}><i style={{ background: COLORS[i % 8] }} />{x.o.label}: <b>{x.n}</b></span>)}</div></> : <Empty title="No applications yet" />}</div>
      <div className="card"><h2>Draft applications with deadlines soon</h2>{soon.length ? <ul className="list">{soon.map(a => <li key={a.id}><span><b>{sname(a.studentId)}</b><span className="sub">{lbl('universities', a.university)}</span></span><Badge tone="warn">{fmt(a.deadline)}</Badge></li>)}</ul> : <Empty title="Nothing due in 30 days" />}</div>
    </div>
    <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
      <div className="card"><h2>Follow-ups and tasks due</h2>{due.length ? <ul className="list">{due.slice(0, 6).map(t => <li key={t.id}><span><b>{t.title}</b><span className="sub">{uname(t.assigneeId)}</span></span><Badge tone={t.due < TODAY ? 'bad' : 'warn'}>{t.due < TODAY ? 'Overdue' : 'Today'}</Badge></li>)}</ul> : <Empty title="All caught up" text="No tasks due today." />}</div>
      <div className="card"><h2>Recent activity</h2>{act.length ? <ul className="list">{act.map(x => <li key={x.id}><span>{x.text}<span className="sub">{uname(x.by)} · {fmt(x.at)}</span></span></li>)}</ul> : <Empty title="No activity yet" />}</div>
    </div>
  </Page>;
}
