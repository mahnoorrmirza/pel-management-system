import type { ApplicationRecord } from '../applications/types'
import type { Lead } from '../leads/types'
import type { Student } from '../students/types'
import {
  getTaskDateTime,
  isTaskOverdue,
  isTaskStatus,
  taskStatuses,
} from './taskData'
import type { FollowUpRecord, TaskRecord, TaskStatus } from './types'

type TaskDetailsProps = {
  task: TaskRecord
  student?: Student
  lead?: Lead
  application?: ApplicationRecord
  followUps: FollowUpRecord[]
  now: Date
  onBack: () => void
  onEdit: () => void
  onDelete: () => void
  onChangeStatus: (status: TaskStatus) => void
  onLogFollowUp: () => void
  onCompleteFollowUp: (id: string) => void
}

function TaskDetails({
  task,
  student,
  lead,
  application,
  followUps,
  now,
  onBack,
  onEdit,
  onDelete,
  onChangeStatus,
  onLogFollowUp,
  onCompleteFollowUp,
}: TaskDetailsProps) {
  const overdue = isTaskOverdue(task, now)

  return (
    <section aria-labelledby="task-details-title" className="task-details">
      <button className="student-back-button" onClick={onBack} type="button">
        <span aria-hidden="true">←</span> Back to tasks
      </button>

      <header className="student-profile-heading task-details-heading">
        <div>
          <p className="student-eyebrow">TASK RECORD</p>
          <h1 id="task-details-title">{task.title}</h1>
          <span className="student-profile-id">{task.id} · {task.category}</span>
        </div>
        <div className="task-details-actions">
          <label>
            <span className="sr-only">Task status</span>
            <select
              aria-label={`Task status for ${task.id}`}
              className={`task-status-select task-status-${task.status.toLowerCase().replaceAll(' ', '-')}`}
              onChange={(event) => {
                if (isTaskStatus(event.target.value)) onChangeStatus(event.target.value)
              }}
              value={task.status}
            >
              {taskStatuses.map((status) => <option key={status}>{status}</option>)}
            </select>
          </label>
          <button className="student-secondary-button" onClick={onEdit} type="button">
            Edit task
          </button>
          <button className="student-delete-button" onClick={onDelete} type="button">
            Delete task
          </button>
        </div>
      </header>

      <div className="task-details-grid">
        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Task overview</h2>
            <span>ASSIGNMENT</span>
          </div>
          <dl className="student-detail-grid">
            <div><dt>Assigned employee</dt><dd>{task.assignedEmployee}</dd></div>
            <div>
              <dt>Priority</dt>
              <dd>
                <span className={`task-priority task-priority-${task.priority.toLowerCase()}`}>
                  {task.priority}
                </span>
              </dd>
            </div>
            <div>
              <dt>Due date &amp; time</dt>
              <dd className={overdue ? 'task-detail-overdue' : undefined}>
                {getTaskDateTime(task.dueAt)}{overdue ? ' · Overdue' : ''}
              </dd>
            </div>
            <div><dt>Current status</dt><dd>{task.status}</dd></div>
            <div><dt>Created</dt><dd>{getTaskDateTime(task.createdAt)}</dd></div>
            <div><dt>Last updated</dt><dd>{getTaskDateTime(task.updatedAt)}</dd></div>
          </dl>
        </section>

        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Related records</h2>
            <span>LINKED DATA</span>
          </div>
          <dl className="student-detail-grid">
            <div>
              <dt>Student</dt>
              <dd>{student ? `${student.fullName} · ${student.id}` : '—'}</dd>
            </div>
            <div>
              <dt>Lead</dt>
              <dd>{lead ? `${lead.fullName} · ${lead.id}` : '—'}</dd>
            </div>
            <div className="student-detail-wide">
              <dt>Application</dt>
              <dd>
                {application
                  ? `${application.id} · ${application.university} · ${application.program}`
                  : '—'}
              </dd>
            </div>
          </dl>
        </section>

        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Description</h2>
            <span>TASK CONTEXT</span>
          </div>
          <p className="task-description">{task.description}</p>
        </section>

        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Notes</h2>
            <span>INTERNAL NOTES</span>
          </div>
          <p className={`task-description${task.notes ? '' : ' task-empty-note'}`}>
            {task.notes || 'No notes have been added.'}
          </p>
        </section>

        <section className="student-profile-card task-detail-wide">
          <div className="student-card-heading">
            <div>
              <h2>Follow-up history</h2>
              <p className="task-section-subtitle">
                {followUps.length} interaction{followUps.length === 1 ? '' : 's'} linked to this task
              </p>
            </div>
            <button className="student-secondary-button" onClick={onLogFollowUp} type="button">
              + Log follow-up
            </button>
          </div>
          {followUps.length ? (
            <ol className="student-activity-timeline task-followup-timeline">
              {followUps.map((followUp) => (
                <li key={followUp.id}>
                  <span className="student-timeline-dot" />
                  <div className="task-followup-entry">
                    <p>
                      <strong>{followUp.interactionType}</strong> · {followUp.notes}
                    </p>
                    <time>
                      {getTaskDateTime(followUp.occurredAt)} · {followUp.employee}
                    </time>
                    {followUp.nextFollowUpAt && (
                      <div className="task-followup-next">
                        <span className={followUp.nextFollowUpCompletedAt ? '' : 'task-followup-reminder'}>
                          Next follow-up: {getTaskDateTime(followUp.nextFollowUpAt)}
                          {followUp.nextFollowUpCompletedAt ? ' · Completed' : ''}
                        </span>
                        {!followUp.nextFollowUpCompletedAt && (
                          <button
                            className="task-inline-action"
                            onClick={() => onCompleteFollowUp(followUp.id)}
                            type="button"
                          >
                            Mark done
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="task-empty-note task-followup-empty">
              No follow-up interactions have been recorded for this task.
            </p>
          )}
        </section>

        <section className="student-profile-card task-detail-wide">
          <div className="student-card-heading">
            <h2>Status history</h2>
            <span>{task.statusHistory.length} CHANGES</span>
          </div>
          <ol className="student-activity-timeline task-followup-timeline">
            {task.statusHistory.map((entry) => (
              <li key={entry.id}>
                <span className="student-timeline-dot" />
                <div>
                  <p><strong>{entry.status}</strong> · {entry.note}</p>
                  <time>{getTaskDateTime(entry.changedAt)} · {entry.changedBy}</time>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </section>
  )
}

export default TaskDetails
