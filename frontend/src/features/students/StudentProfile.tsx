import { formatDate, getInitials } from './studentPresentation'
import { formatSystemDateTime } from '../settings/systemSettingsData'
import type { Student } from './types'

type StudentProfileProps = {
  student: Student
  onBack: () => void
  onEdit?: () => void
}

function formatActivityDate(value: string) {
  return formatSystemDateTime(value)
}

function StudentProfile({ student, onBack, onEdit }: StudentProfileProps) {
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
          <button
            className="student-delete-button"
            disabled
            title="Student deletion is not available because the backend has no delete endpoint."
            type="button"
          >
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
            <span>NOT CONNECTED</span>
          </div>
          <div className="student-profile-empty">
            Application records are not connected to the student API.
          </div>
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
            <span>NOT CONNECTED</span>
          </div>
          <dl className="student-detail-grid">
            <div>
              <dt>Documents</dt>
              <dd>Document records are not connected.</dd>
            </div>
            <div>
              <dt>Tasks</dt>
              <dd>Task records are not connected.</dd>
            </div>
            <div className="student-detail-wide">
              <dt>Follow-up history</dt>
              <dd>Follow-up records are not connected.</dd>
            </div>
          </dl>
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
                    <time>{formatActivityDate(activity.occurredAt)}</time>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="student-profile-note student-profile-note-empty">
              Student activity history is not connected.
            </p>
          )}
        </section>
      </div>
    </section>
  )
}

export default StudentProfile
