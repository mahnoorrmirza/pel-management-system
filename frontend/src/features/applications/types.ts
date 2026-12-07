export type ApplicationStatus = string

export type ApplicationDeadline = {
  id: string
  label: string
  date: string
}

export type ApplicationStatusChange = {
  id: string
  status: ApplicationStatus
  changedAt: string
  changedBy: string
  note: string
}

export type ApplicationUpdate = {
  id: string
  text: string
  createdAt: string
  createdBy: string
}

export type ApplicationRecord = {
  id: string
  studentId: string
  studentName: string
  country: string
  university: string
  program: string
  intake: string
  assignedEmployee: string
  submissionDate: string
  status: ApplicationStatus
  notes: string
  deadlines: ApplicationDeadline[]
  statusHistory: ApplicationStatusChange[]
  updates: ApplicationUpdate[]
  createdAt: string
  updatedAt: string
}

export type ApplicationFormValues = {
  studentId: string
  country: string
  university: string
  program: string
  intake: string
  assignedEmployee: string
  submissionDate: string
  status: ApplicationStatus
  notes: string
  applicationDeadline: string
  documentDeadline: string
  depositDeadline: string
}
