import { useMemo, useState } from 'react'
import ApplicationDetails from './ApplicationDetails'
import ApplicationForm from './ApplicationForm'
import ApplicationTable from './ApplicationTable'
import {
  getApplicationCountries,
  getApplicationStatuses,
  APPLICATION_STORAGE_KEY,
  createApplicationId,
  getApplicationLocalDate,
  isApplicationRecord,
  sampleApplications,
} from './applicationData'
import type {
  ApplicationFormValues,
  ApplicationRecord,
  ApplicationStatus,
} from './types'
import {
  isStudentRecord,
  sampleStudents,
  STUDENT_STORAGE_KEY,
} from '../students/studentData'
import type { Student } from '../students/types'
import { dispatchDemoDataUpdated } from '../settings/systemSettingsData'
import './Applications.css'

type ApplicationManagementProps = {
  searchQuery: string
  onSearchQueryChange: (value: string) => void
  recordToOpen?: { id: string; token: number } | null
}

type ApplicationLoadResult = {
  applications: ApplicationRecord[]
  students: Student[]
  error: string | null
}

type SortOrder = 'newest' | 'oldest'

const demoEmployee = 'Amina Rahman'

const submittedStatuses: ApplicationStatus[] = [
  'Submitted',
  'Under Review',
  'Conditional Offer',
  'Unconditional Offer',
  'Rejected',
  'Withdrawn',
]

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Unknown browser storage error.'
}

function loadDemoData(): ApplicationLoadResult {
  let students = sampleStudents
  let error: string | null = null

  try {
    const storedStudents = window.localStorage.getItem(STUDENT_STORAGE_KEY)
    if (storedStudents !== null) {
      const parsedStudents: unknown = JSON.parse(storedStudents)
      if (Array.isArray(parsedStudents) && parsedStudents.every(isStudentRecord)) {
        students = parsedStudents
      } else {
        error = 'Saved student records are invalid. Included sample students are shown instead.'
      }
    }
  } catch (caught) {
    error =
      caught instanceof SyntaxError
        ? 'Saved student records contain invalid JSON. Included sample students are shown instead.'
        : 'Browser storage is unavailable. Student selection uses included sample records.'
  }

  try {
    const storedApplications = window.localStorage.getItem(APPLICATION_STORAGE_KEY)
    if (storedApplications === null) {
      window.localStorage.setItem(
        APPLICATION_STORAGE_KEY,
        JSON.stringify(sampleApplications),
      )
      return { applications: sampleApplications, students, error }
    }

    const parsedApplications: unknown = JSON.parse(storedApplications)
    if (
      !Array.isArray(parsedApplications) ||
      !parsedApplications.every(isApplicationRecord)
    ) {
      return {
        applications: sampleApplications,
        students,
        error: 'Saved applications are invalid. Included sample records are shown instead.',
      }
    }

    return { applications: parsedApplications, students, error }
  } catch (caught) {
    const storageError =
      caught instanceof SyntaxError
        ? 'Saved applications contain invalid JSON. Included sample records are shown instead.'
        : 'Browser storage is unavailable. Application changes may not survive a refresh.'
    return {
      applications: sampleApplications,
      students,
      error: error ? `${error} ${storageError}` : storageError,
    }
  }
}

function ApplicationManagement({
  searchQuery,
  onSearchQueryChange,
  recordToOpen,
}: ApplicationManagementProps) {
  const [loaded] = useState(loadDemoData)
  const [applications, setApplications] = useState(loaded.applications)
  const [students] = useState(loaded.students)
  const [storageError, setStorageError] = useState(loaded.error)
  const [statusFilter, setStatusFilter] = useState('')
  const [countryFilter, setCountryFilter] = useState('')
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest')
  const [selectedApplicationId, setSelectedApplicationId] = useState<string | null>(
    recordToOpen?.id ?? null,
  )
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingApplicationId, setEditingApplicationId] = useState<string | null>(null)
  const [confirmation, setConfirmation] = useState('')
  const applicationStatuses = getApplicationStatuses()
  const applicationCountries = getApplicationCountries()

  const filteredApplications = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    const filtered = applications.filter((application) => {
      const matchesSearch =
        !query ||
        [
          application.id,
          application.studentName,
          application.studentId,
          application.country,
          application.university,
          application.program,
          application.intake,
          application.assignedEmployee,
          application.status,
        ]
          .join(' ')
          .toLowerCase()
          .includes(query)
      const matchesStatus = !statusFilter || application.status === statusFilter
      const matchesCountry = !countryFilter || application.country === countryFilter
      return matchesSearch && matchesStatus && matchesCountry
    })

    return filtered.sort((first, second) => {
      const firstDate = first.submissionDate || first.createdAt.slice(0, 10)
      const secondDate = second.submissionDate || second.createdAt.slice(0, 10)
      return sortOrder === 'newest'
        ? secondDate.localeCompare(firstDate)
        : firstDate.localeCompare(secondDate)
    })
  }, [applications, countryFilter, searchQuery, sortOrder, statusFilter])

  const selectedApplication = applications.find(
    (application) => application.id === selectedApplicationId,
  )

  function persistApplications(updatedApplications: ApplicationRecord[]) {
    setApplications(updatedApplications)
    try {
      window.localStorage.setItem(
        APPLICATION_STORAGE_KEY,
        JSON.stringify(updatedApplications),
      )
      dispatchDemoDataUpdated()
      setStorageError(null)
    } catch (error) {
      setStorageError(
        `Changes are active for this session, but browser storage could not save them: ${getErrorMessage(error)}`,
      )
    }
  }

  function handleCreateApplication(values: ApplicationFormValues) {
    const student = students.find((record) => record.id === values.studentId)
    if (!student) {
      setStorageError('Select an existing student before saving the application.')
      return
    }

    const now = new Date().toISOString()
    const applicationId = createApplicationId(applications)
    const deadlines = [
      ['Application deadline', values.applicationDeadline],
      ['Document deadline', values.documentDeadline],
      ['Tuition deposit deadline', values.depositDeadline],
    ]
      .filter(([, date]) => Boolean(date))
      .map(([label, date], index) => ({
        id: `${applicationId}-deadline-${index + 1}`,
        label,
        date,
      }))
    const submissionDate =
      values.submissionDate ||
      (submittedStatuses.includes(values.status) ? getApplicationLocalDate() : '')
    const application: ApplicationRecord = {
      id: applicationId,
      studentId: student.id,
      studentName: student.fullName,
      country: values.country,
      university: values.university.trim(),
      program: values.program.trim(),
      intake: values.intake.trim(),
      assignedEmployee: values.assignedEmployee,
      submissionDate,
      status: values.status,
      notes: values.notes.trim(),
      deadlines,
      statusHistory: [
        {
          id: `${applicationId}-status-1`,
          status: values.status,
          changedAt: now,
          changedBy: demoEmployee,
          note: `Application created with status ${values.status}.`,
        },
      ],
      updates: [],
      createdAt: now,
      updatedAt: now,
    }

    persistApplications([application, ...applications])
    setIsFormOpen(false)
    setConfirmation(`${applicationId} added successfully.`)
  }

  function updateApplication(
    applicationId: string,
    update: (application: ApplicationRecord) => ApplicationRecord,
  ) {
    persistApplications(
      applications.map((application) =>
        application.id === applicationId ? update(application) : application,
      ),
    )
  }

  function handleStatusChange(applicationId: string, status: ApplicationStatus) {
    const application = applications.find((record) => record.id === applicationId)
    if (!application || application.status === status) return

    const now = new Date().toISOString()
    updateApplication(applicationId, (current) => ({
      ...current,
      status,
      submissionDate:
        current.submissionDate ||
        (submittedStatuses.includes(status) ? getApplicationLocalDate() : ''),
      updatedAt: now,
      statusHistory: [
        {
          id: `${applicationId}-${Date.now()}-status`,
          status,
          changedAt: now,
          changedBy: demoEmployee,
          note: `Status changed from ${current.status} to ${status}.`,
        },
        ...current.statusHistory,
      ],
    }))
    setConfirmation(`${applicationId} status updated to ${status}.`)
  }

  function handleAddUpdate(applicationId: string, text: string) {
    const now = new Date().toISOString()
    updateApplication(applicationId, (current) => ({
      ...current,
      updatedAt: now,
      updates: [
        {
          id: `${applicationId}-${Date.now()}-update`,
          text,
          createdAt: now,
          createdBy: demoEmployee,
        },
        ...current.updates,
      ],
    }))
    setConfirmation(`Update added to ${applicationId}.`)
  }

  function toApplicationFormValues(application: ApplicationRecord): ApplicationFormValues {
    return {
      studentId: application.studentId,
      country: application.country,
      university: application.university,
      program: application.program,
      intake: application.intake,
      assignedEmployee: application.assignedEmployee,
      submissionDate: application.submissionDate,
      status: application.status,
      notes: application.notes,
      applicationDeadline:
        application.deadlines.find((deadline) => deadline.label === 'Application deadline')?.date ?? '',
      documentDeadline:
        application.deadlines.find((deadline) => deadline.label === 'Document deadline')?.date ?? '',
      depositDeadline:
        application.deadlines.find((deadline) => deadline.label === 'Tuition deposit deadline')?.date ?? '',
    }
  }

  function handleUpdateApplication(values: ApplicationFormValues) {
    if (!editingApplicationId) return
    const student = students.find((record) => record.id === values.studentId)
    if (!student) {
      setStorageError('Select an existing student before saving the application.')
      return
    }
    const now = new Date().toISOString()
    const deadlines = [
      ['Application deadline', values.applicationDeadline],
      ['Document deadline', values.documentDeadline],
      ['Tuition deposit deadline', values.depositDeadline],
    ]
      .filter(([, date]) => Boolean(date))
      .map(([label, date], index) => ({
        id: `${editingApplicationId}-deadline-${index + 1}`,
        label,
        date,
      }))
    persistApplications(
      applications.map((application) =>
        application.id === editingApplicationId
          ? {
              ...application,
              studentId: student.id,
              studentName: student.fullName,
              country: values.country,
              university: values.university.trim(),
              program: values.program.trim(),
              intake: values.intake.trim(),
              assignedEmployee: values.assignedEmployee,
              submissionDate: values.submissionDate,
              status: values.status,
              notes: values.notes.trim(),
              deadlines,
              updatedAt: now,
            }
          : application,
      ),
    )
    setEditingApplicationId(null)
    setIsFormOpen(false)
    setConfirmation(`${editingApplicationId} updated successfully.`)
  }

  function handleDeleteApplication(application: ApplicationRecord) {
    if (
      !window.confirm(
        `Delete ${application.id} for ${application.studentName}? This cannot be undone.`,
      )
    ) return
    persistApplications(
      applications.filter((record) => record.id !== application.id),
    )
    setSelectedApplicationId(null)
    setConfirmation(`${application.id} was deleted.`)
  }

  const activeFilters = Boolean(searchQuery || statusFilter || countryFilter)
  const currentStudent = selectedApplication
    ? students.find((student) => student.id === selectedApplication.studentId)
    : undefined

  return (
    <div className="student-page application-page">
      <div className="student-demo-notice">
        <span className="student-demo-dot" />
        <span>
          <strong>Frontend demo data</strong>
          <span className="student-notice-divider">·</span>
          Applications and updates are fictional records stored in this browser.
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

      {selectedApplication ? (
        <ApplicationDetails
          application={selectedApplication}
          onAddUpdate={(text) => handleAddUpdate(selectedApplication.id, text)}
          onBack={() => setSelectedApplicationId(null)}
          onChangeStatus={(status) =>
            handleStatusChange(selectedApplication.id, status)
          }
          onEdit={() => {
            setEditingApplicationId(selectedApplication.id)
            setIsFormOpen(true)
          }}
          onDelete={() => handleDeleteApplication(selectedApplication)}
          student={currentStudent}
        />
      ) : (
        <>
          <header className="student-page-heading">
            <div>
              <p className="student-eyebrow">APPLICATIONS &amp; ADMISSIONS</p>
              <h1>Applications</h1>
              <p>Track university applications, decisions and important deadlines.</p>
            </div>
            {students.length === 0 && (
              <span className="application-no-students">Register a student first.</span>
            )}
            <button
              className="student-primary-button"
              disabled={students.length === 0}
              onClick={() => {
                setConfirmation('')
                setEditingApplicationId(null)
                setIsFormOpen(true)
              }}
              type="button"
            >
              <span aria-hidden="true">+</span>
              Add application
            </button>
          </header>

          <div className="student-summary-row application-summary-row">
            <div className="student-summary-card">
              <span className="summary-label">Total applications</span>
              <strong>{applications.length}</strong>
              <span className="summary-caption">Fictional demo records</span>
            </div>
            <div className="student-summary-card">
              <span className="summary-label">Submitted</span>
              <strong>{applications.filter((application) => application.submissionDate).length}</strong>
              <span className="summary-caption">Applications sent to universities</span>
            </div>
            <div className="student-summary-card">
              <span className="summary-label">Under review</span>
              <strong>{applications.filter((application) => application.status === 'Under Review').length}</strong>
              <span className="summary-caption">Awaiting a university decision</span>
            </div>
            <div className="student-summary-card">
              <span className="summary-label">Offers received</span>
              <strong>
                {applications.filter((application) =>
                  application.status === 'Conditional Offer' ||
                  application.status === 'Unconditional Offer',
                ).length}
              </strong>
              <span className="summary-caption">Conditional and unconditional</span>
            </div>
          </div>

          <section aria-label="Application records" className="student-list-panel">
            <div className="student-list-heading">
              <div>
                <h2>Application register</h2>
                <p>
                  {filteredApplications.length === applications.length
                    ? `${applications.length} application records`
                    : `${filteredApplications.length} of ${applications.length} application records`}
                </p>
              </div>
              <span className="student-list-caption">
                A student may have more than one application
              </span>
            </div>

            <div className="student-filter-row application-filter-row">
              <label>
                <span>Country</span>
                <select
                  aria-label="Filter applications by country"
                  onChange={(event) => setCountryFilter(event.target.value)}
                  value={countryFilter}
                >
                  <option value="">All countries</option>
                  {applicationCountries.map((country) => (
                    <option key={country}>{country}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Application status</span>
                <select
                  aria-label="Filter applications by status"
                  onChange={(event) => setStatusFilter(event.target.value)}
                  value={statusFilter}
                >
                  <option value="">All statuses</option>
                  {applicationStatuses.map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </select>
              </label>
              <label className="student-sort-filter">
                <span>Sort by submission date</span>
                <select
                  aria-label="Sort applications by submission date"
                  onChange={(event) => {
                    if (event.target.value === 'newest' || event.target.value === 'oldest') {
                      setSortOrder(event.target.value)
                    }
                  }}
                  value={sortOrder}
                >
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                </select>
              </label>
              {activeFilters && (
                <button
                  className="student-clear-filters"
                  onClick={() => {
                    setCountryFilter('')
                    setStatusFilter('')
                    onSearchQueryChange('')
                  }}
                  type="button"
                >
                  Clear filters
                </button>
              )}
            </div>

            <ApplicationTable
              applications={filteredApplications}
              onChangeStatus={handleStatusChange}
              onSelectApplication={setSelectedApplicationId}
            />
            <div className="student-table-footnote">
              Demo applications <span>·</span> Dates are shown in local time
            </div>
          </section>
        </>
      )}

      {isFormOpen && (
        <ApplicationForm
          initialValues={
            editingApplicationId
              ? applications
                  .find((application) => application.id === editingApplicationId)
                  ? toApplicationFormValues(
                      applications.find(
                        (application) => application.id === editingApplicationId,
                      )!,
                    )
                  : undefined
              : undefined
          }
          isEditing={editingApplicationId !== null}
          onCancel={() => {
            setEditingApplicationId(null)
            setIsFormOpen(false)
          }}
          onSave={
            editingApplicationId
              ? handleUpdateApplication
              : handleCreateApplication
          }
          students={students}
        />
      )}

      <footer className="student-page-footer">
        <span>Pak Euro Links Management System</span>
        <span>Internal use only <span>·</span> Demo environment</span>
      </footer>
    </div>
  )
}

export default ApplicationManagement
