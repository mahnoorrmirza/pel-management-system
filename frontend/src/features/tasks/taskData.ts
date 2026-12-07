import { employees } from '../students/studentData'
import {
  DEFAULT_SYSTEM_SETTINGS,
  formatSystemDateTime,
  getSystemSettings,
} from '../settings/systemSettingsData'
import type {
  FollowUpInteractionType,
  FollowUpRecord,
  TaskCategory,
  TaskPriority,
  TaskRecord,
  TaskStatus,
  TaskStore,
} from './types'

export const TASK_STORAGE_KEY = 'pak-euro-links-demo-tasks-v1'

export const taskCategories: TaskCategory[] =
  DEFAULT_SYSTEM_SETTINGS.configuration.taskCategories

export function getTaskCategories() {
  return getSystemSettings().configuration.taskCategories
}

export const taskPriorities: TaskPriority[] = ['Low', 'Medium', 'High', 'Urgent']

export const taskStatuses: TaskStatus[] = [
  'Pending',
  'In Progress',
  'Completed',
  'Cancelled',
]

export const followUpInteractionTypes: FollowUpInteractionType[] = [
  'Call',
  'Message',
  'Meeting',
  'Other',
]

export const taskEmployees = employees
export const currentDemoEmployee = 'Amina Rahman'

function sampleTask(
  sequence: string,
  title: string,
  category: TaskCategory,
  description: string,
  studentId: string,
  leadId: string,
  applicationId: string,
  assignedEmployee: string,
  priority: TaskPriority,
  dueAt: string,
  status: TaskStatus,
  notes: string,
): TaskRecord {
  const id = `PEL-TASK-2026-${sequence}`
  return {
    id,
    title,
    category,
    description,
    studentId,
    leadId,
    applicationId,
    assignedEmployee,
    priority,
    dueAt,
    status,
    notes,
    createdAt: '2026-11-15T09:00:00',
    updatedAt: '2026-11-17T15:00:00',
    statusHistory: [
      {
        id: `${id}-status-1`,
        status,
        changedAt: '2026-11-15T09:00:00',
        changedBy: assignedEmployee,
        note: `Task created with status ${status}.`,
      },
    ],
  }
}

export const sampleTasks: TaskRecord[] = [
  sampleTask(
    '0001',
    'Confirm updated course shortlist',
    'Student Follow-up',
    'Call the student to review the revised shortlist and preferred intake.',
    'PEL-2026-0001',
    '',
    '',
    currentDemoEmployee,
    'Urgent',
    '2026-11-18T17:00',
    'Pending',
    'Use the shortlist discussed with the admissions adviser.',
  ),
  sampleTask(
    '0002',
    'Call lead about analytics programs',
    'Lead Follow-up',
    'Follow up on the program shortlist and answer the lead’s entry requirement questions.',
    '',
    'PEL-L-2026-0001',
    '',
    'Sara Ahmed',
    'High',
    '2026-11-17T10:00',
    'Pending',
    'The lead requested a shortlist for September 2027.',
  ),
  sampleTask(
    '0003',
    'Collect final academic transcript',
    'Document Collection',
    'Ask the student for the final transcript needed for the university application.',
    'PEL-2026-0002',
    '',
    'PEL-APP-2026-0002',
    'Usman Raza',
    'High',
    '2026-11-20T13:30',
    'In Progress',
    'Confirm whether a certified translation is also required.',
  ),
  sampleTask(
    '0004',
    'Review research proposal draft',
    'University Application',
    'Review the draft proposal before the student contacts the prospective supervisor.',
    'PEL-2026-0003',
    '',
    'PEL-APP-2026-0003',
    'Mariam Khalid',
    'Medium',
    '2026-11-16T15:00',
    'Completed',
    'The revised draft was shared with the student.',
  ),
  sampleTask(
    '0005',
    'Prepare weekly case review',
    'Internal Office Task',
    'Prepare the agenda for the weekly student case review meeting.',
    '',
    '',
    '',
    currentDemoEmployee,
    'Low',
    '2026-11-22T11:00',
    'Pending',
    '',
  ),
  sampleTask(
    '0006',
    'Confirm consultation attendance',
    'Meeting',
    'Confirm the scheduled consultation and share the meeting details.',
    '',
    'PEL-L-2026-0003',
    '',
    'Mariam Khalid',
    'Medium',
    '2026-11-19T09:00',
    'Pending',
    'Consultation is planned for this week.',
  ),
]

export const sampleFollowUps: FollowUpRecord[] = [
  {
    id: 'PEL-FU-2026-0001',
    taskId: 'PEL-TASK-2026-0001',
    studentId: 'PEL-2026-0001',
    leadId: '',
    interactionType: 'Call',
    employee: currentDemoEmployee,
    occurredAt: '2026-11-17T15:30:00',
    notes: 'Discussed the revised university shortlist.',
    nextFollowUpAt: '2026-11-18T16:00',
    nextFollowUpCompletedAt: '',
  },
  {
    id: 'PEL-FU-2026-0002',
    taskId: 'PEL-TASK-2026-0002',
    studentId: '',
    leadId: 'PEL-L-2026-0001',
    interactionType: 'Message',
    employee: 'Sara Ahmed',
    occurredAt: '2026-11-16T11:20:00',
    notes: 'Sent an initial program shortlist and asked about preferred cities.',
    nextFollowUpAt: '2026-11-17T10:00',
    nextFollowUpCompletedAt: '',
  },
  {
    id: 'PEL-FU-2026-0003',
    taskId: 'PEL-TASK-2026-0003',
    studentId: 'PEL-2026-0002',
    leadId: '',
    interactionType: 'Meeting',
    employee: 'Usman Raza',
    occurredAt: '2026-11-17T12:15:00',
    notes: 'Reviewed the outstanding application documents.',
    nextFollowUpAt: '2026-11-19T12:00',
    nextFollowUpCompletedAt: '',
  },
  {
    id: 'PEL-FU-2026-0004',
    taskId: '',
    studentId: '',
    leadId: 'PEL-L-2026-0003',
    interactionType: 'Call',
    employee: 'Mariam Khalid',
    occurredAt: '2026-11-17T14:00:00',
    notes: 'Confirmed the lead’s availability for a consultation.',
    nextFollowUpAt: '2026-11-18T18:00',
    nextFollowUpCompletedAt: '',
  },
]

export const sampleTaskStore: TaskStore = {
  tasks: sampleTasks,
  followUps: sampleFollowUps,
}

export function isTaskCategory(value: unknown): value is TaskCategory {
  return (
    typeof value === 'string' &&
    getSystemSettings().configuration.taskCategories.includes(value)
  )
}

export function isTaskPriority(value: unknown): value is TaskPriority {
  return typeof value === 'string' && taskPriorities.some((priority) => priority === value)
}

export function isTaskStatus(value: unknown): value is TaskStatus {
  return typeof value === 'string' && taskStatuses.some((status) => status === value)
}

export function isInteractionType(value: unknown): value is FollowUpInteractionType {
  return (
    typeof value === 'string' &&
    followUpInteractionTypes.some((type) => type === value)
  )
}

export function isTaskRecord(value: unknown): value is TaskRecord {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>

  return (
    [
      'id',
      'title',
      'description',
      'studentId',
      'leadId',
      'applicationId',
      'assignedEmployee',
      'dueAt',
      'notes',
      'createdAt',
      'updatedAt',
    ].every((field) => typeof record[field] === 'string') &&
    isTaskCategory(record.category) &&
    isTaskPriority(record.priority) &&
    isTaskStatus(record.status) &&
    Array.isArray(record.statusHistory) &&
    record.statusHistory.every(
      (entry: unknown) =>
        typeof entry === 'object' &&
        entry !== null &&
        typeof (entry as Record<string, unknown>).id === 'string' &&
        isTaskStatus((entry as Record<string, unknown>).status) &&
        typeof (entry as Record<string, unknown>).changedAt === 'string' &&
        typeof (entry as Record<string, unknown>).changedBy === 'string' &&
        typeof (entry as Record<string, unknown>).note === 'string',
    )
  )
}

export function isFollowUpRecord(value: unknown): value is FollowUpRecord {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>

  return (
    [
      'id',
      'taskId',
      'studentId',
      'leadId',
      'employee',
      'occurredAt',
      'notes',
      'nextFollowUpAt',
      'nextFollowUpCompletedAt',
    ].every((field) => typeof record[field] === 'string') &&
    isInteractionType(record.interactionType)
  )
}

export function isTaskStore(value: unknown): value is TaskStore {
  if (typeof value !== 'object' || value === null) return false
  const store = value as Record<string, unknown>
  return (
    Array.isArray(store.tasks) &&
    store.tasks.every(isTaskRecord) &&
    Array.isArray(store.followUps) &&
    store.followUps.every(isFollowUpRecord)
  )
}

export function createTaskId(tasks: TaskRecord[], year = new Date().getFullYear()) {
  const prefix = `PEL-TASK-${year}-`
  const highest = tasks.reduce((sequence, task) => {
    if (!task.id.startsWith(prefix)) return sequence
    const current = Number(task.id.slice(prefix.length))
    return Number.isInteger(current) ? Math.max(sequence, current) : sequence
  }, 0)
  return `${prefix}${String(highest + 1).padStart(4, '0')}`
}

export function createFollowUpId(
  followUps: FollowUpRecord[],
  year = new Date().getFullYear(),
) {
  const prefix = `PEL-FU-${year}-`
  const highest = followUps.reduce((sequence, followUp) => {
    if (!followUp.id.startsWith(prefix)) return sequence
    const current = Number(followUp.id.slice(prefix.length))
    return Number.isInteger(current) ? Math.max(sequence, current) : sequence
  }, 0)
  return `${prefix}${String(highest + 1).padStart(4, '0')}`
}

export function getLocalDateTime(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

export function getTaskDateTime(value: string) {
  return value ? formatSystemDateTime(value) : '—'
}

export function isTaskOverdue(task: TaskRecord, now = new Date()) {
  const due = new Date(task.dueAt)
  return (
    task.dueAt !== '' &&
    !Number.isNaN(due.getTime()) &&
    due.getTime() < now.getTime() &&
    task.status !== 'Completed' &&
    task.status !== 'Cancelled'
  )
}

export function isTaskUpcoming(task: TaskRecord, now = new Date()) {
  const due = new Date(task.dueAt)
  const nextWeek = now.getTime() + 7 * 24 * 60 * 60 * 1000
  return (
    task.dueAt !== '' &&
    !Number.isNaN(due.getTime()) &&
    due.getTime() >= now.getTime() &&
    due.getTime() <= nextWeek &&
    task.status !== 'Completed' &&
    task.status !== 'Cancelled'
  )
}

export function isFollowUpReminder(followUp: FollowUpRecord, now = new Date()) {
  if (!followUp.nextFollowUpAt || followUp.nextFollowUpCompletedAt) return false
  const due = new Date(followUp.nextFollowUpAt)
  return (
    !Number.isNaN(due.getTime()) &&
    due.getTime() <= now.getTime() + 7 * 24 * 60 * 60 * 1000
  )
}

export function getTaskReminderCount(store: TaskStore, now = new Date()) {
  const taskReminders = store.tasks.filter(
    (task) => isTaskOverdue(task, now) || isTaskUpcoming(task, now),
  ).length
  const followUpReminders = store.followUps.filter((followUp) =>
    isFollowUpReminder(followUp, now),
  ).length
  return taskReminders + followUpReminders
}

export function getInitialTaskReminderCount() {
  try {
    const stored = window.localStorage.getItem(TASK_STORAGE_KEY)
    if (stored === null) return getTaskReminderCount(sampleTaskStore)
    const parsed: unknown = JSON.parse(stored)
    return getTaskReminderCount(isTaskStore(parsed) ? parsed : sampleTaskStore)
  } catch {
    return getTaskReminderCount(sampleTaskStore)
  }
}

