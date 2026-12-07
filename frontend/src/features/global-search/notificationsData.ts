import {
  APPLICATION_STORAGE_KEY,
  isApplicationRecord,
  sampleApplications,
} from '../applications/applicationData'
import {
  DOCUMENT_STORAGE_KEY,
  isDocumentRecord,
  sampleDocuments,
} from '../documents/documentData'
import {
  DEMO_DATA_UPDATED_EVENT,
  formatSystemDateTime,
  getSystemSettings,
  SETTINGS_UPDATED_EVENT,
} from '../settings/systemSettingsData'
import {
  isFollowUpReminder,
  isTaskOverdue,
  isTaskStore,
  isTaskUpcoming,
  sampleTaskStore,
  TASK_STORAGE_KEY,
} from '../tasks/taskData'
import type { FollowUpRecord, TaskRecord } from '../tasks/types'
import { getGlobalRecords } from './globalSearchData'
import type { SearchPage } from './globalSearchData'
import { LEAD_STORAGE_KEY, isLeadRecord, sampleLeads } from '../leads/leadData'
import { isStudentRecord, sampleStudents, STUDENT_STORAGE_KEY } from '../students/studentData'

export const NOTIFICATION_STORAGE_KEY = 'pak-euro-links-notifications-v1'

export type NotificationKind =
  | 'task-assignment'
  | 'task-overdue'
  | 'task-upcoming'
  | 'follow-up'
  | 'lead-assignment'
  | 'student-assignment'
  | 'application-status'
  | 'document-status'

export type AppNotification = {
  id: string
  kind: NotificationKind
  title: string
  description: string
  createdAt: string
  read: boolean
  page: SearchPage
  recordId: string
}

type Snapshot = {
  assignments: Record<string, string>
  statusEventIds: string[]
}

export type NotificationStore = {
  notifications: AppNotification[]
  emittedIds: string[]
  snapshot: Snapshot | null
}

export type NotificationLoad = {
  store: NotificationStore
  error: string | null
}

const notificationKinds: NotificationKind[] = [
  'task-assignment',
  'task-overdue',
  'task-upcoming',
  'follow-up',
  'lead-assignment',
  'student-assignment',
  'application-status',
  'document-status',
]

const notificationPages: SearchPage[] = [
  'Students',
  'Leads & Enquiries',
  'Applications',
  'Tasks & Follow-ups',
  'Employees',
  'Documents',
]

export const emptyNotificationStore: NotificationStore = {
  notifications: [],
  emittedIds: [],
  snapshot: null,
}

function isAppNotification(value: unknown): value is AppNotification {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return (
    typeof item.id === 'string' &&
    notificationKinds.includes(item.kind as NotificationKind) &&
    typeof item.title === 'string' &&
    typeof item.description === 'string' &&
    typeof item.createdAt === 'string' &&
    !Number.isNaN(new Date(item.createdAt).getTime()) &&
    typeof item.read === 'boolean' &&
    notificationPages.includes(item.page as SearchPage) &&
    typeof item.recordId === 'string' &&
    item.recordId.length > 0
  )
}

export function isNotificationStore(value: unknown): value is NotificationStore {
  if (typeof value !== 'object' || value === null) return false
  const store = value as Record<string, unknown>
  const snapshot = store.snapshot
  const isSnapshot =
    typeof snapshot === 'object' &&
    snapshot !== null &&
    typeof (snapshot as Record<string, unknown>).assignments === 'object' &&
    (snapshot as Record<string, unknown>).assignments !== null &&
    !Array.isArray((snapshot as Record<string, unknown>).assignments) &&
    Object.values(
      (snapshot as Record<string, unknown>).assignments as Record<string, unknown>,
    ).every((employee) => typeof employee === 'string') &&
    Array.isArray((snapshot as Record<string, unknown>).statusEventIds) &&
    (
      (snapshot as Record<string, unknown>).statusEventIds as unknown[]
    ).every((id) => typeof id === 'string')
  return (
    Array.isArray(store.notifications) &&
    store.notifications.every(isAppNotification) &&
    Array.isArray(store.emittedIds) &&
    store.emittedIds.every((id) => typeof id === 'string') &&
    (snapshot === null || isSnapshot)
  )
}

function readArray<T>(
  key: string,
  fallback: T[],
  isRecord: (value: unknown) => value is T,
) {
  try {
    const serialized = window.localStorage.getItem(key)
    if (serialized === null) return fallback
    const parsed: unknown = JSON.parse(serialized)
    return Array.isArray(parsed) && parsed.every(isRecord) ? parsed : fallback
  } catch {
    return fallback
  }
}

function getSnapshot(): Snapshot {
  const records = getGlobalRecords()
  const assignments: Record<string, string> = {}
  records.students.forEach((record) => {
    assignments[`student:${record.id}`] = record.assignedEmployee
  })
  records.leads.forEach((record) => {
    assignments[`lead:${record.id}`] = record.assignedEmployee
  })
  records.tasks.forEach((record) => {
    assignments[`task:${record.id}`] = record.assignedEmployee
  })
  const statusEventIds = [
    ...records.applications.flatMap((record) =>
      record.statusHistory.map((entry) => `application:${entry.id}`),
    ),
    ...records.documents.flatMap((record) =>
      record.statusHistory.map((entry) => `document:${entry.id}`),
    ),
  ]
  return { assignments, statusEventIds }
}

function readStore(): NotificationLoad {
  try {
    const serialized = window.localStorage.getItem(NOTIFICATION_STORAGE_KEY)
    if (serialized === null) return { store: emptyNotificationStore, error: null }
    const parsed: unknown = JSON.parse(serialized)
    if (!isNotificationStore(parsed)) {
      return {
        store: emptyNotificationStore,
        error: 'Saved notification data is invalid. New notifications will start in a fresh local store.',
      }
    }
    return { store: parsed, error: null }
  } catch (error) {
    return {
      store: emptyNotificationStore,
      error:
        error instanceof SyntaxError
          ? 'Saved notifications contain invalid JSON. A fresh notification list is shown.'
          : 'Browser storage could not read notifications.',
    }
  }
}

function notification(
  id: string,
  kind: NotificationKind,
  title: string,
  description: string,
  createdAt: string,
  page: SearchPage,
  recordId: string,
): AppNotification {
  return { id, kind, title, description, createdAt, page, recordId, read: false }
}

function currentRecords() {
  const global = getGlobalRecords()
  const applications = readArray(
    APPLICATION_STORAGE_KEY,
    sampleApplications,
    isApplicationRecord,
  )
  const documents = readArray(
    DOCUMENT_STORAGE_KEY,
    sampleDocuments,
    isDocumentRecord,
  )
  const students = readArray(STUDENT_STORAGE_KEY, sampleStudents, isStudentRecord)
  const leads = readArray(LEAD_STORAGE_KEY, sampleLeads, isLeadRecord)
  let tasks = sampleTaskStore
  try {
    const serialized = window.localStorage.getItem(TASK_STORAGE_KEY)
    if (serialized !== null) {
      const parsed: unknown = JSON.parse(serialized)
      if (isTaskStore(parsed)) tasks = parsed
    }
  } catch {
    tasks = sampleTaskStore
  }
  return { ...global, applications, documents, students, leads, tasks }
}

export function refreshNotifications(): NotificationLoad {
  const loaded = readStore()
  const store = loaded.store
  const records = currentRecords()
  const snapshot = getSnapshot()
  const settings = getSystemSettings()
  const preferences = settings.preferences.notifications
  const pending: AppNotification[] = []
  const emitted = new Set(store.emittedIds)
  const firstRefresh = store.snapshot === null

  const emit = (item: AppNotification, enabled = true) => {
    if (!enabled || emitted.has(item.id)) return
    emitted.add(item.id)
    pending.push(item)
  }

  if (!firstRefresh) {
    const previousAssignments = store.snapshot?.assignments ?? {}
    for (const [key, employee] of Object.entries(snapshot.assignments)) {
      if (previousAssignments[key] === employee) continue
      const [type, ...idParts] = key.split(':')
      const recordId = idParts.join(':')
      if (type === 'student') {
        const student = records.students.find((record) => record.id === recordId)
        if (student) {
          emit(
            notification(
              `student-assignment:${recordId}:${employee}`,
              'student-assignment',
              'Student assigned',
              `${student.fullName} was assigned to ${employee}.`,
              new Date().toISOString(),
              'Students',
              recordId,
            ),
            preferences.newStudentAssignments,
          )
        }
      } else if (type === 'lead') {
        const lead = records.leads.find((record) => record.id === recordId)
        if (lead) {
          emit(
            notification(
              `lead-assignment:${recordId}:${employee}`,
              'lead-assignment',
              'Lead assigned',
              `${lead.fullName} was assigned to ${employee}.`,
              new Date().toISOString(),
              'Leads & Enquiries',
              recordId,
            ),
            preferences.newLeadAssignments,
          )
        }
      } else if (type === 'task') {
        const task = records.tasks.tasks.find((record) => record.id === recordId)
        if (task) {
          emit(
            notification(
              `task-assignment:${recordId}:${employee}`,
              'task-assignment',
              'Task assigned',
              `${task.title} is assigned to ${employee}.`,
              new Date().toISOString(),
              'Tasks & Follow-ups',
              recordId,
            ),
          )
        }
      }
    }

    const previousStatusIds = new Set(store.snapshot?.statusEventIds ?? [])
    for (const application of records.applications) {
      for (const event of application.statusHistory) {
        const id = `application:${event.id}`
        if (previousStatusIds.has(id)) continue
        emit(
          notification(
            `application-status:${event.id}`,
            'application-status',
            'Application status updated',
            `${application.studentName} · ${application.university}: ${event.status}.`,
            event.changedAt,
            'Applications',
            application.id,
          ),
          preferences.applicationStatusUpdates,
        )
      }
    }
    for (const document of records.documents) {
      for (const event of document.statusHistory) {
        const id = `document:${event.id}`
        if (previousStatusIds.has(id)) continue
        emit(
          notification(
            `document-status:${event.id}`,
            'document-status',
            'Document status updated',
            `${document.studentName} · ${document.category}: ${event.status}.`,
            event.changedAt,
            'Documents',
            document.id,
          ),
          preferences.documentStatusUpdates,
        )
      }
    }
  } else {
    const profileName = settings.preferences.profileName
    records.tasks.tasks.forEach((task: TaskRecord) => {
      if (task.assignedEmployee === profileName) {
        emit(
          notification(
            `task-assignment:${task.id}:${task.assignedEmployee}`,
            'task-assignment',
            'Task assigned',
            `${task.title} is assigned to you.`,
            task.createdAt,
            'Tasks & Follow-ups',
            task.id,
          ),
        )
      }
    })
  }

  const now = new Date()
  records.tasks.tasks.forEach((task: TaskRecord) => {
    if (isTaskOverdue(task, now)) {
      emit(
        notification(
          `task-overdue:${task.id}:${task.dueAt}`,
          'task-overdue',
          'Overdue task',
          `${task.title} was due ${formatSystemDateTime(task.dueAt)}.`,
          new Date(task.dueAt).toISOString(),
          'Tasks & Follow-ups',
          task.id,
        ),
        preferences.overdueTasks,
      )
    } else if (isTaskUpcoming(task, now)) {
      emit(
        notification(
          `task-upcoming:${task.id}:${task.dueAt}`,
          'task-upcoming',
          'Upcoming task',
          `${task.title} is due ${formatSystemDateTime(task.dueAt)}.`,
          new Date(task.dueAt).toISOString(),
          'Tasks & Follow-ups',
          task.id,
        ),
        preferences.upcomingFollowUps,
      )
    }
  })

  records.tasks.followUps.forEach((followUp: FollowUpRecord) => {
    if (!isFollowUpReminder(followUp, now)) return
    const due = new Date(followUp.nextFollowUpAt)
    const overdue = due.getTime() < now.getTime()
    emit(
      notification(
        `follow-up:${followUp.id}:${followUp.nextFollowUpAt}`,
        'follow-up',
        overdue ? 'Overdue follow-up' : 'Upcoming follow-up',
        `${followUp.interactionType} follow-up scheduled for ${formatSystemDateTime(followUp.nextFollowUpAt)}.`,
        followUp.nextFollowUpAt,
        followUp.studentId ? 'Students' : 'Leads & Enquiries',
        followUp.studentId || followUp.leadId,
      ),
      overdue ? preferences.overdueTasks : preferences.upcomingFollowUps,
    )
  })

  const refreshedExisting = store.notifications.map((item) => {
    if (item.kind !== 'follow-up') return item
    const followUp = records.tasks.followUps.find(
      (record) =>
        `follow-up:${record.id}:${record.nextFollowUpAt}` === item.id,
    )
    if (!followUp || !followUp.nextFollowUpAt) return item
    const overdue = new Date(followUp.nextFollowUpAt).getTime() < now.getTime()
    return {
      ...item,
      title: overdue ? 'Overdue follow-up' : 'Upcoming follow-up',
      description: `${followUp.interactionType} follow-up scheduled for ${formatSystemDateTime(followUp.nextFollowUpAt)}.`,
    }
  })
  const existingChanged =
    JSON.stringify(refreshedExisting) !== JSON.stringify(store.notifications)
  const notifications = [...pending, ...refreshedExisting]
    .sort((first, second) =>
      second.createdAt.localeCompare(first.createdAt),
    )
    .slice(0, 200)
  const nextStore: NotificationStore = {
    notifications,
    emittedIds: [...emitted].slice(-5000),
    snapshot,
  }

  const snapshotChanged =
    JSON.stringify(store.snapshot) !== JSON.stringify(snapshot)
  if (
    !firstRefresh &&
    pending.length === 0 &&
    !snapshotChanged &&
    !existingChanged
  ) {
    return loaded
  }

  try {
    window.localStorage.setItem(NOTIFICATION_STORAGE_KEY, JSON.stringify(nextStore))
    return { store: nextStore, error: loaded.error }
  } catch (error) {
    return {
      store: nextStore,
      error:
        error instanceof Error
          ? `Notifications are shown for this session but could not be saved: ${error.message}`
          : 'Notifications could not be saved to browser storage.',
    }
  }
}

export function saveNotifications(notifications: AppNotification[]) {
  const current = readStore().store
  const next = { ...current, notifications }
  window.localStorage.setItem(NOTIFICATION_STORAGE_KEY, JSON.stringify(next))
  return next
}

export function notificationDataEvents() {
  return [DEMO_DATA_UPDATED_EVENT, SETTINGS_UPDATED_EVENT, 'storage'] as const
}
