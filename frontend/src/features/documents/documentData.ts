import { sampleStudents } from '../students/studentData'
import {
  DEFAULT_SYSTEM_SETTINGS,
  formatSystemDate,
  getSystemSettings,
} from '../settings/systemSettingsData'
import type { Student } from '../students/types'
import type {
  DocumentCategory,
  DocumentStatus,
  StudentDocument,
} from './types'

export const DOCUMENT_STORAGE_KEY = 'pak-euro-links-demo-documents-v1'

export const documentCategories: DocumentCategory[] =
  DEFAULT_SYSTEM_SETTINGS.configuration.documentCategories

export function getDocumentCategories() {
  return getSystemSettings().configuration.documentCategories
}

export const documentStatuses: DocumentStatus[] = [
  'Pending',
  'Uploaded',
  'Under Review',
  'Approved',
  'Rejected',
  'Expired',
]

export const documentUploaders = [
  'Amina Rahman',
  'Sara Ahmed',
  'Usman Raza',
  'Mariam Khalid',
  'Fatima Noor',
]

export const MAX_DOCUMENT_SIZE_BYTES = 1024 * 1024

const allowedMimeTypes: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
}

const student = (id: string) => {
  const record = sampleStudents.find((item) => item.id === id)
  if (!record) throw new Error(`Missing sample student ${id}.`)
  return record
}

function sampleDocument(
  id: string,
  studentId: string,
  applicationId: string,
  category: DocumentCategory,
  fileName: string,
  status: DocumentStatus,
  uploadedAt: string,
  uploadedBy: string,
  description: string,
  reviewNote?: string,
): StudentDocument {
  const owner = student(studentId)
  const initialHistory: StudentDocument['statusHistory'] = [
    {
      id: `${id}-status-1`,
      status,
      changedAt: `${uploadedAt}T10:00:00`,
      changedBy: uploadedBy,
      note: `Demo document record created with status ${status}.`,
    },
  ]

  const reviewNotes: StudentDocument['reviewNotes'] = reviewNote
    ? [
        {
          id: `${id}-review-1`,
          note: reviewNote,
          createdAt: `${uploadedAt}T12:15:00`,
          createdBy: 'Amina Rahman',
        },
      ]
    : []

  return {
    id,
    fileName,
    fileType: fileName.toLowerCase().endsWith('.pdf')
      ? 'application/pdf'
      : fileName.toLowerCase().endsWith('.png')
        ? 'image/png'
        : 'image/jpeg',
    fileSizeBytes: 0,
    fileDataUrl: null,
    category,
    studentId: owner.id,
    studentName: owner.fullName,
    applicationId,
    uploadedAt,
    uploadedBy,
    status,
    description,
    statusHistory: initialHistory,
    reviewNotes,
  }
}

export const sampleDocuments: StudentDocument[] = [
  sampleDocument(
    'PEL-DOC-2026-0001',
    'PEL-2026-0001',
    'PEL-APP-2026-0001',
    'Passport',
    'Ayesha_Khan_passport_demo.pdf',
    'Approved',
    '2026-11-12',
    'Sara Ahmed',
    'Fictional passport record for interface demonstration.',
  ),
  sampleDocument(
    'PEL-DOC-2026-0002',
    'PEL-2026-0001',
    'PEL-APP-2026-0001',
    'Bachelor’s Degree',
    'Ayesha_Khan_degree_demo.pdf',
    'Uploaded',
    '2026-11-13',
    'Amina Rahman',
    'Fictional degree document record.',
  ),
  sampleDocument(
    'PEL-DOC-2026-0003',
    'PEL-2026-0001',
    'PEL-APP-2026-0001',
    'Transcript',
    'Ayesha_Khan_transcript_demo.pdf',
    'Under Review',
    '2026-11-14',
    'Sara Ahmed',
    'Fictional transcript document record.',
    'Check that the final semester grades are legible.',
  ),
  sampleDocument(
    'PEL-DOC-2026-0004',
    'PEL-2026-0001',
    'PEL-APP-2026-0001',
    'English Language Certificate (IELTS/PTE/TOEFL)',
    'Ayesha_Khan_english_certificate_demo.pdf',
    'Pending',
    '2026-11-15',
    'Amina Rahman',
    'Awaiting the student’s test certificate.',
  ),
  sampleDocument(
    'PEL-DOC-2026-0005',
    'PEL-2026-0002',
    'PEL-APP-2026-0002',
    'Passport',
    'Hamza_Siddiqui_passport_demo.jpg',
    'Approved',
    '2026-11-11',
    'Usman Raza',
    'Fictional passport image record.',
  ),
  sampleDocument(
    'PEL-DOC-2026-0006',
    'PEL-2026-0002',
    '',
    'Intermediate Certificate',
    'Hamza_Siddiqui_intermediate_demo.pdf',
    'Rejected',
    '2026-11-12',
    'Usman Raza',
    'Fictional certificate record.',
    'Upload a clearer copy showing the issuing board and completion date.',
  ),
  sampleDocument(
    'PEL-DOC-2026-0007',
    'PEL-2026-0003',
    'PEL-APP-2026-0003',
    'CV',
    'Maryam_Iqbal_CV_demo.pdf',
    'Approved',
    '2026-11-10',
    'Mariam Khalid',
    'Fictional CV record for application review.',
  ),
  sampleDocument(
    'PEL-DOC-2026-0008',
    'PEL-2026-0004',
    'PEL-APP-2026-0004',
    'Bank Statement',
    'Omar_Farooq_bank_statement_demo.pdf',
    'Expired',
    '2026-10-28',
    'Fatima Noor',
    'Fictional financial document record; a current version is needed.',
  ),
  sampleDocument(
    'PEL-DOC-2026-0009',
    'PEL-2026-0006',
    'PEL-APP-2026-0006',
    'Statement of Purpose',
    'Bilal_Mahmood_SOP_demo.pdf',
    'Under Review',
    '2026-11-13',
    'Usman Raza',
    'Fictional statement-of-purpose record.',
  ),
]

export function isDocumentCategory(value: unknown): value is DocumentCategory {
  return (
    typeof value === 'string' &&
    getSystemSettings().configuration.documentCategories.includes(value)
  )
}

export function isDocumentStatus(value: unknown): value is DocumentStatus {
  return (
    typeof value === 'string' &&
    documentStatuses.some((status) => status === value)
  )
}

export function isDocumentRecord(value: unknown): value is StudentDocument {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>

  return (
    [
      'id',
      'fileName',
      'fileType',
      'studentId',
      'studentName',
      'applicationId',
      'uploadedAt',
      'uploadedBy',
      'description',
    ].every((field) => typeof record[field] === 'string') &&
    typeof record.fileSizeBytes === 'number' &&
    record.fileSizeBytes >= 0 &&
    (record.fileDataUrl === null ||
      (typeof record.fileDataUrl === 'string' &&
        /^data:(application\/pdf|image\/jpeg|image\/png);base64,/.test(
          record.fileDataUrl,
        ))) &&
    isDocumentCategory(record.category) &&
    isDocumentStatus(record.status) &&
    Array.isArray(record.statusHistory) &&
    record.statusHistory.every(
      (entry: unknown) =>
        typeof entry === 'object' &&
        entry !== null &&
        typeof (entry as Record<string, unknown>).id === 'string' &&
        isDocumentStatus((entry as Record<string, unknown>).status) &&
        typeof (entry as Record<string, unknown>).changedAt === 'string' &&
        typeof (entry as Record<string, unknown>).changedBy === 'string' &&
        typeof (entry as Record<string, unknown>).note === 'string',
    ) &&
    Array.isArray(record.reviewNotes) &&
    record.reviewNotes.every(
      (entry: unknown) =>
        typeof entry === 'object' &&
        entry !== null &&
        typeof (entry as Record<string, unknown>).id === 'string' &&
        typeof (entry as Record<string, unknown>).note === 'string' &&
        typeof (entry as Record<string, unknown>).createdAt === 'string' &&
        typeof (entry as Record<string, unknown>).createdBy === 'string',
    )
  )
}

export function validateDocumentFile(
  fileName: string,
  mimeType: string,
  size: number,
) {
  const extension = fileName.split('.').pop()?.toLowerCase() ?? ''
  const expectedMimeType = allowedMimeTypes[extension]

  if (!expectedMimeType) {
    return 'Choose a PDF, JPG, JPEG or PNG file.'
  }
  if (mimeType && mimeType !== expectedMimeType) {
    return 'The selected file type does not match its extension.'
  }
  if (size <= 0) {
    return 'The selected file is empty.'
  }
  if (size > MAX_DOCUMENT_SIZE_BYTES) {
    return 'Files must be 1 MiB or smaller for this local demo.'
  }

  return null
}

export function createDocumentId(
  documents: StudentDocument[],
  year = new Date().getFullYear(),
) {
  const prefix = `PEL-DOC-${year}-`
  const lastSequence = documents.reduce((highest, document) => {
    if (!document.id.startsWith(prefix)) return highest
    const sequence = Number(document.id.slice(prefix.length))
    return Number.isInteger(sequence) ? Math.max(highest, sequence) : highest
  }, 0)

  return `${prefix}${String(lastSequence + 1).padStart(4, '0')}`
}

export function requiredCategoriesForStudent(studentRecord: Student) {
  const qualificationDocuments: DocumentCategory[] =
    studentRecord.intendedDegree === 'Bachelor’s'
      ? ['Matric Certificate', 'Intermediate Certificate']
      : ['Bachelor’s Degree']

  return [
    'Passport',
    'CNIC',
    ...qualificationDocuments,
    'Transcript',
    'English Language Certificate (IELTS/PTE/TOEFL)',
  ] satisfies DocumentCategory[]
}

export function getDocumentDate(value: string) {
  return formatSystemDate(value)
}

