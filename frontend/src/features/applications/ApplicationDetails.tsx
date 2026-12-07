import { useState, type FormEvent } from 'react'
import { formatDate, getInitials } from '../students/studentData'
import type { Student } from '../students/types'
import { getApplicationStatuses, isApplicationStatus } from './applicationData'
import { formatSystemDateTime } from '../settings/systemSettingsData'
import type { ApplicationRecord, ApplicationStatus } from './types'

type ApplicationDetailsProps = {
  application: ApplicationRecord
  student?: Student
  onBack: () => void
  onChangeStatus: (status: ApplicationStatus) => void
  onAddUpdate: (text: string) => void
  onEdit: () => void
  onDelete: () => void
}

function formatApplicationDateTime(value: string) {
  return formatSystemDateTime(value)
}

function ApplicationDetails({
  application,
  student,
  onBack,
  onChangeStatus,
  onAddUpdate,
  onEdit,
  onDelete,
}: ApplicationDetailsProps) {
  const [updateText, setUpdateText] = useState('')
  const applicationStatuses = getApplicationStatuses()

  function handleAddUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = updateText.trim()
    if (!text) return
    onAddUpdate(text)
    setUpdateText('')
  }

  return (
    <section
      aria-labelledby="application-details-title"
      className="application-details"
    >
      <button className="student-back-button" onClick={onBack} type="button">
        <span aria-hidden="true">←</span> Back to applications
      </button>

      <header className="student-profile-heading application-details-heading">
        <div className="student-profile-identity">
          <span className="student-profile-avatar application-profile-avatar">
            {getInitials(application.studentName)}
          </span>
          <div>
            <p className="student-eyebrow">APPLICATION RECORD</p>
            <h1 id="application-details-title">{application.university}</h1>
            <span className="student-profile-id">{application.id}</span>
          </div>
        </div>
        <label className="application-details-status">
          <span>Current status</span>
          <select
            aria-label={`Application status for ${application.id}`}
            className={`application-status-select application-status-${application.status.toLowerCase().replaceAll(' ', '-')}`}
            onChange={(event) => {
              if (isApplicationStatus(event.target.value)) {
                onChangeStatus(event.target.value)
              }
            }}
            value={application.status}
          >
            {applicationStatuses.map((status) => (
              <option key={status}>{status}</option>
            ))}
          </select>
        </label>
        <div className="application-details-actions">
          <button className="student-secondary-button" onClick={onEdit} type="button">
            Edit application
          </button>
          <button className="student-delete-button" onClick={onDelete} type="button">
            Delete application
          </button>
        </div>
      </header>

      <div className="application-detail-grid">
        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Student information</h2>
            <span>STUDENT RECORD</span>
          </div>
          <dl className="student-detail-grid">
            <div><dt>Full name</dt><dd>{student?.fullName ?? application.studentName}</dd></div>
            <div><dt>Student ID</dt><dd>{application.studentId}</dd></div>
            <div><dt>Email address</dt><dd>{student?.email ?? '—'}</dd></div>
            <div><dt>Phone number</dt><dd>{student?.phone ?? '—'}</dd></div>
            <div><dt>City</dt><dd>{student?.city ?? '—'}</dd></div>
            <div><dt>Student destination</dt><dd>{student?.intendedDestination ?? application.country}</dd></div>
          </dl>
        </section>

        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>University &amp; program</h2>
            <span>STUDY PLAN</span>
          </div>
          <dl className="student-detail-grid">
            <div><dt>Country</dt><dd>{application.country}</dd></div>
            <div><dt>University</dt><dd>{application.university}</dd></div>
            <div><dt>Degree / program</dt><dd>{application.program}</dd></div>
            <div><dt>Intake</dt><dd>{application.intake}</dd></div>
            <div><dt>Submission date</dt><dd>{application.submissionDate ? formatDate(application.submissionDate) : 'Not submitted'}</dd></div>
            <div><dt>Last updated</dt><dd>{formatApplicationDateTime(application.updatedAt)}</dd></div>
          </dl>
        </section>

        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Assigned employee</h2>
            <span>OWNERSHIP</span>
          </div>
          <div className="student-assignee">
            <span className="student-assignee-avatar">
              {getInitials(application.assignedEmployee)}
            </span>
            <div>
              <strong>{application.assignedEmployee}</strong>
              <small>Application advisor</small>
            </div>
          </div>
          <div className="student-registration-line">
            <span>Application created</span>
            <strong>{formatApplicationDateTime(application.createdAt)}</strong>
          </div>
        </section>

        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Important deadlines</h2>
            <span>{application.deadlines.length} DATES</span>
          </div>
          {application.deadlines.length ? (
            <ul className="application-deadline-list">
              {application.deadlines.map((deadline) => (
                <li key={deadline.id}>
                  <span>{deadline.label}</span>
                  <strong>{formatDate(deadline.date)}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p className="student-profile-note student-profile-note-empty">
              No deadlines have been added to this application.
            </p>
          )}
        </section>

        <section className="student-profile-card application-history-card">
          <div className="student-card-heading">
            <h2>Status history</h2>
            <span>{application.statusHistory.length} CHANGES</span>
          </div>
          {application.statusHistory.length ? (
            <ol className="student-activity-timeline">
              {application.statusHistory.map((entry) => (
                <li key={entry.id}>
                  <span className="student-timeline-dot" />
                  <div>
                    <p>
                      <strong>{entry.status}</strong> · {entry.note}
                    </p>
                    <time>
                      {formatApplicationDateTime(entry.changedAt)} · {entry.changedBy}
                    </time>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="student-profile-note student-profile-note-empty">
              No status changes have been recorded.
            </p>
          )}
        </section>

        <section className="student-profile-card application-notes-card">
          <div className="student-card-heading">
            <h2>Application notes</h2>
            <span>ADVISOR CONTEXT</span>
          </div>
          <p className={`student-profile-note${application.notes ? '' : ' student-profile-note-empty'}`}>
            {application.notes || 'No initial notes have been added.'}
          </p>
          <form className="application-update-form" onSubmit={handleAddUpdate}>
            <label className="form-field">
              <span>Add an update</span>
              <textarea
                aria-label="Application update note"
                onChange={(event) => setUpdateText(event.target.value)}
                placeholder="Record a call, document update or next step..."
                required
                rows={3}
                value={updateText}
              />
            </label>
            <button className="student-secondary-button" type="submit">
              Add update
            </button>
          </form>
          {application.updates.length > 0 && (
            <ol className="student-activity-timeline application-updates">
              {application.updates.map((update) => (
                <li key={update.id}>
                  <span className="student-timeline-dot" />
                  <div>
                    <p><strong>{update.createdBy}</strong> {update.text}</p>
                    <time>{formatApplicationDateTime(update.createdAt)}</time>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </section>
  )
}

export default ApplicationDetails
