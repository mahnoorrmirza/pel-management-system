import { useAuth } from '../../auth/AuthContext'
import { formatAssignedLabel } from '../../components/ui/ownershipLabel'
import { getStatusBadgeClass } from '../../components/ui/statusTone'
import { useWorkspaceSettings } from '../../settings/WorkspaceSettingsContext'
import { getInitials } from './studentPresentation'
import type { Student } from './types'

type StudentTableProps = {
  students: Student[]
  onSelectStudent: (id: string) => void
  isFiltered: boolean
}

function StudentTable({ students, onSelectStudent, isFiltered }: StudentTableProps) {
  const { state } = useAuth()
  const { formatDate } = useWorkspaceSettings()
  const currentUserId = state.user?.id ?? ''

  if (students.length === 0) {
    return (
      <div className="student-empty-state">
        <span className="student-empty-icon" aria-hidden="true">⌕</span>
        <strong>{isFiltered ? 'No students match these filters' : 'No student records yet'}</strong>
        <p>
          {isFiltered
            ? 'Try a different search or clear one of the selected filters.'
            : 'Register a student to add the first record.'}
        </p>
      </div>
    )
  }

  return (
    <div className="student-table-scroll">
      <table className="student-table">
        <thead>
          <tr>
            <th scope="col">STUDENT</th>
            <th scope="col">CONTACT</th>
            <th scope="col">DESTINATION</th>
            <th scope="col">EDUCATION</th>
            <th scope="col">ASSIGNED EMPLOYEE</th>
            <th scope="col">REGISTERED</th>
            <th scope="col">STATUS</th>
            <th scope="col"><span className="sr-only">Open profile</span></th>
          </tr>
        </thead>
        <tbody>
          {students.map((student) => (
            <tr key={student.id}>
              <td>
                <div className="student-table-person">
                  <span className="student-row-avatar">{getInitials(student.fullName)}</span>
                  <span>
                    <button
                      className="student-name-link"
                      onClick={() => onSelectStudent(student.backendId ?? student.id)}
                      type="button"
                    >
                      {student.fullName}
                    </button>
                    <small>{student.id}</small>
                  </span>
                </div>
              </td>
              <td>
                <div className="student-contact-cell">
                  <span>{student.email}</span>
                  <small>{student.phone}</small>
                </div>
              </td>
              <td>{student.intendedDestination}</td>
              <td>{student.educationLevel}</td>
              <td>
                {formatAssignedLabel(
                  student.assignedEmployeeId,
                  student.assignedEmployee,
                  currentUserId,
                )}
              </td>
              <td>{formatDate(student.registrationDate)}</td>
              <td>
                <span className={getStatusBadgeClass(student.status)}>
                  {student.status}
                </span>
              </td>
              <td>
                <button
                  aria-label={`Open ${student.fullName} profile`}
                  className="student-row-open"
                  onClick={() => onSelectStudent(student.backendId ?? student.id)}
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

export default StudentTable
