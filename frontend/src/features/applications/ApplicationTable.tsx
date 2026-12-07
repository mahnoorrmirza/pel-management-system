import { formatDate, getInitials } from '../students/studentData'
import { getApplicationStatuses, isApplicationStatus } from './applicationData'
import type { ApplicationRecord, ApplicationStatus } from './types'

type ApplicationTableProps = {
  applications: ApplicationRecord[]
  onSelectApplication: (id: string) => void
  onChangeStatus: (id: string, status: ApplicationStatus) => void
}

function ApplicationTable({
  applications,
  onSelectApplication,
  onChangeStatus,
}: ApplicationTableProps) {
  const applicationStatuses = getApplicationStatuses()

  if (applications.length === 0) {
    return (
      <div className="student-empty-state">
        <span className="student-empty-icon" aria-hidden="true">⌕</span>
        <strong>No applications match these filters</strong>
        <p>Try a different search or clear one of the selected filters.</p>
      </div>
    )
  }

  return (
    <div className="application-table-scroll">
      <table className="application-table">
        <thead>
          <tr>
            <th scope="col">APPLICATION</th>
            <th scope="col">STUDENT</th>
            <th scope="col">COUNTRY / UNIVERSITY</th>
            <th scope="col">PROGRAM / INTAKE</th>
            <th scope="col">ASSIGNED TO</th>
            <th scope="col">SUBMITTED</th>
            <th scope="col">STATUS</th>
            <th scope="col"><span className="sr-only">Open application</span></th>
          </tr>
        </thead>
        <tbody>
          {applications.map((application) => (
            <tr key={application.id}>
              <td>
                <button
                  aria-label={`Open application ${application.id}`}
                  className="student-name-link application-id-link"
                  onClick={() => onSelectApplication(application.id)}
                  type="button"
                >
                  {application.id}
                </button>
              </td>
              <td>
                <div className="student-table-person">
                  <span className="student-row-avatar">{getInitials(application.studentName)}</span>
                  <span>
                    <button
                      className="student-name-link"
                      onClick={() => onSelectApplication(application.id)}
                      type="button"
                    >
                      {application.studentName}
                    </button>
                    <small>{application.studentId}</small>
                  </span>
                </div>
              </td>
              <td>
                <span className="application-primary-cell">
                  <strong>{application.country}</strong>
                  <small>{application.university}</small>
                </span>
              </td>
              <td>
                <span className="application-primary-cell">
                  <strong>{application.program}</strong>
                  <small>{application.intake}</small>
                </span>
              </td>
              <td>{application.assignedEmployee}</td>
              <td>{application.submissionDate ? formatDate(application.submissionDate) : 'Not submitted'}</td>
              <td>
                <label className="sr-only" htmlFor={`application-status-${application.id}`}>
                  Change status for {application.id}
                </label>
                <select
                  className={`application-status-select application-status-${application.status.toLowerCase().replaceAll(' ', '-')}`}
                  id={`application-status-${application.id}`}
                  onChange={(event) => {
                    if (isApplicationStatus(event.target.value)) {
                      onChangeStatus(application.id, event.target.value)
                    }
                  }}
                  value={application.status}
                >
                  {applicationStatuses.map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </select>
              </td>
              <td>
                <button
                  aria-label={`View details for ${application.id}`}
                  className="student-row-open"
                  onClick={() => onSelectApplication(application.id)}
                  type="button"
                >
                  →
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default ApplicationTable
