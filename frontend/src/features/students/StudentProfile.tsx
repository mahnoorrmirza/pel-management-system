import { useState } from 'react'
import { apiClient } from '../../api/apiClient'
import { useWorkspaceSettings } from '../../settings/WorkspaceSettingsContext'
import { formatFileSize, getInitials } from './studentPresentation'
import type { Student } from './types'

type StudentProfileProps = {
  student: Student
  isLoadingDetail?: boolean
  onBack: () => void
  onEdit?: () => void
}

function StudentProfile({
  student,
  isLoadingDetail = false,
  onBack,
  onEdit,
}: StudentProfileProps) {
  const { formatDate, formatDateTime, getActiveStudentFields } = useWorkspaceSettings()
  const [downloadError, setDownloadError] = useState('')
  const customFieldDefs = getActiveStudentFields()
  const customEntries = customFieldDefs
    .map((field) => ({
      field,
      value: student.customFields[field.key],
    }))
    .filter(({ value }) => value !== undefined && value !== null && value !== '')

  async function handleDownloadDocument(docId: string) {
    setDownloadError('')
    try {
      const { blob, filename } = await apiClient.downloadDocument(docId)
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = filename
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Could not download document.')
    }
  }

  return (
    <section aria-labelledby="student-profile-title" className="student-profile">
      <button className="student-back-button" onClick={onBack} type="button">
        <span aria-hidden="true">←</span> Back to students
      </button>

      <header className="student-profile-heading">
        <div className="student-profile-identity">
          <span className="student-profile-avatar">{getInitials(student.fullName)}</span>
          <div>
            <p className="student-eyebrow">STUDENT PROFILE</p>
            <h1 id="student-profile-title">{student.fullName}</h1>
            <span className="student-profile-id">{student.id}</span>
          </div>
        </div>
        <div className="student-profile-actions">
          {onEdit && (
            <button className="student-secondary-button" onClick={onEdit} type="button">
              Edit profile
            </button>
          )}
          <span className={`student-status-pill student-status-${student.status.toLowerCase().replaceAll(' ', '-')}`}>
            <span />
            {student.status}
          </span>
        </div>
      </header>

      {downloadError && (
        <div className="student-storage-message" role="alert">
          {downloadError}
        </div>
      )}

      {isLoadingDetail && (
        <div className="student-request-state" role="status">
          Loading related applications, documents, tasks, and activity…
        </div>
      )}

      <div className="student-profile-grid">
        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Personal information</h2>
            <span>CONTACT &amp; DETAILS</span>
          </div>
          <dl className="student-detail-grid">
            <div><dt>Email address</dt><dd>{student.email}</dd></div>
            <div><dt>Phone number</dt><dd>{student.phone}</dd></div>
            <div><dt>Date of birth</dt><dd>{formatDate(student.dateOfBirth)}</dd></div>
            <div><dt>City</dt><dd>{student.city}</dd></div>
          </dl>
        </section>

        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Academic background</h2>
            <span>EDUCATION</span>
          </div>
          <dl className="student-detail-grid">
            <div><dt>Education level</dt><dd>{student.educationLevel}</dd></div>
            <div><dt>Academic result</dt><dd>{student.academicScore}</dd></div>
            <div className="student-detail-wide">
              <dt>Previous qualification</dt>
              <dd>{student.previousQualification}</dd>
            </div>
          </dl>
        </section>

        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Study preferences</h2>
            <span>INTENDED STUDY</span>
          </div>
          <dl className="student-detail-grid">
            <div><dt>Destination</dt><dd>{student.intendedDestination}</dd></div>
            <div><dt>Intended degree</dt><dd>{student.intendedDegree}</dd></div>
            <div className="student-detail-wide">
              <dt>Preferred subject</dt><dd>{student.preferredSubject}</dd>
            </div>
          </dl>
        </section>

        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Assigned employee</h2>
            <span>OWNERSHIP</span>
          </div>
          <div className="student-assignee">
            <span className="student-assignee-avatar">
              {student.assignedEmployee ? getInitials(student.assignedEmployee) : '—'}
            </span>
            <div>
              <strong>{student.assignedEmployee || 'Unassigned'}</strong>
              <small>Student advisor</small>
            </div>
          </div>
          <div className="student-registration-line">
            <span>Registration date</span>
            <strong>{formatDate(student.registrationDate)}</strong>
          </div>
        </section>

        {customFieldDefs.length > 0 && (
          <section className="student-profile-card student-profile-applications">
            <div className="student-card-heading">
              <h2>Custom student fields</h2>
              <span>{customEntries.length} FILLED</span>
            </div>
            {customEntries.length === 0 ? (
              <div className="student-profile-empty">
                No custom field values have been recorded for this student yet.
              </div>
            ) : (
              <dl className="student-detail-grid">
                {customEntries.map(({ field, value }) => (
                  <div key={field.key}>
                    <dt>{field.label}</dt>
                    <dd>
                      {Array.isArray(value)
                        ? value.join(', ')
                        : typeof value === 'boolean'
                          ? value
                            ? 'Yes'
                            : 'No'
                          : field.fieldType === 'DATE' && typeof value === 'string'
                            ? formatDate(value)
                            : String(value)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        )}

        <section className="student-profile-card student-profile-applications">
          <div className="student-card-heading">
            <h2>Applications</h2>
            <span>{student.applications.length} RECORDS</span>
          </div>
          {student.applications.length === 0 ? (
            <div className="student-profile-empty">
              No applications have been created for this student yet.
            </div>
          ) : (
            <div className="pel-table-wrap">
              <table className="pel-data-table">
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>University &amp; Program</th>
                    <th>Intake</th>
                    <th>Status</th>
                    <th>Visa</th>
                    <th>Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {student.applications.map((app) => (
                    <tr key={app.reference}>
                      <td><code>{app.reference}</code></td>
                      <td>
                        <strong>{app.institution}</strong>
                        <small>{app.program}{app.country ? ` · ${app.country}` : ''}</small>
                      </td>
                      <td>{app.intake || '—'}</td>
                      <td><span className="pel-status-badge">{app.status}</span></td>
                      <td>{app.visaStatus ? app.visaStatus.replaceAll('_', ' ') : '—'}</td>
                      <td>{formatDate(app.updatedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Notes</h2>
            <span>ADVISOR CONTEXT</span>
          </div>
          <p className={`student-profile-note${student.notes ? '' : ' student-profile-note-empty'}`}>
            {student.notes || 'No notes have been added to this student profile.'}
          </p>
        </section>

        <section className="student-profile-card student-profile-applications">
          <div className="student-card-heading">
            <h2>Documents</h2>
            <span>{student.documents.length} FILES</span>
          </div>
          {student.documents.length === 0 ? (
            <div className="student-profile-empty">
              No documents have been uploaded for this student yet.
            </div>
          ) : (
            <div className="pel-table-wrap">
              <table className="pel-data-table">
                <thead>
                  <tr>
                    <th>File</th>
                    <th>Category</th>
                    <th>Size</th>
                    <th>Status</th>
                    <th>Uploaded</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {student.documents.map((doc) => (
                    <tr key={doc.id}>
                      <td><strong>{doc.originalName}</strong></td>
                      <td>{doc.category}</td>
                      <td>{formatFileSize(doc.sizeBytes)}</td>
                      <td>{doc.status.replaceAll('_', ' ')}</td>
                      <td>{formatDate(doc.createdAt)}</td>
                      <td>
                        <button
                          className="pel-link-btn"
                          onClick={() => void handleDownloadDocument(doc.id)}
                          type="button"
                        >
                          Download
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="student-profile-card student-profile-applications">
          <div className="student-card-heading">
            <h2>Tasks &amp; follow-ups</h2>
            <span>{student.tasks.length} TASKS</span>
          </div>
          {student.tasks.length === 0 ? (
            <div className="student-profile-empty">
              No tasks are linked to this student yet.
            </div>
          ) : (
            <div className="pel-table-wrap">
              <table className="pel-data-table">
                <thead>
                  <tr>
                    <th>Task</th>
                    <th>Priority</th>
                    <th>Due</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {student.tasks.map((task) => (
                    <tr key={task.id}>
                      <td>
                        <strong>{task.title}</strong>
                        <small>{task.category}</small>
                      </td>
                      <td>{task.priority}</td>
                      <td>{formatDate(task.dueAt)}</td>
                      <td>{task.status.replaceAll('_', ' ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Activity history</h2>
            <span>{student.activity.length} UPDATES</span>
          </div>
          {student.activity.length ? (
            <ol className="student-activity-timeline">
              {student.activity.map((activity) => (
                <li key={activity.id}>
                  <span className="student-timeline-dot" />
                  <div>
                    <p><strong>{activity.actor}</strong> {activity.description}</p>
                    <time>{formatDateTime(activity.occurredAt)}</time>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="student-profile-note student-profile-note-empty">
              No activity recorded for this student yet.
            </p>
          )}
        </section>
      </div>
    </section>
  )
}

export default StudentProfile
