import { useState } from 'react'
import { employeePermissions, employeeRoles } from './employeeData'
import type { EmployeeRole, PermissionKey, RolePermissions } from './types'

type RolePermissionsPanelProps = {
  rolePermissions: RolePermissions
  onChange: (role: EmployeeRole, permission: PermissionKey, enabled: boolean) => void
}

function RolePermissionsPanel({
  rolePermissions,
  onChange,
}: RolePermissionsPanelProps) {
  const [selectedRole, setSelectedRole] = useState<EmployeeRole>('Employee')

  return (
    <section aria-labelledby="employee-permissions-title" className="employee-permissions-panel">
      <header className="employee-section-heading">
        <div>
          <p className="student-eyebrow">ROLE CONFIGURATION</p>
          <h2 id="employee-permissions-title">Role permissions</h2>
          <p>Configure the permission checklist shown for each demo role.</p>
        </div>
        <span className="employee-demo-badge">UI DEMO ONLY</span>
      </header>

      <div aria-label="Select role" className="employee-role-tabs" role="tablist">
        {employeeRoles.map((role) => (
          <button
            aria-selected={selectedRole === role}
            className={selectedRole === role ? 'employee-role-tab employee-role-tab-active' : 'employee-role-tab'}
            key={role}
            onClick={() => setSelectedRole(role)}
            role="tab"
            type="button"
          >
            {role}
          </button>
        ))}
      </div>

      <div className="student-table-scroll">
        <table className="student-table employee-permissions-table">
          <thead>
            <tr>
              <th scope="col">PERMISSION</th>
              <th scope="col">ENABLED FOR {selectedRole.toUpperCase()}</th>
            </tr>
          </thead>
          <tbody>
            {employeePermissions.map(({ key, label }) => (
              <tr key={key}>
                <td>{label}</td>
                <td>
                  <label className="employee-permission-control">
                    <input
                      checked={rolePermissions[selectedRole][key]}
                      onChange={(event) =>
                        onChange(selectedRole, key, event.target.checked)
                      }
                      type="checkbox"
                    />
                    <span>{rolePermissions[selectedRole][key] ? 'Enabled' : 'Disabled'}</span>
                  </label>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <aside className="employee-permissions-warning" role="note">
        These settings only change the prototype interface. They do not restrict access or protect
        data; real authorization must be enforced by a secure backend.
      </aside>
    </section>
  )
}

export default RolePermissionsPanel
