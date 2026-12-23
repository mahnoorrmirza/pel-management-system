import { useEffect, useMemo, useState } from 'react'
import { apiClient, type StudentApiRecord, type StudentMutationPayload } from '../../api/apiClient'
import StudentProfile from './StudentProfile'
import StudentRegistrationForm from './StudentRegistrationForm'
import StudentTable from './StudentTable'
import { studentStatuses } from './studentOptions'
import type { Student, StudentFormValues } from './types'
import { getSystemSettings } from '../settings/systemSettingsData'
import './StudentManagement.css'

type StudentManagementProps = {
  searchQuery: string
  onSearchQueryChange: (value: string) => void
  recordToOpen?: { id: string; token: number } | null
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

function mapStudent(record: StudentApiRecord): Student {
  return {
    id: record.reference,
    backendId: record.id,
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
    assignedEmployee: record.assignedEmployee
      ? `${record.assignedEmployee.firstName} ${record.assignedEmployee.lastName}`
      : '',
    registrationDate: record.createdAt.slice(0, 10),
    status: record.status,
    notes: record.notes ?? '',
    applications: [],
    activity: [],
  }
}

function toMutationPayload(
  values: StudentFormValues,
  includeStatus: boolean,
): StudentMutationPayload {
  return {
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
    ...(includeStatus && values.status ? { status: values.status } : {}),
  }
}

function StudentManagement({
  searchQuery,
  onSearchQueryChange,
  recordToOpen,
  canCreate = true,
  canUpdate = true,
}: StudentManagementProps) {
  const [students, setStudents] = useState<Student[]>([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [destinationFilter, setDestinationFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [sortOption, setSortOption] = useState<SortOption>('newest')
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(
    recordToOpen?.id ?? null,
  )
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [confirmation, setConfirmation] = useState('')
  const { countries } = getSystemSettings().configuration

  const effectivePage = totalPages > 0 ? Math.min(page, totalPages) : 1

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
    destinationFilter,
    effectivePage,
    refreshKey,
    searchQuery,
    sortOption,
    statusFilter,
  ])

  const selectedStudent = students.find(
    (student) =>
      student.id === selectedStudentId || student.backendId === selectedStudentId,
  )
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
        const student = students.find((record) => record.id === editingStudentId)
        if (!student?.backendId) {
          throw new Error('The student record has no backend ID and cannot be updated.')
        }
        const updated = await apiClient.updateStudent(
          student.backendId,
          toMutationPayload(values, true),
        )
        setSelectedStudentId(updated.reference)
        setConfirmation(`${updated.reference} updated successfully.`)
      } else {
        const created = await apiClient.createStudent(
          toMutationPayload(values, false),
        )
        setPage(1)
        setSelectedStudentId(null)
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
      assignedEmployee: student.assignedEmployee,
      notes: student.notes,
      status: student.status,
    }
  }

  function clearFilters() {
    setDestinationFilter('')
    setStatusFilter('')
    onSearchQueryChange('')
    setPage(1)
  }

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

      {selectedStudent ? (
        <StudentProfile
          onEdit={
            canUpdate
              ? () => {
                  setActionError(null)
                  setEditingStudentId(selectedStudent.id)
                  setIsFormOpen(true)
                }
              : undefined
          }
          onBack={() => setSelectedStudentId(null)}
          student={selectedStudent}
        />
      ) : (
        <>
          <header className="student-page-heading">
            <div>
              <p className="student-eyebrow">PEOPLE &amp; RECORDS</p>
              <h1>Students</h1>
              <p>Manage student profiles, study plans and application progress.</p>
            </div>
            {canCreate && (
              <button
                className="student-primary-button"
                onClick={() => {
                  setActionError(null)
                  setConfirmation('')
                  setEditingStudentId(null)
                  setIsFormOpen(true)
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
              <span className="summary-caption">Backend records</span>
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
              {(destinationFilter || statusFilter || searchQuery) && (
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
                    searchQuery || destinationFilter || statusFilter,
                  )}
                  onSelectStudent={setSelectedStudentId}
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
                  Showing {students.length} of {total} backend records
                </div>
              </>
            )}
          </section>
        </>
      )}

      {isFormOpen && (
        <StudentRegistrationForm
          error={actionError}
          initialValues={
            editingStudentId
              ? (() => {
                  const student = students.find((record) => record.id === editingStudentId)
                  return student ? getFormValues(student) : undefined
                })()
              : undefined
          }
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
