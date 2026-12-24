import { createContext, useContext } from 'react';
import type { DB, ListKey, Module, Option, Role, Scope, User } from './types';
export interface AppCtx {
  db: DB; set: (f: (d: DB) => void) => void; me: User; role: Role;
  can: (a: keyof DB['perms']['admin']['actions']) => boolean;
  vis: (m: Module, rec: any) => boolean;
  lbl: (k: ListKey, id: string) => string; opts: (k: ListKey, current?: string | string[]) => Option[];
  assignable: () => User[]; uname: (id: string) => string;
  toast: (m: string) => void; go: (page: string, studentId?: string) => void; sel: string | null; setSel: (id: string | null) => void;
}
export const Ctx = createContext<AppCtx>(null as any);
export const useApp = () => useContext(Ctx);
let n = 100;
export const uid = (p: string) => p + (++n) + Math.random().toString(36).slice(2, 5);
export const managedUserIds = (db: DB, managerId: string): Set<string> => {
  // Resolve the reporting tree, not the office/team label. This prevents a manager
  // from seeing another manager's employees simply because they share a location.
  const ids = new Set<string>([managerId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const u of db.users) {
      if (u.managerId && ids.has(u.managerId) && !ids.has(u.id)) {
        ids.add(u.id);
        changed = true;
      }
    }
  }
  return ids;
};
export const inScope = (db: DB, me: User, scope: Scope, assigneeId: string, createdBy: string) => {
  if (scope === 'all') return true;
  if (scope === 'team') {
    const managed = managedUserIds(db, me.id);
    return managed.has(assigneeId || createdBy);
  }
  if (scope === 'assigned') return assigneeId === me.id;
  if (scope === 'created') return createdBy === me.id;
  return false;
};
export const fmt = (d: string) => d ? new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
export const VISA = [{ id: 'not-started', label: 'Not started' }, { id: 'docs-ready', label: 'Documents ready' }, { id: 'booked', label: 'Appointment booked' }, { id: 'submitted', label: 'Submitted' }, { id: 'approved', label: 'Approved' }, { id: 'refused', label: 'Refused' }];
export const toneOf = (id: string) => (['converted', 'offer-accepted', 'enrolled', 'active', 'completed', 'approved', 'offer-received'].includes(id) ? 'ok' : ['lost', 'rejected', 'refused', 'on-hold'].includes(id) ? 'bad' : ['new', 'draft', 'registered', 'not-started'].includes(id) ? 'info' : ['documents-pending', 'contacted', 'under-review', 'visa-stage', 'booked'].includes(id) ? 'warn' : 'gold');
const U: Record<ListKey, (d: DB) => string[]> = {
  countries: d => [...d.enquiries.map(e => e.destination), ...d.students.flatMap(s => s.countries), ...d.applications.map(a => a.country), ...d.lists.universities.map(u => u.parent || '')],
  universities: d => d.applications.map(a => a.university), programs: d => [...d.enquiries.map(e => e.program), ...d.students.map(s => s.program), ...d.applications.map(a => a.program)],
  studyLevels: d => [...d.enquiries.map(e => e.level), ...d.students.map(s => s.level)], leadSources: d => d.enquiries.map(e => e.source),
  enquiryStatuses: d => d.enquiries.map(e => e.status), studentStatuses: d => d.students.map(s => s.status), applicationStatuses: d => d.applications.map(a => a.status),
  intakes: d => [...d.students.flatMap(s => s.intakes), ...d.applications.map(a => a.intake)], docCategories: d => d.students.flatMap(s => s.docs.map(x => x.category)), taskTypes: d => d.tasks.map(t => t.type),
};
export const usage = (d: DB, k: ListKey, id: string) => U[k](d).filter(x => x === id).length;
