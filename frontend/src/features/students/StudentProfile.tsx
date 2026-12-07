import { formatDate, getInitials } from './studentData'
import { formatSystemDateTime } from '../settings/systemSettingsData'
import type { Student } from './types'
import { APPLICATION_STORAGE_KEY, isApplicationRecord, sampleApplications } from '../applications/applicationData'
import { DOCUMENT_STORAGE_KEY, isDocumentRecord, sampleDocuments } from '../documents/documentData'
import { TASK_STORAGE_KEY, isTaskStore, sampleTaskStore } from '../tasks/taskData'
import { LEAD_STORAGE_KEY, isLeadRecord, sampleLeads } from '../leads/leadData'

type StudentProfileProps = {
  student: Student
  onBack: () => void
  onEdit: () => void
  onDelete: () => void
}

function formatActivityDate(value: string) {
  return formatSystemDateTime(value)
}

function StudentProfile({ student, onBack, onEdit, onDelete }: StudentProfileProps) {
  function readStoredArray<T>(key: string, fallback: T[], validator: (value: unknown) => value is T) {
    try {
      const serialized = window.localStorage.getItem(key)
      if (serialized === null) return fallback
      const parsed: unknown = JSON.parse(serialized)
      return Array.isArray(parsed) && parsed.every(validator) ? parsed : fallback
    } catch {
      return fallback
    }
  }

  const applications = readStoredArray(
    APPLICATION_STORAGE_KEY,
    sampleApplications,
    isApplicationRecord,
  ).filter((application) => application.studentId === student.id)
  const documents = readStoredArray(
    DOCUMENT_STORAGE_KEY,
    sampleDocuments,
    isDocumentRecord,
  ).filter((document) => document.studentId === student.id)
  let taskStore = sampleTaskStore
  try {
    const serialized = window.localStorage.getItem(TASK_STORAGE_KEY)
    if (serialized !== null) {
      const parsed: unknown = JSON.parse(serialized)
      if (isTaskStore(parsed)) taskStore = parsed
    }
  } catch {
    taskStore = sampleTaskStore
  }
  const tasks = taskStore.tasks.filter((task) => task.studentId === student.id)
  const followUps = taskStore.followUps.filter((followUp) => followUp.studentId === student.id)
  const lead = readStoredArray(LEAD_STORAGE_KEY, sampleLeads, isLeadRecord).find(
    (record) =>
      record.id === student.originatingLeadId ||
      record.conversion?.studentId === student.id,
  )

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
          <button className="student-secondary-button" onClick={onEdit} type="button">
            Edit profile
          </button>
          <button className="student-delete-button" onClick={onDelete} type="button">
            Delete student
          </button>
          <span className={`student-status-pill student-status-${student.status.toLowerCase().replaceAll(' ', '-')}`}>
            <span />
            {student.status}
          </span>
        </div>
      </header>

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
            <span className="student-assignee-avatar">{getInitials(student.assignedEmployee)}</span>
            <div>
              <strong>{student.assignedEmployee}</strong>
              <small>Student advisor</small>
            </div>
          </div>
          <div className="student-registration-line">
            <span>Registration date</span>
            <strong>{formatDate(student.registrationDate)}</strong>
          </div>
        </section>

        <section className="student-profile-card student-profile-applications">
          <div className="student-card-heading">
            <h2>Application overview</h2>
            <span>{applications.length} {applications.length === 1 ? 'APPLICATION' : 'APPLICATIONS'}</span>
          </div>
          {applications.length ? (
            <div className="student-profile-app-list">
              {applications.map((application) => (
                <article className="student-profile-app-item" key={application.id}>
                  <div className="student-app-document" aria-hidden="true">▤</div>
                  <div className="student-app-main">
                    <strong>{application.university}</strong>
                    <span>{application.program}</span>
                  </div>
                  <div className="student-app-meta">
                    <span>{application.id}</span>
                    <small>Updated {formatDate(application.updatedAt.slice(0, 10))}</small>
                  </div>
                  <span className="student-application-status">{application.status}</span>
                </article>
              ))}
            </div>
          ) : (
            <div className="student-profile-empty">
              No applications are recorded for this sample student yet.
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
            <h2>Documents &amp; tasks</h2>
            <span>{documents.length} DOCUMENTS · {tasks.length} TASKS</span>
          </div>
          <dl className="student-detail-grid">
            <div>
              <dt>Documents</dt>
              <dd>{documents.map((document) => document.category).join(', ') || 'No documents uploaded'}</dd>
            </div>
            <div>
              <dt>Tasks</dt>
              <dd>{tasks.map((task) => `${task.title} (${task.status})`).join(', ') || 'No tasks assigned'}</dd>
            </div>
            <div className="student-detail-wide">
              <dt>Follow-up history</dt>
              <dd>
                {followUps.length
                  ? `${followUps.length} interaction${followUps.length === 1 ? '' : 's'} · ${followUps[followUps.length - 1]?.notes || ''}`
                  : 'No follow-ups recorded'}
              </dd>
            </div>
          </dl>
        </section>

        {lead && (
          <section className="student-profile-card">
            <div className="student-card-heading">
              <h2>Originating enquiry</h2>
              <span>CONVERSION RECORD</span>
            </div>
            <dl className="student-detail-grid">
              <div><dt>Lead ID</dt><dd>{lead.id}</dd></div>
              <div><dt>Lead name</dt><dd>{lead.fullName}</dd></div>
              {lead.conversion && (
                <>
                  <div><dt>Converted by</dt><dd>{lead.conversion.convertedBy}</dd></div>
                  <div><dt>Converted on</dt><dd>{formatDate(lead.conversion.convertedAt.slice(0, 10))}</dd></div>
                </>
              )}
            </dl>
          </section>
        )}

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
                    <time>{formatActivityDate(activity.occurredAt)}</time>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="student-profile-note student-profile-note-empty">
              No activity has been recorded yet.
            </p>
          )}
        </section>
      </div>
    </section>
  )
}

export default StudentProfile
