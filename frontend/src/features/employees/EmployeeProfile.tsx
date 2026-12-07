import type { ApplicationRecord } from '../applications/types'
import type { StudentDocument } from '../documents/types'
import type { Lead } from '../leads/types'
import type { Student } from '../students/types'
import type { FollowUpRecord, TaskRecord } from '../tasks/types'
import type { Employee } from './types'
import {
  formatSystemDate,
  formatSystemDateTime,
} from '../settings/systemSettingsData'

type ActivityItem = {
  id: string
  description: string
  occurredAt: string
}

type EmployeeProfileProps = {
  employee: Employee
  students: Student[]
  leads: Lead[]
  applications: ApplicationRecord[]
  documents: StudentDocument[]
  tasks: TaskRecord[]
  followUps: FollowUpRecord[]
  onBack: () => void
  onEdit: () => void
  onToggleStatus: () => void
}

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? '')
    .join('')
    .toUpperCase()
}

function formatDate(value: string) {
  return value.length === 10 ? formatSystemDate(value) : formatSystemDateTime(value)
}

function formatActivityDate(value: string) {
  return formatSystemDateTime(value)
}

function EmployeeProfile({
  employee,
  students,
  leads,
  applications,
  documents,
  tasks,
  followUps,
  onBack,
  onEdit,
  onToggleStatus,
}: EmployeeProfileProps) {
  const assignedStudents = students.filter(
    (student) => student.assignedEmployee === employee.fullName,
  )
  const assignedLeads = leads.filter(
    (lead) => lead.assignedEmployee === employee.fullName,
  )
  const assignedApplications = applications.filter(
    (application) => application.assignedEmployee === employee.fullName,
  )
  const assignedTasks = tasks.filter(
    (task) => task.assignedEmployee === employee.fullName,
  )
  const pendingTasks = assignedTasks.filter(
    (task) => task.status === 'Pending' || task.status === 'In Progress',
  )
  const completedTasks = assignedTasks.filter((task) => task.status === 'Completed')
  const activity: ActivityItem[] = []

  students.forEach((student) => {
    student.activity
      .filter((entry) => entry.actor === employee.fullName)
      .forEach((entry) =>
        activity.push({
          id: entry.id,
          description: `${student.fullName}: ${entry.description}`,
          occurredAt: entry.occurredAt,
        }),
      )
  })
  leads.forEach((lead) => {
    lead.contactHistory
      .filter((entry) => entry.employee === employee.fullName)
      .forEach((entry) =>
        activity.push({
          id: entry.id,
          description: `Contacted ${lead.fullName}: ${entry.note}`,
          occurredAt: entry.contactedAt,
        }),
      )
    if (lead.conversion?.convertedBy === employee.fullName) {
      activity.push({
        id: `${lead.id}-conversion`,
        description: `Converted ${lead.fullName} into student ${lead.conversion.studentId}.`,
        occurredAt: lead.conversion.convertedAt,
      })
    }
  })
  applications.forEach((application) => {
    application.statusHistory
      .filter((entry) => entry.changedBy === employee.fullName)
      .forEach((entry) =>
        activity.push({
          id: entry.id,
          description: `${application.id}: status changed to ${entry.status}.`,
          occurredAt: entry.changedAt,
        }),
      )
    application.updates
      .filter((entry) => entry.createdBy === employee.fullName)
      .forEach((entry) =>
        activity.push({
          id: entry.id,
          description: `${application.id}: ${entry.text}`,
          occurredAt: entry.createdAt,
        }),
      )
  })
  documents.forEach((document) => {
    if (document.uploadedBy === employee.fullName) {
      activity.push({
        id: `${document.id}-upload`,
        description: `Uploaded ${document.category} for ${document.studentName}.`,
        occurredAt: document.uploadedAt,
      })
    }
    document.statusHistory
      .filter((entry) => entry.changedBy === employee.fullName)
      .forEach((entry) =>
        activity.push({
          id: entry.id,
          description: `Reviewed ${document.fileName}: status changed to ${entry.status}.`,
          occurredAt: entry.changedAt,
        }),
      )
    document.reviewNotes
      .filter((entry) => entry.createdBy === employee.fullName)
      .forEach((entry) =>
        activity.push({
          id: entry.id,
          description: `Added a review note to ${document.fileName}.`,
          occurredAt: entry.createdAt,
        }),
      )
  })
  tasks.forEach((task) => {
    task.statusHistory
      .filter((entry) => entry.changedBy === employee.fullName)
      .forEach((entry) =>
        activity.push({
          id: entry.id,
          description: `Updated ${task.id} (${task.title}) to ${entry.status}.`,
          occurredAt: entry.changedAt,
        }),
      )
  })
  followUps
    .filter((followUp) => followUp.employee === employee.fullName)
    .forEach((followUp) =>
      activity.push({
        id: followUp.id,
        description: `Logged a ${followUp.interactionType.toLowerCase()} follow-up.`,
        occurredAt: followUp.occurredAt,
      }),
    )

  const recentActivity = activity
    .sort((first, second) => second.occurredAt.localeCompare(first.occurredAt))
    .slice(0, 8)
  const uploadedDocuments = documents.filter(
    (document) => document.uploadedBy === employee.fullName,
  ).length

  return (
    <section aria-labelledby="employee-profile-title" className="student-profile employee-profile">
      <button className="student-back-button" onClick={onBack} type="button">
        <span aria-hidden="true">←</span> Back to employees
      </button>

      <header className="student-profile-heading">
        <div className="student-profile-identity">
          <span className="student-profile-avatar employee-profile-avatar">
            {initials(employee.fullName)}
          </span>
          <div>
            <p className="student-eyebrow">EMPLOYEE PROFILE</p>
            <h1 id="employee-profile-title">{employee.fullName}</h1>
            <span className="student-profile-id">{employee.id}</span>
          </div>
        </div>
        <div className="student-profile-actions employee-profile-actions">
          <button className="student-secondary-button" onClick={onEdit} type="button">
            Edit employee
          </button>
          <button
            className={employee.status === 'Active' ? 'employee-deactivate-button' : 'student-primary-button'}
            onClick={onToggleStatus}
            type="button"
          >
            {employee.status === 'Active' ? 'Deactivate account' : 'Activate account'}
          </button>
          <span className={`employee-status-pill employee-status-${employee.status.toLowerCase()}`}>
            <span />
            {employee.status}
          </span>
        </div>
      </header>

      <div aria-label="Employee workload summary" className="student-summary-row employee-profile-summary">
        <div className="student-summary-card">
          <span className="summary-label">Assigned students</span>
          <strong>{assignedStudents.length}</strong>
          <span className="summary-caption">Current student records</span>
        </div>
        <div className="student-summary-card">
          <span className="summary-label">Assigned leads</span>
          <strong>{assignedLeads.length}</strong>
          <span className="summary-caption">Current lead records</span>
        </div>
        <div className="student-summary-card">
          <span className="summary-label">Applications</span>
          <strong>{assignedApplications.length}</strong>
          <span className="summary-caption">Assigned applications</span>
        </div>
        <div className="student-summary-card">
          <span className="summary-label">Pending tasks</span>
          <strong>{pendingTasks.length}</strong>
          <span className="summary-caption">Pending or in progress</span>
        </div>
        <div className="student-summary-card">
          <span className="summary-label">Completed tasks</span>
          <strong>{completedTasks.length}</strong>
          <span className="summary-caption">Recorded completions</span>
        </div>
      </div>

      <div className="employee-profile-grid">
        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Personal information</h2>
            <span>CONTACT DETAILS</span>
          </div>
          <dl className="student-detail-grid">
            <div><dt>Email address</dt><dd>{employee.email}</dd></div>
            <div><dt>Phone number</dt><dd>{employee.phone}</dd></div>
            <div><dt>Job title</dt><dd>{employee.jobTitle}</dd></div>
            <div><dt>Department</dt><dd>{employee.department}</dd></div>
            <div><dt>Role</dt><dd>{employee.role}</dd></div>
            <div><dt>Joining date</dt><dd>{formatDate(employee.joiningDate)}</dd></div>
          </dl>
        </section>

        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Activity summary</h2>
            <span>DEMO RECORD HISTORY</span>
          </div>
          <dl className="student-detail-grid">
            <div><dt>Recorded activity items</dt><dd>{activity.length}</dd></div>
            <div><dt>Documents uploaded</dt><dd>{uploadedDocuments}</dd></div>
            <div className="student-detail-wide">
              <dt>Most recent activity</dt>
              <dd>{recentActivity[0] ? formatActivityDate(recentActivity[0].occurredAt) : 'No activity recorded'}</dd>
            </div>
          </dl>
          <p className="employee-profile-footnote">
            Counts are derived from browser demo records and are not an audit log.
          </p>
        </section>

        <section className="student-profile-card employee-assigned-records">
          <div className="student-card-heading">
            <h2>Assigned students</h2>
            <span>{assignedStudents.length} RECORDS</span>
          </div>
          {assignedStudents.length ? (
            <ul className="employee-record-list">
              {assignedStudents.map((student) => (
                <li key={student.id}>
                  <strong>{student.fullName}</strong>
                  <span>{student.id} · {student.intendedDestination} · {student.status}</span>
                </li>
              ))}
            </ul>
          ) : <p className="student-profile-empty">No students are assigned.</p>}
        </section>

        <section className="student-profile-card employee-assigned-records">
          <div className="student-card-heading">
            <h2>Assigned leads</h2>
            <span>{assignedLeads.length} RECORDS</span>
          </div>
          {assignedLeads.length ? (
            <ul className="employee-record-list">
              {assignedLeads.map((lead) => (
                <li key={lead.id}>
                  <strong>{lead.fullName}</strong>
                  <span>{lead.id} · {lead.intendedDestination} · {lead.status}</span>
                </li>
              ))}
            </ul>
          ) : <p className="student-profile-empty">No leads are assigned.</p>}
        </section>

        <section className="student-profile-card employee-assigned-records">
          <div className="student-card-heading">
            <h2>Assigned applications</h2>
            <span>{assignedApplications.length} RECORDS</span>
          </div>
          {assignedApplications.length ? (
            <ul className="employee-record-list">
              {assignedApplications.map((application) => (
                <li key={application.id}>
                  <strong>{application.studentName} · {application.university}</strong>
                  <span>{application.id} · {application.program} · {application.status}</span>
                </li>
              ))}
            </ul>
          ) : <p className="student-profile-empty">No applications are assigned.</p>}
        </section>

        <section className="student-profile-card employee-assigned-records">
          <div className="student-card-heading">
            <h2>Assigned tasks</h2>
            <span>{assignedTasks.length} RECORDS</span>
          </div>
          {assignedTasks.length ? (
            <ul className="employee-record-list">
              {assignedTasks.map((task) => (
                <li key={task.id}>
                  <strong>{task.title}</strong>
                  <span>{task.id} · {task.status} · Due {formatDate(task.dueAt)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="student-profile-empty">No tasks are assigned.</p>}
        </section>

        <section className="student-profile-card employee-activity-card">
          <div className="student-card-heading">
            <h2>Recent activity</h2>
            <span>{activity.length} ITEMS</span>
          </div>
          {recentActivity.length ? (
            <ol className="student-activity-timeline">
              {recentActivity.map((item) => (
                <li key={item.id}>
                  <span className="student-timeline-dot" />
                  <div>
                    <p>{item.description}</p>
                    <time>{formatActivityDate(item.occurredAt)}</time>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="student-profile-note student-profile-note-empty">
              No activity has been recorded for this employee yet.
            </p>
          )}
        </section>
      </div>
    </section>
  )
}

export default EmployeeProfile
