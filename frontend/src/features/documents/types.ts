export type DocumentCategory = string

export type DocumentStatus =
  | 'Pending'
  | 'Uploaded'
  | 'Under Review'
  | 'Approved'
  | 'Rejected'
  | 'Expired'

export type DocumentStatusHistoryEntry = {
  id: string
  status: DocumentStatus
  changedAt: string
  changedBy: string
  note: string
}

export type DocumentReviewNote = {
  id: string
  note: string
  createdAt: string
  createdBy: string
}

export type StudentDocument = {
  id: string
  fileName: string
  fileType: string
  fileSizeBytes: number
  fileDataUrl: string | null
  category: DocumentCategory
  studentId: string
  studentName: string
  applicationId: string
  uploadedAt: string
  uploadedBy: string
  status: DocumentStatus
  description: string
  statusHistory: DocumentStatusHistoryEntry[]
  reviewNotes: DocumentReviewNote[]
}

export type DocumentFormValues = {
  studentId: string
  category: DocumentCategory
  applicationId: string
  uploadedBy: string
  description: string
  fileName: string
  fileType: string
  fileSizeBytes: number
  fileDataUrl: string
}
