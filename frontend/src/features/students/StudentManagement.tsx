import { useEffect, useMemo, useRef, useState } from 'react'
import {
  apiClient,
  type AssignableEmployeeApiRecord,
  type StudentApiRecord,
  type StudentDetailApiRecord,
  type StudentMutationPayload,
} from '../../api/apiClient'
import { useAuth } from '../../auth/AuthContext'
import { useWorkspaceSettings } from '../../settings/WorkspaceSettingsContext'
import type { SearchPage } from '../global-search/types'
import StudentProfile from './StudentProfile'
import StudentRegistrationForm from './StudentRegistrationForm'
import StudentTable from './StudentTable'
import { studentStatuses } from './studentOptions'
import type { Student, StudentFormValues } from './types'
import './StudentManagement.css'

type StudentManagementProps = {
  searchQuery: string
  onSearchQueryChange: (value: string) => void
  onOpenRecord?: (page: SearchPage, id: string) => void
  recordToOpen?: { id: string; token: number; initialTab?: 'personal' | 'docs' } | null
  canCreate?: boolean
  canUpdate?: boolean
}

type SortOption = 'newest' | 'oldest' | 'name-asc' | 'name-desc'

const PAGE_SIZE = 20

function getErrorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : 'The student request could not be completed.'
}

const STUDENT_ACTIVITY_LABELS: Record<string, string> = {
  'student.created': 'registered this student',
  'student.updated': 'updated the student profile',
  'student.reassigned': 'reassigned this student',
  'students.archived': 'moved this student to Trash',
  'students.restored': 'restored this student from Trash',
  'lead.created': 'created the originating enquiry',
  'lead.updated': 'updated the originating enquiry',
  'lead.follow_up_logged': 'logged an enquiry follow-up',
  'lead.converted': 'converted the enquiry into this student',
  'application.created': 'created an application',
  'application.updated': 'updated an application',
  'application.update_added': 'added an application update',
  'applications.archived': 'moved an application to Trash',
  'applications.restored': 'restored an application from Trash',
  'document.uploaded': 'uploaded a document',
  'document.updated': 'reviewed/updated a document',
  'document.note_added': 'added a note to a document',
  'document.downloaded': 'downloaded a document',
  'document.viewed': 'viewed a document',
  'document.deleted': 'removed a document',
  'documents.archived': 'moved a document to Trash',
  'documents.restored': 'restored a document from Trash',
  'task.created': 'created a task',
  'task.updated': 'updated a task',
  'task.reassigned': 'reassigned a task',
  'task.completed': 'completed a task',
  'tasks.archived': 'moved a task to Trash',
  'tasks.restored': 'restored a task from Trash',
  'follow_up.logged': 'logged a follow-up',
}

function formatStudentActivityDescription(
  action: string,
  metadata: unknown,
): string {
  const base =
    STUDENT_ACTIVITY_LABELS[action] ??
    action.replaceAll('.', ' ').replaceAll('_', ' ')
  if (!metadata || typeof metadata !== 'object') return base
  const meta = metadata as Record<string, unknown>
  const detail =
    (typeof meta.reference === 'string' && meta.reference) ||
    (typeof meta.leadReference === 'string' && meta.leadReference) ||
    (typeof meta.university === 'string' && meta.university) ||
    (typeof meta.title === 'string' && meta.title) ||
    (typeof meta.originalName === 'string' && meta.originalName) ||
    null
  return detail ? `${base} (${detail})` : base
}

function mapStudent(record: StudentApiRecord | StudentDetailApiRecord): Student {
  const detail = record as StudentDetailApiRecord
  return {
    id: record.reference,
    backendId: record.id,
    originatingLeadId: record.sourceLeadId ?? undefined,
    fullName: record.fullName,
    email: record.email,
    phone: record.phone,
    dateOfBirth: record.dateOfBirth.slice(0, 10),
    city: record.city,
    educationLevel: record.educationLevel,
    previousQualification: record.previousQualification,
    academicScore: record.academicScore,
    intendedDestination: record.intendedDestination,
    intendedDegree: record.intendedDegree,
    preferredSubject: record.preferredSubject,
    assignedEmployeeId: record.assignedEmployeeId,
    assignedEmployee: record.assignedEmployee
      ? `${record.assignedEmployee.firstName} ${record.assignedEmployee.lastName}`
      : '',
    registrationDate: record.createdAt.slice(0, 10),
    status: record.status,
    notes: record.notes ?? '',
    customFields:
      record.customFields && typeof record.customFields === 'object'
        ? record.customFields
        : {},
    applications: (detail.applications ?? []).map((app) => ({
      id: app.id,
      reference: app.reference,
      institution: app.university,
      program: app.program,
      country: app.country,
      intake: app.intake,
      status: app.status,
      visaStatus: app.visaStatus,
      updatedAt: app.updatedAt,
    })),
    documents: (detail.documents ?? []).map((doc) => ({
      id: doc.id,
      category: doc.category,
      originalName: doc.originalName,
      mimeType: doc.mimeType,
      sizeBytes: doc.sizeBytes,
      status: doc.status,
      applicationId: doc.applicationId,
      createdAt: doc.createdAt,
    })),
    tasks: (detail.tasks ?? []).map((task) => ({
      id: task.id,
      title: task.title,
      category: task.category,
      priority: task.priority,
      status: task.status,
      dueAt: task.dueAt,
    })),
    activity: (detail.activity ?? []).map((item) => ({
      id: item.id,
      actor: item.actor ? `${item.actor.firstName} ${item.actor.lastName}` : 'System',
      description: formatStudentActivityDescription(item.action, item.metadata),
      entityType: item.entityType ?? null,
      entityId: item.entityId ?? null,
      occurredAt: item.createdAt,
    })),
  }
}

function toMutationPayload(
  values: StudentFormValues,
  includeStatus: boolean,
  includeAssignment: boolean,
): StudentMutationPayload {
  const trimmedRef = values.reference?.trim()
  return {
    ...(trimmedRef ? { reference: trimmedRef } : {}),
    fullName: values.fullName,
    email: values.email,
    phone: values.phone,
    dateOfBirth: values.dateOfBirth,
    city: values.city,
    educationLevel: values.educationLevel,
    previousQualification: values.previousQualification,
    academicScore: values.academicScore,
    intendedDestination: values.intendedDestination,
    intendedDegree: values.intendedDegree,
    preferredSubject: values.preferredSubject,
    notes: values.notes,
    customFields: values.customFields,
    ...(includeAssignment ? { assignedEmployeeId: values.assignedEmployeeId ?? null } : {}),
    ...(includeStatus && values.status ? { status: values.status } : {}),
  }
}

function StudentManagement({
  searchQuery,
  onSearchQueryChange,
  onOpenRecord,
  recordToOpen,
  canCreate = true,
  canUpdate = true,
}: StudentManagementProps) {
  const { state } = useAuth()
  const { getActiveOptions } = useWorkspaceSettings()
  const perms = state.user?.permissions ?? []
  const currentUserId = state.user?.id ?? ''
  const isAdmin = state.user?.roles.some((r) => r.key === 'admin') ?? false
  const canAssign = isAdmin || perms.includes('students.assign')

  const [students, setStudents] = useState<Student[]>([])
  const [employees, setEmployees] = useState<AssignableEmployeeApiRecord[]>([])
  const [filterEmployees, setFilterEmployees] = useState<AssignableEmployeeApiRecord[]>([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [destinationFilter, setDestinationFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [assigneeFilter, setAssigneeFilter] = useState('')
  const [sortOption, setSortOption] = useState<SortOption>('newest')
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(
    recordToOpen?.id ?? null,
  )
  const [selectedDetail, setSelectedDetail] = useState<Student | null>(null)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [isLoadingDetail, setIsLoadingDetail] = useState(false)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [confirmation, setConfirmation] = useState('')

  const countries = getActiveOptions('COUNTRIES')
  const effectivePage = totalPages > 0 ? Math.min(page, totalPages) : 1

  const studentsRef = useRef<Student[]>([])
  useEffect(() => {
    studentsRef.current = students
  }, [students])

  const selectedDetailRef = useRef<Student | null>(null)
  useEffect(() => {
    selectedDetailRef.current = selectedDetail
  }, [selectedDetail])

  const [prevOpenToken, setPrevOpenToken] = useState(recordToOpen?.token ?? -1)
  if (recordToOpen?.id && recordToOpen.token !== prevOpenToken) {
    setPrevOpenToken(recordToOpen.token)
    setSelectedStudentId(recordToOpen.id)
    setSelectedDetail(null)
  }

  useEffect(() => {
    let active = true
    void Promise.resolve().then(async () => {
      if (!active) return
      setIsLoading(true)
      setLoadError(null)

      const sortBy =
        sortOption === 'name-asc' || sortOption === 'name-desc'
          ? 'fullName'
          : 'createdAt'
      const sortOrder =
        sortOption === 'oldest' || sortOption === 'name-asc' ? 'asc' : 'desc'

      try {
        const response = await apiClient.listStudents({
          page: effectivePage,
          pageSize: PAGE_SIZE,
          search: searchQuery.trim() || undefined,
          status: statusFilter
            ? studentStatuses.find((status) => status === statusFilter)
            : undefined,
          intendedDestination: destinationFilter || undefined,
          assignedEmployeeId: assigneeFilter || undefined,
          sortBy,
          sortOrder,
        })
        if (!active) return
        setStudents(response.data.map(mapStudent))
        setTotal(response.pagination.total)
        setTotalPages(response.pagination.totalPages)
      } catch (error) {
        if (active) setLoadError(getErrorMessage(error))
      } finally {
        if (active) setIsLoading(false)
      }
    })

    return () => {
      active = false
    }
  }, [
    assigneeFilter,
    destinationFilter,
    effectivePage,
    refreshKey,
    searchQuery,
    sortOption,
    statusFilter,
  ])

  useEffect(() => {
    void apiClient.listAssignableEmployees().then(setFilterEmployees).catch(() => undefined)
  }, [])

  useEffect(() => {
    if (!selectedStudentId) return
    let active = true
    const timer = window.setTimeout(() => {
      if (!active) return
      setIsLoadingDetail(true)
      setDetailError(null)
      const listFallback = studentsRef.current.find(
        (s) => s.backendId === selectedStudentId || s.id === selectedStudentId,
      )
      const detailFallback =
        selectedDetailRef.current &&
        (selectedDetailRef.current.backendId === selectedStudentId ||
          selectedDetailRef.current.id === selectedStudentId)
          ? selectedDetailRef.current
          : undefined
      const fallback = detailFallback ?? listFallback
      const idToFetch = fallback?.backendId ?? selectedStudentId
      void apiClient
        .getStudentDetail(idToFetch)
        .then((detail) => {
          if (active) {
            setSelectedDetail(mapStudent(detail))
            setDetailError(null)
          }
        })
        .catch((err) => {
          if (!active) return
          const msg = getErrorMessage(err)
          if (!fallback) {
            setActionError(msg)
            setSelectedStudentId(null)
          } else {
            setDetailError(msg)
          }
        })
        .finally(() => {
          if (active) setIsLoadingDetail(false)
        })
    }, 0)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [selectedStudentId, refreshKey])

  async function ensureEmployeesLoaded() {
    if (!canAssign || employees.length > 0) return
    const list = await apiClient.listAssignableEmployees('students.assign')
    setEmployees(list)
  }

  const activeSelectedStudent =
    selectedDetail &&
    (selectedDetail.backendId === selectedStudentId ||
      selectedDetail.id === selectedStudentId)
      ? selectedDetail
      : students.find(
          (student) =>
            student.backendId === selectedStudentId || student.id === selectedStudentId,
        ) ?? null

  const inProgressCount = useMemo(
    () => students.filter((student) => student.status === 'In progress').length,
    [students],
  )
  const offersCount = useMemo(
    () => students.filter((student) => student.status === 'Offer received').length,
    [students],
  )
  const visaApprovedCount = useMemo(
    () => students.filter((student) => student.status === 'Visa approved').length,
    [students],
  )

  async function handleSaveStudent(values: StudentFormValues) {
    setActionError(null)
    setIsSaving(true)
    try {
      if (editingStudentId) {
        const target =
          activeSelectedStudent &&
          (activeSelectedStudent.backendId === editingStudentId ||
            activeSelectedStudent.id === editingStudentId)
            ? activeSelectedStudent
            : students.find(
                (record) =>
                  record.backendId === editingStudentId || record.id === editingStudentId,
              )
        if (!target?.backendId) {
          throw new Error('The student record has no backend ID and cannot be updated.')
        }
        const assignmentChanged =
          (values.assignedEmployeeId ?? null) !== (target.assignedEmployeeId ?? null)
        const updated = await apiClient.updateStudent(
          target.backendId,
          toMutationPayload(values, true, canAssign && assignmentChanged),
        )
        const mappedUpdated = mapStudent(updated)
        selectedDetailRef.current = mappedUpdated
        setSelectedDetail(mappedUpdated)
        setSelectedStudentId(updated.id)
        setConfirmation(`${updated.reference} updated successfully.`)
      } else {
        const created = await apiClient.createStudent(
          toMutationPayload(values, false, canAssign),
        )
        const mappedCreated = mapStudent(created)
        selectedDetailRef.current = mappedCreated
        setPage(1)
        setSelectedDetail(mappedCreated)
        setSelectedStudentId(created.id)
        setConfirmation(`${created.reference} registered successfully.`)
      }

      setIsFormOpen(false)
      setEditingStudentId(null)
      setRefreshKey((current) => current + 1)
    } catch (error) {
      setActionError(getErrorMessage(error))
    } finally {
      setIsSaving(false)
    }
  }

  function getFormValues(student: Student): StudentFormValues {
    return {
      reference: student.id,
      fullName: student.fullName,
      email: student.email,
      phone: student.phone,
      dateOfBirth: student.dateOfBirth,
      city: student.city,
      educationLevel: student.educationLevel,
      previousQualification: student.previousQualification,
      academicScore: student.academicScore,
      intendedDestination: student.intendedDestination,
      intendedDegree: student.intendedDegree,
      preferredSubject: student.preferredSubject,
      assignedEmployeeId: student.assignedEmployeeId,
      assignedEmployee: student.assignedEmployee,
      notes: student.notes,
      status: student.status,
      customFields: student.customFields,
    }
  }

  function clearFilters() {
    setDestinationFilter('')
    setStatusFilter('')
    setAssigneeFilter('')
    onSearchQueryChange('')
    setPage(1)
  }

  const editingStudent = editingStudentId
    ? activeSelectedStudent &&
      (activeSelectedStudent.backendId === editingStudentId ||
        activeSelectedStudent.id === editingStudentId)
      ? activeSelectedStudent
      : students.find(
          (record) =>
            record.backendId === editingStudentId || record.id === editingStudentId,
        )
    : undefined

  return (
    <div className="student-page">
      {actionError && (
        <div className="student-storage-message" role="alert">
          {actionError}
        </div>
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

      {selectedStudentId && activeSelectedStudent ? (
        <StudentProfile
          detailError={detailError ?? undefined}
          initialTab={recordToOpen?.id === selectedStudentId ? recordToOpen.initialTab : undefined}
          isLoadingDetail={isLoadingDetail}
          onBack={() => {
            setSelectedStudentId(null)
            setSelectedDetail(null)
            setDetailError(null)
          }}
          onDocumentsChanged={() => {
            setRefreshKey((current) => current + 1)
          }}
          onEdit={
            canUpdate
              ? () => {
                  setActionError(null)
                  setEditingStudentId(activeSelectedStudent.backendId ?? activeSelectedStudent.id)
                  setIsFormOpen(true)
                  void ensureEmployeesLoaded()
                }
              : undefined
          }
          onArchived={
            canUpdate
              ? () => {
                  setConfirmation(
                    `${activeSelectedStudent.fullName} moved to Trash. You can restore it from Settings → Trash.`,
                  )
                  setSelectedStudentId(null)
                  setSelectedDetail(null)
                  setRefreshKey((current) => current + 1)
                }
              : undefined
          }
          onOpenRecord={onOpenRecord}
          student={activeSelectedStudent}
        />
      ) : (
        <>
          <header className="student-page-heading">
            <div>
              <p className="student-eyebrow">PEOPLE &amp; RECORDS</p>
              <h1>Students</h1>
              <p>Student profiles, study plans, and documents — all in one place.</p>
            </div>
            {canCreate && (
              <button
                className="student-primary-button"
                onClick={() => {
                  setActionError(null)
                  setConfirmation('')
                  setEditingStudentId(null)
                  setIsFormOpen(true)
                  void ensureEmployeesLoaded()
                }}
                type="button"
              >
                <span aria-hidden="true">+</span>
                Add student
              </button>
            )}
          </header>

          <div className="student-summary-row">
            <div className="student-summary-card">
              <span className="summary-label">Total students</span>
              <strong>{total}</strong>
              <span className="summary-caption">In your scope</span>
            </div>
            <div className="student-summary-card">
              <span className="summary-label">In progress</span>
              <strong>{inProgressCount}</strong>
              <span className="summary-caption">On this page</span>
            </div>
            <div className="student-summary-card">
              <span className="summary-label">Offers received</span>
              <strong>{offersCount}</strong>
              <span className="summary-caption">On this page</span>
            </div>
            <div className="student-summary-card">
              <span className="summary-label">Visa approved</span>
              <strong>{visaApprovedCount}</strong>
              <span className="summary-caption">On this page</span>
            </div>
          </div>

          <section aria-label="Student records" className="student-list-panel">
            <div className="student-list-heading">
              <div>
                <h2>Student directory</h2>
                <p>{total} student {total === 1 ? 'record' : 'records'}</p>
              </div>
              <span className="student-list-caption">Select a student to open their profile</span>
            </div>

            <div className="student-filter-row">
              <label>
                <span>Destination</span>
                <select
                  aria-label="Filter by destination"
                  onChange={(event) => {
                    setDestinationFilter(event.target.value)
                    setPage(1)
                  }}
                  value={destinationFilter}
                >
                  <option value="">All destinations</option>
                  {countries.map((destination) => (
                    <option key={destination} value={destination}>{destination}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Application status</span>
                <select
                  aria-label="Filter by application status"
                  onChange={(event) => {
                    setStatusFilter(event.target.value)
                    setPage(1)
                  }}
                  value={statusFilter}
                >
                  <option value="">All statuses</option>
                  {studentStatuses.map((status) => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Assigned to</span>
                <select
                  aria-label="Filter by assigned employee"
                  onChange={(event) => {
                    setAssigneeFilter(event.target.value)
                    setPage(1)
                  }}
                  value={assigneeFilter}
                >
                  <option value="">All assignees</option>
                  {currentUserId && (
                    <option value={currentUserId}>Assigned to me</option>
                  )}
                  {filterEmployees
                    .filter((emp) => emp.id !== currentUserId)
                    .map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.firstName} {emp.lastName}
                      </option>
                    ))}
                </select>
              </label>
              <label className="student-sort-filter">
                <span>Sort by</span>
                <select
                  aria-label="Sort student records"
                  onChange={(event) => {
                    const value = event.target.value
                    if (
                      value === 'newest' ||
                      value === 'oldest' ||
                      value === 'name-asc' ||
                      value === 'name-desc'
                    ) {
                      setSortOption(value)
                      setPage(1)
                    }
                  }}
                  value={sortOption}
                >
                  <option value="newest">Registration: newest</option>
                  <option value="oldest">Registration: oldest</option>
                  <option value="name-asc">Name: A to Z</option>
                  <option value="name-desc">Name: Z to A</option>
                </select>
              </label>
              {(destinationFilter || statusFilter || assigneeFilter || searchQuery) && (
                <button
                  className="student-clear-filters"
                  onClick={clearFilters}
                  type="button"
                >
                  Clear filters
                </button>
              )}
            </div>

            {isLoading ? (
              <div className="student-request-state" role="status">
                Loading student records…
              </div>
            ) : loadError ? (
              <div className="student-request-state student-request-error" role="alert">
                <p>{loadError}</p>
                <button
                  className="student-secondary-button"
                  onClick={() => setRefreshKey((current) => current + 1)}
                  type="button"
                >
                  Retry
                </button>
              </div>
            ) : (
              <>
                <StudentTable
                  isFiltered={Boolean(
                    searchQuery || destinationFilter || statusFilter || assigneeFilter,
                  )}
                  onSelectStudent={(id) => setSelectedStudentId(id)}
                  students={students}
                />
                {totalPages > 1 && (
                  <nav aria-label="Student result pages" className="student-pagination">
                    <button
                      className="student-secondary-button"
                      disabled={effectivePage <= 1}
                      onClick={() => setPage(effectivePage - 1)}
                      type="button"
                    >
                      Previous
                    </button>
                    <span>Page {effectivePage} of {totalPages}</span>
                    <button
                      className="student-secondary-button"
                      disabled={effectivePage >= totalPages}
                      onClick={() => setPage(effectivePage + 1)}
                      type="button"
                    >
                      Next
                    </button>
                  </nav>
                )}
                <div className="student-table-footnote">
                  Showing {students.length} of {total} student records
                </div>
              </>
            )}
          </section>
        </>
      )}

      {isFormOpen && (
        <StudentRegistrationForm
          canAssign={canAssign}
          employees={employees}
          error={actionError}
          initialValues={editingStudent ? getFormValues(editingStudent) : undefined}
          isEditing={editingStudentId !== null}
          isSaving={isSaving}
          onCancel={() => setIsFormOpen(false)}
          onSave={handleSaveStudent}
        />
      )}

      <footer className="student-page-footer">
        <span>Pak Euro Links Management System</span>
        <span>Internal use only</span>
      </footer>
    </div>
  )
}

export default StudentManagement
