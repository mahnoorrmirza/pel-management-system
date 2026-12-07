export type TaskCategory = string

export type TaskPriority = 'Low' | 'Medium' | 'High' | 'Urgent'

export type TaskStatus = 'Pending' | 'In Progress' | 'Completed' | 'Cancelled'

export type FollowUpInteractionType = 'Call' | 'Message' | 'Meeting' | 'Other'

export type TaskStatusHistoryEntry = {
  id: string
  status: TaskStatus
  changedAt: string
  changedBy: string
  note: string
}

export type TaskRecord = {
  id: string
  title: string
  description: string
  category: TaskCategory
  studentId: string
  leadId: string
  applicationId: string
  assignedEmployee: string
  priority: TaskPriority
  dueAt: string
  status: TaskStatus
  notes: string
  createdAt: string
  updatedAt: string
  statusHistory: TaskStatusHistoryEntry[]
}

export type FollowUpRecord = {
  id: string
  taskId: string
  studentId: string
  leadId: string
  interactionType: FollowUpInteractionType
  employee: string
  occurredAt: string
  notes: string
  nextFollowUpAt: string
  nextFollowUpCompletedAt: string
}

export type TaskStore = {
  tasks: TaskRecord[]
  followUps: FollowUpRecord[]
}

export type TaskFormValues = Omit<
  TaskRecord,
  'id' | 'createdAt' | 'updatedAt' | 'statusHistory'
>

export type FollowUpFormValues = Omit<
  FollowUpRecord,
  'id' | 'occurredAt' | 'nextFollowUpCompletedAt'
>
