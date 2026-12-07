import { useMemo, useState } from 'react'
import StudentProfile from './StudentProfile'
import StudentRegistrationForm from './StudentRegistrationForm'
import StudentTable from './StudentTable'
import {
  createStudentId,
  isStudentRecord,
  sampleStudents,
  STUDENT_STORAGE_KEY,
  studentStatuses,
} from './studentData'
import type { Student, StudentFormValues } from './types'
import { dispatchDemoDataUpdated, getSystemSettings } from '../settings/systemSettingsData'
import './StudentManagement.css'

type StudentManagementProps = {
  searchQuery: string
  onSearchQueryChange: (value: string) => void
  recordToOpen?: { id: string; token: number } | null
}

type StudentLoadResult = {
  students: Student[]
  error: string | null
}

type SortOption = 'newest' | 'oldest' | 'name-asc' | 'name-desc'

function loadDemoStudents(): StudentLoadResult {
  try {
    const stored = window.localStorage.getItem(STUDENT_STORAGE_KEY)
    if (stored === null) {
      window.localStorage.setItem(STUDENT_STORAGE_KEY, JSON.stringify(sampleStudents))
      return { students: sampleStudents, error: null }
    }

    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed) || !parsed.every(isStudentRecord)) {
      return {
        students: sampleStudents,
        error: 'Saved demo records could not be read. Showing the included sample records instead.',
      }
    }

    return { students: parsed, error: null }
  } catch (error) {
    return {
      students: sampleStudents,
      error:
        error instanceof SyntaxError
          ? 'Saved demo records contain invalid JSON. Showing the included sample records instead.'
          : 'Browser storage is unavailable. Changes will only last for this page session.',
    }
  }
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Unknown browser storage error.'
}

function getLocalDate() {
  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function StudentManagement({
  searchQuery,
  onSearchQueryChange,
  recordToOpen,
}: StudentManagementProps) {
  const [loaded] = useState(loadDemoStudents)
  const [students, setStudents] = useState(loaded.students)
  const [storageError, setStorageError] = useState(loaded.error)
  const [destinationFilter, setDestinationFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [sortOption, setSortOption] = useState<SortOption>('newest')
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(
    recordToOpen?.id ?? null,
  )
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null)
  const [confirmation, setConfirmation] = useState('')
  const { countries } = getSystemSettings().configuration

  const filteredStudents = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    const results = students.filter((student) => {
      const matchesSearch =
        !query ||
        student.fullName.toLowerCase().includes(query) ||
        student.id.toLowerCase().includes(query) ||
        student.email.toLowerCase().includes(query)
      const matchesDestination =
        !destinationFilter || student.intendedDestination === destinationFilter
      const matchesStatus = !statusFilter || student.status === statusFilter

      return matchesSearch && matchesDestination && matchesStatus
    })

    return results.sort((first, second) => {
      switch (sortOption) {
        case 'oldest':
          return first.registrationDate.localeCompare(second.registrationDate)
        case 'name-asc':
          return first.fullName.localeCompare(second.fullName)
        case 'name-desc':
          return second.fullName.localeCompare(first.fullName)
        case 'newest':
        default:
          return second.registrationDate.localeCompare(first.registrationDate)
      }
    })
  }, [destinationFilter, searchQuery, sortOption, statusFilter, students])

  function persistStudents(updatedStudents: Student[]) {
    setStudents(updatedStudents)
    try {
      window.localStorage.setItem(
        STUDENT_STORAGE_KEY,
        JSON.stringify(updatedStudents),
      )
      dispatchDemoDataUpdated()
      setStorageError(null)
    } catch (error) {
      setStorageError(
        `Changes are active for this session, but browser storage could not save them: ${getErrorMessage(error)}`,
      )
    }
  }

  function handleCreateStudent(values: StudentFormValues) {
    const registrationDate = getLocalDate()
    const student: Student = {
      ...values,
      id: createStudentId(students),
      registrationDate,
      status: 'New enquiry',
      applications: [],
      activity: [
        {
          id: `${Date.now()}-registration`,
          actor: 'Amina Rahman',
          description: 'Student profile registered in the demo workspace.',
          occurredAt: new Date().toISOString(),
        },
      ],
    }
    const updatedStudents = [student, ...students]
    persistStudents(updatedStudents)
    setSelectedStudentId(null)
    setIsFormOpen(false)
    setConfirmation(`${student.id} registered successfully.`)
  }

  function handleUpdateStudent(studentId: string, values: StudentFormValues) {
    const previousStudent = students.find((student) => student.id === studentId)
    const updatedStudents = students.map((student) =>
      student.id === studentId
        ? {
            ...student,
            ...values,
            status: values.status ?? student.status,
            activity: [
              {
                id: `${Date.now()}-profile-update`,
                actor: 'Amina Rahman',
                description: 'Updated the student profile.',
                occurredAt: new Date().toISOString(),
              },
              ...student.activity,
            ],
          }
        : student,
    )
    persistStudents(updatedStudents)

    if (previousStudent && previousStudent.fullName !== values.fullName) {
      try {
        const applicationSerialized = window.localStorage.getItem(
          'pak-euro-links-demo-applications-v1',
        )
        if (applicationSerialized) {
          const parsed: unknown = JSON.parse(applicationSerialized)
          if (Array.isArray(parsed)) {
            window.localStorage.setItem(
              'pak-euro-links-demo-applications-v1',
              JSON.stringify(
                parsed.map((application) =>
                  typeof application === 'object' &&
                  application !== null &&
                  (application as { studentId?: unknown }).studentId === studentId
                    ? { ...application, studentName: values.fullName }
                    : application,
                ),
              ),
            )
          }
        }

        const documentSerialized = window.localStorage.getItem(
          'pak-euro-links-demo-documents-v1',
        )
        if (documentSerialized) {
          const parsed: unknown = JSON.parse(documentSerialized)
          if (Array.isArray(parsed)) {
            window.localStorage.setItem(
              'pak-euro-links-demo-documents-v1',
              JSON.stringify(
                parsed.map((document) =>
                  typeof document === 'object' &&
                  document !== null &&
                  (document as { studentId?: unknown }).studentId === studentId
                    ? { ...document, studentName: values.fullName }
                    : document,
                ),
              ),
            )
          }
        }
      } catch {
        setStorageError(
          'The student name changed, but one or more related records could not be synchronized in browser storage.',
        )
      }
      dispatchDemoDataUpdated()
    }
    setEditingStudentId(null)
    setIsFormOpen(false)
    setConfirmation(`${studentId} updated successfully.`)
  }

  function handleDeleteStudent(student: Student) {
    const confirmed = window.confirm(
      `Delete ${student.fullName} (${student.id})? This cannot be undone.`,
    )
    if (!confirmed) return

    persistStudents(students.filter((record) => record.id !== student.id))
    setSelectedStudentId(null)
    setConfirmation(`${student.id} was deleted.`)
  }

  function handleSaveStudent(values: StudentFormValues) {
    if (editingStudentId) {
      handleUpdateStudent(editingStudentId, values)
      return
    }
    handleCreateStudent(values)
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

  const selectedStudent = students.find(
    (student) => student.id === selectedStudentId,
  )

  return (
    <div className="student-page">
      <div className="student-demo-notice">
        <span className="student-demo-dot" />
        <span>
          <strong>Frontend demo data</strong>
          <span className="student-notice-divider">·</span>
          Records are fictional and saved only in this browser&apos;s localStorage.
        </span>
      </div>

      {storageError && (
        <div className="student-storage-message" role="alert">
          {storageError}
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
          onDelete={() => handleDeleteStudent(selectedStudent)}
          onEdit={() => {
            setEditingStudentId(selectedStudent.id)
            setIsFormOpen(true)
          }}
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
            <button
              className="student-primary-button"
              onClick={() => {
                setConfirmation('')
                setEditingStudentId(null)
                setIsFormOpen(true)
              }}
              type="button"
            >
              <span aria-hidden="true">+</span>
              Add student
            </button>
          </header>

          <div className="student-summary-row">
            <div className="student-summary-card">
              <span className="summary-label">Total students</span>
              <strong>{students.length}</strong>
              <span className="summary-caption">Demo records</span>
            </div>
            <div className="student-summary-card">
              <span className="summary-label">In progress</span>
              <strong>{students.filter((student) => student.status === 'In progress').length}</strong>
              <span className="summary-caption">Currently advising</span>
            </div>
            <div className="student-summary-card">
              <span className="summary-label">Offers received</span>
              <strong>{students.filter((student) => student.status === 'Offer received').length}</strong>
              <span className="summary-caption">Sample student records</span>
            </div>
            <div className="student-summary-card">
              <span className="summary-label">Visa approved</span>
              <strong>{students.filter((student) => student.status === 'Visa approved').length}</strong>
              <span className="summary-caption">Sample student records</span>
            </div>
          </div>

          <section aria-label="Student records" className="student-list-panel">
            <div className="student-list-heading">
              <div>
                <h2>Student directory</h2>
                <p>
                  {filteredStudents.length === students.length
                    ? `${students.length} student records`
                    : `${filteredStudents.length} of ${students.length} student records`}
                </p>
              </div>
              <span className="student-list-caption">Select a student to open their profile</span>
            </div>

            <div className="student-filter-row">
              <label>
                <span>Destination</span>
                <select
                  aria-label="Filter by destination"
                  onChange={(event) => setDestinationFilter(event.target.value)}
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
                  onChange={(event) => setStatusFilter(event.target.value)}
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
                  onClick={() => {
                    setDestinationFilter('')
                    setStatusFilter('')
                    onSearchQueryChange('')
                  }}
                  type="button"
                >
                  Clear filters
                </button>
              )}
            </div>

            <StudentTable
              onSelectStudent={setSelectedStudentId}
              students={filteredStudents}
            />
            <div className="student-table-footnote">
              Sample profiles <span>·</span> Registration dates shown in local demo data
            </div>
          </section>
        </>
      )}

      {isFormOpen && (
        <StudentRegistrationForm
          initialValues={
            editingStudentId
              ? (() => {
                  const student = students.find((record) => record.id === editingStudentId)
                  return student ? getFormValues(student) : undefined
                })()
              : undefined
          }
          isEditing={editingStudentId !== null}
          onCancel={() => setIsFormOpen(false)}
          onSave={handleSaveStudent}
        />
      )}

      <footer className="student-page-footer">
        <span>Pak Euro Links Management System</span>
        <span>Internal use only <span>·</span> Demo environment</span>
      </footer>

    </div>
  )
}

export default StudentManagement
