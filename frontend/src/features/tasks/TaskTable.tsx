import type { ApplicationRecord } from '../applications/types'
import type { Lead } from '../leads/types'
import type { Student } from '../students/types'
import {
  getTaskDateTime,
  isTaskOverdue,
  taskStatuses,
} from './taskData'
import type { TaskRecord, TaskStatus } from './types'

type TaskTableProps = {
  tasks: TaskRecord[]
  studentsById: Map<string, Student>
  leadsById: Map<string, Lead>
  applicationsById: Map<string, ApplicationRecord>
  now: Date
  onSelectTask: (id: string) => void
  onChangeStatus: (id: string, status: TaskStatus) => void
}

function TaskTable({
  tasks,
  studentsById,
  leadsById,
  applicationsById,
  now,
  onSelectTask,
  onChangeStatus,
}: TaskTableProps) {
  if (!tasks.length) {
    return (
      <div className="student-empty-state">
        <span aria-hidden="true" className="student-empty-icon">⌕</span>
        <strong>No tasks match these filters</strong>
        <p>Adjust your search or filters to see other task records.</p>
      </div>
    )
  }

  return (
    <div className="task-table-scroll">
      <table className="task-table">
        <thead>
          <tr>
            <th scope="col">TASK</th>
            <th scope="col">RELATED STUDENT</th>
            <th scope="col">RELATED LEAD / APPLICATION</th>
            <th scope="col">ASSIGNED TO</th>
            <th scope="col">PRIORITY</th>
            <th scope="col">DUE</th>
            <th scope="col">STATUS</th>
            <th scope="col"><span className="sr-only">Open task</span></th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((task) => {
            const application = applicationsById.get(task.applicationId)
            const lead = leadsById.get(task.leadId)
            const studentId =
              task.studentId || application?.studentId || lead?.conversion?.studentId || ''
            const student = studentsById.get(studentId)
            const overdue = isTaskOverdue(task, now)

            return (
              <tr className={overdue ? 'task-row-overdue' : undefined} key={task.id}>
                <td>
                  <div className="task-primary-cell">
                    <button
                      className="task-title-link"
                      onClick={() => onSelectTask(task.id)}
                      type="button"
                    >
                      {task.title}
                    </button>
                    <small>{task.id} · {task.category}</small>
                  </div>
                </td>
                <td>
                  {student ? (
                    <span className="task-related-cell">
                      <strong>{student.fullName}</strong>
                      <small>{student.id}</small>
                    </span>
                  ) : (
                    <span className="task-muted">—</span>
                  )}
                </td>
                <td>
                  <span className="task-related-cell">
                    {lead && <strong>{lead.fullName}</strong>}
                    {application && <strong>{application.id}</strong>}
                    {!lead && !application && <span className="task-muted">—</span>}
                    {application && <small>{application.university}</small>}
                    {lead && !application && <small>{lead.id}</small>}
                  </span>
                </td>
                <td>{task.assignedEmployee}</td>
                <td>
                  <span className={`task-priority task-priority-${task.priority.toLowerCase()}`}>
                    {task.priority}
                  </span>
                </td>
                <td>
                  <span className={`task-due-cell${overdue ? ' task-due-overdue' : ''}`}>
                    {overdue && <span aria-hidden="true" className="task-overdue-mark">!</span>}
                    {getTaskDateTime(task.dueAt)}
                    {overdue && <small>OVERDUE</small>}
                  </span>
                </td>
                <td>
                  <label className="sr-only" htmlFor={`task-status-${task.id}`}>
                    Change status for {task.title}
                  </label>
                  <select
                    className={`task-status-select task-status-${task.status.toLowerCase().replaceAll(' ', '-')}`}
                    id={`task-status-${task.id}`}
                    onChange={(event) => {
                      const status = taskStatuses.find(
                        (candidate) => candidate === event.target.value,
                      )
                      if (status) onChangeStatus(task.id, status)
                    }}
                    value={task.status}
                  >
                    {taskStatuses.map((status) => <option key={status}>{status}</option>)}
                  </select>
                </td>
                <td>
                  <button
                    aria-label={`View task ${task.id}`}
                    className="student-row-open"
                    onClick={() => onSelectTask(task.id)}
                    type="button"
                  >
                    →
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export default TaskTable
