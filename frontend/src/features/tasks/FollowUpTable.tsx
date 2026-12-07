import type { Lead } from '../leads/types'
import type { Student } from '../students/types'
import { getTaskDateTime } from './taskData'
import type { FollowUpRecord } from './types'

type FollowUpTableProps = {
  followUps: FollowUpRecord[]
  studentsById: Map<string, Student>
  leadsById: Map<string, Lead>
  now: Date
  onComplete: (id: string) => void
}

function isOverdue(followUp: FollowUpRecord, now: Date) {
  const due = new Date(followUp.nextFollowUpAt)
  return Boolean(
    followUp.nextFollowUpAt &&
    !followUp.nextFollowUpCompletedAt &&
    !Number.isNaN(due.getTime()) &&
    due.getTime() < now.getTime(),
  )
}

function FollowUpTable({
  followUps,
  studentsById,
  leadsById,
  now,
  onComplete,
}: FollowUpTableProps) {
  if (!followUps.length) {
    return (
      <div className="student-empty-state">
        <span aria-hidden="true" className="student-empty-icon">⌕</span>
        <strong>No follow-up history found</strong>
        <p>Log a call, message, meeting or other interaction to start a history.</p>
      </div>
    )
  }

  return (
    <div className="task-table-scroll">
      <table className="task-table followup-table">
        <thead>
          <tr>
            <th scope="col">INTERACTION</th>
            <th scope="col">RELATED STUDENT / LEAD</th>
            <th scope="col">RECORDED BY</th>
            <th scope="col">NOTES</th>
            <th scope="col">NEXT FOLLOW-UP</th>
            <th scope="col"><span className="sr-only">Follow-up actions</span></th>
          </tr>
        </thead>
        <tbody>
          {followUps.map((followUp) => {
            const student = studentsById.get(followUp.studentId)
            const lead = leadsById.get(followUp.leadId)
            const overdue = isOverdue(followUp, now)

            return (
              <tr className={overdue ? 'task-row-overdue' : undefined} key={followUp.id}>
                <td>
                  <span className="task-related-cell">
                    <strong>{followUp.interactionType}</strong>
                    <small>{getTaskDateTime(followUp.occurredAt)}</small>
                  </span>
                </td>
                <td>
                  <span className="task-related-cell">
                    {student && <strong>{student.fullName}</strong>}
                    {lead && <strong>{lead.fullName}</strong>}
                    {!student && !lead && <span className="task-muted">Record unavailable</span>}
                    {student && <small>{student.id}</small>}
                    {lead && <small>{lead.id}</small>}
                  </span>
                </td>
                <td>{followUp.employee}</td>
                <td className="followup-notes-cell">{followUp.notes}</td>
                <td>
                  {followUp.nextFollowUpAt ? (
                    <span className={`task-related-cell${overdue ? ' task-detail-overdue' : ''}`}>
                      <strong>{getTaskDateTime(followUp.nextFollowUpAt)}</strong>
                      <small>
                        {followUp.nextFollowUpCompletedAt
                          ? 'Completed'
                          : overdue
                            ? 'Overdue'
                            : 'Reminder active'}
                      </small>
                    </span>
                  ) : (
                    <span className="task-muted">Not scheduled</span>
                  )}
                </td>
                <td>
                  {followUp.nextFollowUpAt && !followUp.nextFollowUpCompletedAt && (
                    <button
                      className="task-inline-action"
                      onClick={() => onComplete(followUp.id)}
                      type="button"
                    >
                      Mark done
                    </button>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export default FollowUpTable
