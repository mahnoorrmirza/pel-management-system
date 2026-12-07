import { useMemo, useState } from 'react'
import {
  APPLICATION_STORAGE_KEY,
  isApplicationRecord,
  sampleApplications,
} from '../applications/applicationData'
import type { ApplicationRecord } from '../applications/types'
import {
  isStudentRecord,
  sampleStudents,
  STUDENT_STORAGE_KEY,
} from '../students/studentData'
import type { Student } from '../students/types'
import DocumentDetails from './DocumentDetails'
import DocumentTable from './DocumentTable'
import DocumentUploadForm from './DocumentUploadForm'
import StudentDocumentProfile from './StudentDocumentProfile'
import {
  createDocumentId,
  getDocumentCategories,
  documentStatuses,
  DOCUMENT_STORAGE_KEY,
  getDocumentDate,
  isDocumentRecord,
  sampleDocuments,
} from './documentData'
import type {
  DocumentFormValues,
  DocumentStatus,
  StudentDocument,
} from './types'
import { dispatchDemoDataUpdated, getSystemSettings } from '../settings/systemSettingsData'
import './Documents.css'

type DocumentManagementProps = {
  searchQuery: string
  onSearchQueryChange: (value: string) => void
  recordToOpen?: { id: string; token: number } | null
}

type LoadResult = {
  students: Student[]
  applications: ApplicationRecord[]
  documents: StudentDocument[]
  error: string | null
}

const demoEmployee = 'Amina Rahman'

function readRecords<T>(
  storageKey: string,
  fallback: T[],
  isRecord: (value: unknown) => value is T,
  label: string,
  seedWhenMissing = false,
) {
  try {
    const stored = window.localStorage.getItem(storageKey)
    if (stored === null) {
      if (seedWhenMissing) {
        window.localStorage.setItem(storageKey, JSON.stringify(fallback))
      }
      return { records: fallback, error: null }
    }

    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed) || !parsed.every(isRecord)) {
      return {
        records: fallback,
        error: `Saved ${label} are invalid. Included fictional sample records are shown instead.`,
      }
    }
    return { records: parsed, error: null }
  } catch (error) {
    const reason =
      error instanceof SyntaxError
        ? `Saved ${label} contain invalid JSON.`
        : `Browser storage could not read ${label}.`
    return {
      records: fallback,
      error: `${reason} Included fictional sample records are shown instead.`,
    }
  }
}

function loadDemoData(): LoadResult {
  const students = readRecords(
    STUDENT_STORAGE_KEY,
    sampleStudents,
    isStudentRecord,
    'student records',
  )
  const applications = readRecords(
    APPLICATION_STORAGE_KEY,
    sampleApplications,
    isApplicationRecord,
    'application records',
  )
  const documents = readRecords(
    DOCUMENT_STORAGE_KEY,
    sampleDocuments,
    isDocumentRecord,
    'document records',
    true,
  )
  const errors = [students.error, applications.error, documents.error].filter(Boolean)

  return {
    students: students.records,
    applications: applications.records,
    documents: documents.records,
    error: errors.length ? errors.join(' ') : null,
  }
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Unknown browser storage error.'
}

function DocumentManagement({
  searchQuery,
  onSearchQueryChange,
  recordToOpen,
}: DocumentManagementProps) {
  const [loaded] = useState(loadDemoData)
  const [students] = useState(loaded.students)
  const [applications] = useState(loaded.applications)
  const [documents, setDocuments] = useState(loaded.documents)
  const [storageError, setStorageError] = useState(loaded.error)
  const [studentFilter, setStudentFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [countryFilter, setCountryFilter] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [selectedDocumentId, setSelectedDocumentId] = useState<string | null>(
    recordToOpen?.id ?? null,
  )
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null)
  const [isUploadOpen, setIsUploadOpen] = useState(false)
  const [uploadStudentId, setUploadStudentId] = useState<string | undefined>()
  const [confirmation, setConfirmation] = useState('')
  const documentCategories = getDocumentCategories()

  const studentsById = useMemo(
    () => new Map(students.map((student) => [student.id, student])),
    [students],
  )
  const applicationsById = useMemo(
    () => new Map(applications.map((application) => [application.id, application])),
    [applications],
  )
  const countries = useMemo(
    () =>
      [...new Set([
        ...getSystemSettings().configuration.countries,
        ...students.map((student) => student.intendedDestination),
      ])].sort(),
    [students],
  )

  const filteredDocuments = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return documents
      .filter((document) => {
        const student = studentsById.get(document.studentId)
        const matchesSearch =
          !query ||
          [
            document.id,
            document.fileName,
            document.category,
            document.studentName,
            document.studentId,
            document.description,
          ]
            .join(' ')
            .toLowerCase()
            .includes(query)
        const matchesStudent = !studentFilter || document.studentId === studentFilter
        const matchesCategory = !categoryFilter || document.category === categoryFilter
        const matchesStatus = !statusFilter || document.status === statusFilter
        const matchesCountry =
          !countryFilter || student?.intendedDestination === countryFilter
        const uploadDate = document.uploadedAt.slice(0, 10)
        const matchesDateFrom = !dateFrom || uploadDate >= dateFrom
        const matchesDateTo = !dateTo || uploadDate <= dateTo

        return (
          matchesSearch &&
          matchesStudent &&
          matchesCategory &&
          matchesStatus &&
          matchesCountry &&
          matchesDateFrom &&
          matchesDateTo
        )
      })
      .sort((first, second) => second.uploadedAt.localeCompare(first.uploadedAt))
  }, [
    categoryFilter,
    countryFilter,
    dateFrom,
    dateTo,
    documents,
    searchQuery,
    statusFilter,
    studentFilter,
    studentsById,
  ])

  const selectedDocument = documents.find(
    (document) => document.id === selectedDocumentId,
  )
  const selectedStudent = students.find((student) => student.id === selectedStudentId)
  const studentDocuments = selectedStudent
    ? documents
        .filter((document) => document.studentId === selectedStudent.id)
        .sort((first, second) => second.uploadedAt.localeCompare(first.uploadedAt))
    : []
  const hasActiveFilters = Boolean(
    searchQuery || studentFilter || categoryFilter || statusFilter ||
    countryFilter || dateFrom || dateTo,
  )

  function persistDocuments(updatedDocuments: StudentDocument[]) {
    setDocuments(updatedDocuments)
    try {
      window.localStorage.setItem(
        DOCUMENT_STORAGE_KEY,
        JSON.stringify(updatedDocuments),
      )
      dispatchDemoDataUpdated()
      setStorageError(null)
      return true
    } catch (error) {
      setStorageError(
        `Changes are active for this page, but browser storage could not save them: ${getErrorMessage(error)}`,
      )
      return false
    }
  }

  function updateDocument(
    documentId: string,
    update: (document: StudentDocument) => StudentDocument,
  ) {
    let found = false
    const updatedDocuments = documents.map((document) => {
      if (document.id !== documentId) return document
      found = true
      return update(document)
    })
    if (!found) return false
    return persistDocuments(updatedDocuments)
  }

  function handleCreateDocument(values: DocumentFormValues) {
    const student = studentsById.get(values.studentId)
    const application = values.applicationId
      ? applicationsById.get(values.applicationId)
      : undefined
    if (!student || (values.applicationId && application?.studentId !== student.id)) {
      setStorageError('Select a valid student and an application belonging to that student.')
      return
    }

    const now = new Date().toISOString()
    const documentId = createDocumentId(documents)
    const record: StudentDocument = {
      id: documentId,
      fileName: values.fileName,
      fileType: values.fileType,
      fileSizeBytes: values.fileSizeBytes,
      fileDataUrl: values.fileDataUrl,
      category: values.category,
      studentId: student.id,
      studentName: student.fullName,
      applicationId: application?.id ?? '',
      uploadedAt: now,
      uploadedBy: values.uploadedBy,
      status: 'Uploaded',
      description: values.description,
      statusHistory: [
        {
          id: `${documentId}-status-1`,
          status: 'Uploaded',
          changedAt: now,
          changedBy: values.uploadedBy,
          note: 'File added to the local demonstration record.',
        },
      ],
      reviewNotes: [],
    }
    const saved = persistDocuments([record, ...documents])
    setIsUploadOpen(false)
    setUploadStudentId(undefined)
    setSelectedStudentId(null)
    setSelectedDocumentId(record.id)
    setConfirmation(
      saved
        ? `${record.fileName} was saved to local demo storage.`
        : `${record.fileName} was added for this page session only.`,
    )
  }

  function handleStatusChange(documentId: string, status: DocumentStatus) {
    const document = documents.find((record) => record.id === documentId)
    if (!document || document.status === status) return

    const now = new Date().toISOString()
    const saved = updateDocument(documentId, (current) => ({
      ...current,
      status,
      statusHistory: [
        {
          id: `${documentId}-${Date.now()}-status`,
          status,
          changedAt: now,
          changedBy: demoEmployee,
          note: `Status changed from ${current.status} to ${status}.`,
        },
        ...current.statusHistory,
      ],
    }))
    setConfirmation(
      saved
        ? `${documentId} status updated to ${status}.`
        : `${documentId} status updated for this page session only.`,
    )
  }

  function handleAddReviewNote(documentId: string, note: string) {
    const now = new Date().toISOString()
    const saved = updateDocument(documentId, (current) => ({
      ...current,
      reviewNotes: [
        {
          id: `${documentId}-${Date.now()}-review`,
          note,
          createdAt: now,
          createdBy: demoEmployee,
        },
        ...current.reviewNotes,
      ],
    }))
    setConfirmation(
      saved
        ? `Review note added to ${documentId}.`
        : `Review note added for this page session only.`,
    )
  }

  function handleDeleteDocument(document: StudentDocument) {
    if (
      !window.confirm(
        `Delete ${document.fileName} (${document.id}) from this local demo? This cannot be undone.`,
      )
    ) {
      return
    }

    const saved = persistDocuments(
      documents.filter((record) => record.id !== document.id),
    )
    setSelectedDocumentId(null)
    setConfirmation(
      saved
        ? `${document.id} was deleted from local demo storage.`
        : `${document.id} was removed for this page session only.`,
    )
  }

  function openUpload(studentId?: string) {
    setConfirmation('')
    setUploadStudentId(studentId)
    setIsUploadOpen(true)
  }

  function clearFilters() {
    setStudentFilter('')
    setCategoryFilter('')
    setStatusFilter('')
    setCountryFilter('')
    setDateFrom('')
    setDateTo('')
    onSearchQueryChange('')
  }

  return (
    <div className="student-page document-page">
      <div className="student-demo-notice">
        <span className="student-demo-dot" />
        <span>
          <strong>Frontend demo data</strong>
          <span className="student-notice-divider">·</span>
          Fictional records and small demo files are stored only in this browser.
        </span>
      </div>

      <div className="document-security-warning document-page-warning" role="note">
        Browser localStorage is not secure document storage. Do not upload genuine or sensitive
        student documents; real use requires secure server-side file storage and access controls.
      </div>

      {storageError && (
        <div className="student-storage-message" role="alert">{storageError}</div>
      )}
      {confirmation && (
        <div className="student-confirmation" role="status">
          {confirmation}
          <button
            aria-label="Dismiss confirmation"
            onClick={() => setConfirmation('')}
            type="button"
          >
            ×
          </button>
        </div>
      )}

      {selectedDocument ? (
        <DocumentDetails
          application={applicationsById.get(selectedDocument.applicationId)}
          document={selectedDocument}
          onAddReviewNote={(note) => handleAddReviewNote(selectedDocument.id, note)}
          onBack={() => setSelectedDocumentId(null)}
          onChangeStatus={(status) => handleStatusChange(selectedDocument.id, status)}
          onDelete={() => handleDeleteDocument(selectedDocument)}
          onOpenStudentProfile={() => {
            setSelectedDocumentId(null)
            setSelectedStudentId(selectedDocument.studentId)
          }}
          student={studentsById.get(selectedDocument.studentId)}
        />
      ) : selectedStudent ? (
        <StudentDocumentProfile
          applicationsById={applicationsById}
          documents={studentDocuments}
          onBack={() => setSelectedStudentId(null)}
          onChangeStatus={handleStatusChange}
          onSelectDocument={setSelectedDocumentId}
          onUpload={() => openUpload(selectedStudent.id)}
          student={selectedStudent}
        />
      ) : (
        <>
          <header className="student-page-heading">
            <div>
              <p className="student-eyebrow">PEOPLE &amp; RECORDS</p>
              <h1>Documents</h1>
              <p>Organize and review fictional student document records.</p>
            </div>
            <button
              className="student-primary-button"
              disabled={students.length === 0}
              onClick={() => openUpload()}
              type="button"
            >
              <span aria-hidden="true">+</span>
              Upload document
            </button>
          </header>

          <div className="student-summary-row document-summary-row">
            <div className="student-summary-card">
              <span className="summary-label">Document records</span>
              <strong>{documents.length}</strong>
              <span className="summary-caption">Fictional demo data</span>
            </div>
            <div className="student-summary-card">
              <span className="summary-label">Pending review</span>
              <strong>{documents.filter((document) => document.status === 'Pending' || document.status === 'Under Review').length}</strong>
              <span className="summary-caption">Awaiting employee review</span>
            </div>
            <div className="student-summary-card">
              <span className="summary-label">Approved</span>
              <strong>{documents.filter((document) => document.status === 'Approved').length}</strong>
              <span className="summary-caption">Sample document records</span>
            </div>
            <div className="student-summary-card">
              <span className="summary-label">Needs attention</span>
              <strong>{documents.filter((document) => document.status === 'Rejected' || document.status === 'Expired').length}</strong>
              <span className="summary-caption">Rejected or expired records</span>
            </div>
          </div>

          <section aria-label="Document records" className="student-list-panel">
            <div className="student-list-heading">
              <div>
                <h2>Document register</h2>
                <p>
                  {filteredDocuments.length === documents.length
                    ? `${documents.length} document records`
                    : `${filteredDocuments.length} of ${documents.length} document records`}
                </p>
              </div>
              <span className="student-list-caption">
                Open a record to review file details and history
              </span>
            </div>

            <div className="student-filter-row document-filter-row">
              <label>
                <span>Student</span>
                <select
                  aria-label="Filter documents by student"
                  onChange={(event) => setStudentFilter(event.target.value)}
                  value={studentFilter}
                >
                  <option value="">All students</option>
                  {students.map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.fullName} · {student.id}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Category</span>
                <select
                  aria-label="Filter documents by category"
                  onChange={(event) => setCategoryFilter(event.target.value)}
                  value={categoryFilter}
                >
                  <option value="">All categories</option>
                  {documentCategories.map((category) => (
                    <option key={category}>{category}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Status</span>
                <select
                  aria-label="Filter documents by status"
                  onChange={(event) => setStatusFilter(event.target.value)}
                  value={statusFilter}
                >
                  <option value="">All statuses</option>
                  {documentStatuses.map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Country</span>
                <select
                  aria-label="Filter documents by country"
                  onChange={(event) => setCountryFilter(event.target.value)}
                  value={countryFilter}
                >
                  <option value="">All countries</option>
                  {countries.map((country) => (
                    <option key={country}>{country}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Uploaded from</span>
                <input
                  aria-label="Filter documents uploaded from"
                  onChange={(event) => setDateFrom(event.target.value)}
                  type="date"
                  value={dateFrom}
                />
              </label>
              <label>
                <span>Uploaded to</span>
                <input
                  aria-label="Filter documents uploaded to"
                  onChange={(event) => setDateTo(event.target.value)}
                  type="date"
                  value={dateTo}
                />
              </label>
              {hasActiveFilters && (
                <button
                  className="student-clear-filters"
                  onClick={clearFilters}
                  type="button"
                >
                  Clear filters
                </button>
              )}
            </div>

            <DocumentTable
              applicationsById={applicationsById}
              documents={filteredDocuments}
              onChangeStatus={handleStatusChange}
              onSelectDocument={(id) => {
                setSelectedStudentId(null)
                setSelectedDocumentId(id)
              }}
              onSelectStudent={(id) => {
                setSelectedDocumentId(null)
                setSelectedStudentId(id)
              }}
            />
            <div className="student-table-footnote">
              Synthetic sample records <span>·</span> Dates shown in local time
              {documents.length > 0 && (
                <span className="document-latest-date">
                  Latest upload: {getDocumentDate(documents.reduce((latest, item) =>
                    item.uploadedAt > latest ? item.uploadedAt : latest, documents[0].uploadedAt,
                  ))}
                </span>
              )}
            </div>
          </section>
        </>
      )}

      <footer className="student-page-footer">
        <span>Pak Euro Links Management System</span>
        <span>Internal use only <span>·</span> Demo environment</span>
      </footer>

      {isUploadOpen && (
        <DocumentUploadForm
          applications={applications}
          initialStudentId={uploadStudentId}
          onCancel={() => {
            setIsUploadOpen(false)
            setUploadStudentId(undefined)
          }}
          onSave={handleCreateDocument}
          students={students}
        />
      )}
    </div>
  )
}

export default DocumentManagement
