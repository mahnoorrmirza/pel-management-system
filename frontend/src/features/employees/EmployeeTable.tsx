import type { Employee } from './types'
import { formatSystemDate } from '../settings/systemSettingsData'

type EmployeeTableProps = {
  employees: Employee[]
  onSelectEmployee: (employeeId: string) => void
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
  return formatSystemDate(value)
}

function EmployeeTable({ employees, onSelectEmployee }: EmployeeTableProps) {
  if (employees.length === 0) {
    return (
      <div className="student-empty-state">
        <span className="student-empty-icon" aria-hidden="true">⌕</span>
        <strong>No employees match these filters</strong>
        <p>Try a different search or clear one of the selected filters.</p>
      </div>
    )
  }

  return (
    <div className="student-table-scroll">
      <table className="student-table employee-table">
        <thead>
          <tr>
            <th scope="col">EMPLOYEE</th>
            <th scope="col">CONTACT</th>
            <th scope="col">JOB TITLE</th>
            <th scope="col">DEPARTMENT</th>
            <th scope="col">ROLE</th>
            <th scope="col">JOINED</th>
            <th scope="col">ACCOUNT STATUS</th>
          </tr>
        </thead>
        <tbody>
          {employees.map((employee) => (
            <tr key={employee.id}>
              <td>
                <div className="student-table-person">
                  <span className="employee-row-avatar">{initials(employee.fullName)}</span>
                  <span>
                    <button
                      className="student-name-link"
                      onClick={() => onSelectEmployee(employee.id)}
                      type="button"
                    >
                      {employee.fullName}
                    </button>
                    <small>{employee.id}</small>
                  </span>
                </div>
              </td>
              <td>
                <div className="student-contact-cell">
                  <span>{employee.email}</span>
                  <small>{employee.phone}</small>
                </div>
              </td>
              <td>{employee.jobTitle}</td>
              <td>{employee.department}</td>
              <td><span className="employee-role-pill">{employee.role}</span></td>
              <td>{formatDate(employee.joiningDate)}</td>
              <td>
                <span className={`employee-status-pill employee-status-${employee.status.toLowerCase()}`}>
                  <span />
                  {employee.status}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default EmployeeTable
