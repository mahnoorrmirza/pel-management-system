import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  apiClient,
  type EmployeeApiRecord,
  type EmployeeDirectoryRecord,
  type PermissionApiRecord,
  type RoleApiRecord,
} from '../../api/apiClient'
import { useAuth } from '../../auth/AuthContext'
import { getStatusBadgeClass } from '../../components/ui/statusTone'
import EmployeeProfileModal from './EmployeeProfileModal'
import './Employees.css'

function getInitials(firstName: string, lastName: string): string {
  const first = firstName.trim().charAt(0)
  const last = lastName.trim().charAt(0)
  return `${first}${last}`.toUpperCase() || '—'
}

type EmployeeManagementProps = {
  searchQuery?: string
  onSearchQueryChange?: (value: string) => void
  recordToOpen?: { page: string; id: string; token: number } | null
}

export default function EmployeeManagement({
  searchQuery = '',
  recordToOpen,
}: EmployeeManagementProps) {
  const { state } = useAuth()
  const perms = state.user?.permissions ?? []
  const isAdmin = state.user?.roles.some((r) => r.key === 'admin') ?? false
  const canViewManagement = isAdmin || perms.includes('employees.view')
  const canManage = isAdmin || perms.includes('employees.manage')
  const canViewRoles = isAdmin || perms.includes('roles.view') || perms.includes('roles.manage')
  const canManageRoles = isAdmin || perms.includes('roles.manage')

  const [tab, setTab] = useState<'team' | 'roles'>('team')
  const [employees, setEmployees] = useState<EmployeeApiRecord[]>([])
  const [directoryEmployees, setDirectoryEmployees] = useState<EmployeeDirectoryRecord[]>([])
  const [roles, setRoles] = useState<RoleApiRecord[]>([])
  const [permissions, setPermissions] = useState<PermissionApiRecord[]>([])
  const [localSearch, setLocalSearch] = useState(searchQuery)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [viewingEmployeeId, setViewingEmployeeId] = useState<string | null>(null)

  const [showAdd, setShowAdd] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    password: '',
    jobTitle: '',
    department: '',
    managerId: '',
    roleIds: [] as string[],
  })

  const [tempPwTarget, setTempPwTarget] = useState<EmployeeApiRecord | null>(null)
  const [tempPassword, setTempPassword] = useState('')

  const [editingEmployee, setEditingEmployee] = useState<EmployeeApiRecord | null>(null)
  const [editForm, setEditForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    jobTitle: '',
    department: '',
    joiningDate: '',
    managerId: '',
    roleIds: [] as string[],
  })

  const [showCreateRole, setShowCreateRole] = useState(false)
  const [roleForm, setRoleForm] = useState({
    name: '',
    key: '',
    description: '',
    permissionKeys: [] as string[],
  })
  const [editingRole, setEditingRole] = useState<RoleApiRecord | null>(null)
  const [editRoleForm, setEditRoleForm] = useState({
    name: '',
    description: '',
    deactivated: false,
  })

  const [prevSearchQuery, setPrevSearchQuery] = useState(searchQuery)
  if (searchQuery !== prevSearchQuery) {
    setPrevSearchQuery(searchQuery)
    setLocalSearch(searchQuery)
  }

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      if (!canViewManagement) {
        const dirList = await apiClient.listEmployeeDirectory()
        setDirectoryEmployees(dirList)
        setEmployees([])
        setRoles([])
        setPermissions([])
        return
      }
      const [empList, dirList, roleList, permList] = await Promise.all([
        apiClient.listEmployees(),
        apiClient.listEmployeeDirectory().catch(() => [] as EmployeeDirectoryRecord[]),
        canViewRoles ? apiClient.listRoles() : Promise.resolve([]),
        canViewRoles ? apiClient.listPermissions() : Promise.resolve([]),
      ])
      setEmployees(empList)
      setDirectoryEmployees(dirList)
      setRoles(roleList)
      setPermissions(permList)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Give it another try.')
    } finally {
      setLoading(false)
    }
  }, [canViewManagement, canViewRoles])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const openEditEmployee = useCallback((emp: EmployeeApiRecord) => {
    setEditingEmployee(emp)
    setEditForm({
      firstName: emp.firstName,
      lastName: emp.lastName,
      email: emp.email,
      phone: emp.phone ?? '',
      jobTitle: emp.jobTitle ?? '',
      department: emp.department ?? '',
      joiningDate: emp.joiningDate ? emp.joiningDate.slice(0, 10) : '',
      managerId: emp.managerId ?? '',
      roleIds: emp.roles.map((r) => r.id),
    })
  }, [])

  useEffect(() => {
    if (!recordToOpen?.id) return
    if (!canViewManagement) {
      const target = directoryEmployees.find((e) => e.id === recordToOpen.id)
      if (!target) return
      const timer = window.setTimeout(() => {
        setTab('team')
        setViewingEmployeeId(target.id)
      }, 0)
      return () => window.clearTimeout(timer)
    }
    if (employees.length === 0) return
    const target = employees.find((e) => e.id === recordToOpen.id)
    if (!target) return
    const timer = window.setTimeout(() => {
      setTab('team')
      if (canManage) {
        openEditEmployee(target)
      } else {
        setViewingEmployeeId(target.id)
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [
    recordToOpen?.id,
    recordToOpen?.token,
    canViewManagement,
    directoryEmployees,
    employees,
    canManage,
    openEditEmployee,
  ])

  const groupedPermissions = useMemo(() => {
    const map = new Map<string, PermissionApiRecord[]>()
    for (const perm of permissions) {
      const cat = perm.category || perm.key.split('.')[0] || 'General'
      const list = map.get(cat) ?? []
      list.push(perm)
      map.set(cat, list)
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b))
  }, [permissions])

  const directoryById = useMemo(() => {
    const map = new Map<string, EmployeeDirectoryRecord>()
    for (const entry of directoryEmployees) {
      map.set(entry.id, entry)
    }
    return map
  }, [directoryEmployees])

  const normalizedQuery = localSearch.trim().toLowerCase()

  const filtered = employees.filter((e) => {
    if (!normalizedQuery) return true
    return `${e.firstName} ${e.lastName} ${e.email} ${e.jobTitle ?? ''} ${e.department ?? ''} ${e.roles.map((r) => r.name).join(' ')}`
      .toLowerCase()
      .includes(normalizedQuery)
  })

  const filteredDirectory = directoryEmployees.filter((e) => {
    if (!normalizedQuery) return true
    return `${e.firstName} ${e.lastName} ${e.email} ${e.jobTitle ?? ''} ${e.department ?? ''} ${e.roles.map((r) => r.name).join(' ')}`
      .toLowerCase()
      .includes(normalizedQuery)
  })

  const teamCount = canViewManagement ? employees.length : directoryEmployees.length
  const activeTab = canViewRoles ? tab : 'team'

  const activeRoles = roles.filter((r) => !r.deactivatedAt)
  const MAX_ADMINS = 2
  const adminCount = employees.filter(
    (e) =>
      e.status !== 'DEACTIVATED' &&
      e.roles.some((r) => r.key === 'admin'),
  ).length

  async function handleCreateEmployee(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await apiClient.createEmployee({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        password: form.password,
        jobTitle: form.jobTitle.trim() || undefined,
        department: form.department.trim() || undefined,
        managerId: form.managerId || undefined,
        roleIds: form.roleIds,
      })
      setShowAdd(false)
      setForm({
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        password: '',
        jobTitle: '',
        department: '',
        managerId: '',
        roleIds: [],
      })
      setNotice('Team member invited.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add team member.')
    } finally {
      setSaving(false)
    }
  }

  async function handleToggleStatus(emp: EmployeeApiRecord) {
    setError('')
    setNotice('')
    const next = emp.status === 'ACTIVE' ? 'DEACTIVATED' : 'ACTIVE'
    try {
      await apiClient.updateEmployeeStatus(emp.id, next)
      setNotice(next === 'ACTIVE' ? 'Account activated.' : 'Account deactivated.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update status.')
    }
  }

  async function handleSaveEdit(event: FormEvent) {
    event.preventDefault()
    if (!editingEmployee) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await apiClient.updateEmployeeProfile(editingEmployee.id, {
        firstName: editForm.firstName.trim(),
        lastName: editForm.lastName.trim(),
        email: editForm.email.trim(),
        phone: editForm.phone.trim() || null,
        jobTitle: editForm.jobTitle.trim() || null,
        department: editForm.department.trim() || null,
        joiningDate: editForm.joiningDate || null,
        managerId: editForm.managerId || null,
      })
      if (canManageRoles) {
        const currentRoleIds = editingEmployee.roles.map((r) => r.id).sort().join(',')
        const nextRoleIds = editForm.roleIds.slice().sort().join(',')
        if (currentRoleIds !== nextRoleIds) {
          await apiClient.updateEmployeeRoles(editingEmployee.id, editForm.roleIds)
        }
      }
      setEditingEmployee(null)
      setNotice('Employee details saved.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update team member.')
    } finally {
      setSaving(false)
    }
  }

  async function handleSetTempPassword(event: FormEvent) {
    event.preventDefault()
    if (!tempPwTarget) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await apiClient.setEmployeeTemporaryPassword(tempPwTarget.id, tempPassword)
      setTempPwTarget(null)
      setTempPassword('')
      setNotice('Temporary password set. Active sessions for that user were revoked.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not set temporary password.')
    } finally {
      setSaving(false)
    }
  }

  async function togglePermission(role: RoleApiRecord, key: string) {
    if (!canManageRoles || role.key === 'admin') return
    setError('')
    const currentKeys = role.permissions
    const nextKeys = currentKeys.includes(key)
      ? currentKeys.filter((k) => k !== key)
      : [...currentKeys, key]
    try {
      const updated = await apiClient.updateRolePermissions(role.id, nextKeys)
      setRoles((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
      setNotice(`Updated permissions for ${role.name}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update permissions.')
    }
  }

  async function handleCreateRole(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await apiClient.createRole({
        name: roleForm.name.trim(),
        key: roleForm.key.trim().toLowerCase(),
        description: roleForm.description.trim() || undefined,
        permissionKeys: roleForm.permissionKeys,
      })
      setShowCreateRole(false)
      setRoleForm({ name: '', key: '', description: '', permissionKeys: [] })
      setNotice('Custom role created.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create role.')
    } finally {
      setSaving(false)
    }
  }

  async function handleUpdateRole(event: FormEvent) {
    event.preventDefault()
    if (!editingRole) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await apiClient.updateRole(editingRole.id, {
        name: editRoleForm.name.trim(),
        description: editRoleForm.description.trim() || undefined,
        deactivated: editRoleForm.deactivated,
      })
      setEditingRole(null)
      setNotice('Role updated.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update role.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="pel-module-shell">
      <header className="leads-header">
        <div>
          <p className="pel-panel-eyebrow">ORGANIZATION</p>
          <h1>Team</h1>
          <p>
            {canManage
              ? 'Manage team members, reporting lines, custom roles, and who can access what.'
              : 'Browse colleague profiles, designations, departments, and reporting lines.'}
          </p>
        </div>
        <div className="leads-header-actions">
          <button className="pel-secondary-action" onClick={() => void load()} type="button">Refresh</button>
          {canManage && activeTab === 'team' && (
            <button className="pel-primary-action" onClick={() => setShowAdd(true)} type="button">
              + Add employee
            </button>
          )}
          {canManageRoles && activeTab === 'roles' && (
            <button className="pel-primary-action" onClick={() => setShowCreateRole(true)} type="button">
              + New role
            </button>
          )}
        </div>
      </header>

      {error && <div className="pel-inline-alert is-error" role="alert">{error}</div>}
      {notice && <div className="pel-inline-alert is-success" role="status">{notice}</div>}

      <div className="pel-tab-row" role="tablist">
        <button
          aria-selected={activeTab === 'team'}
          className={`pel-tab-btn${activeTab === 'team' ? ' is-active' : ''}`}
          onClick={() => setTab('team')}
          role="tab"
          type="button"
        >
          Team directory ({teamCount})
        </button>
        {canViewRoles && (
          <button
            aria-selected={activeTab === 'roles'}
            className={`pel-tab-btn${activeTab === 'roles' ? ' is-active' : ''}`}
            onClick={() => setTab('roles')}
            role="tab"
            type="button"
          >
            Roles &amp; permissions ({roles.length})
          </button>
        )}
      </div>

      {activeTab === 'team' ? (
        <>
          <section className="pel-filter-bar">
            <input
              aria-label="Search employees"
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search name, email, role, department..."
              type="search"
              value={localSearch}
            />
          </section>
          <section className="pel-table-card">
            {loading ? (
              <div className="pel-empty-state"><strong>Loading team…</strong></div>
            ) : !canViewManagement ? (
              filteredDirectory.length === 0 ? (
                <div className="pel-empty-state"><strong>No matching team members</strong><p>Try another search or reset your filters.</p></div>
              ) : (
                <div className="pel-table-wrap">
                  <table className="pel-data-table">
                    <thead>
                      <tr>
                        <th>Employee</th>
                        <th>Designation</th>
                        <th>Department</th>
                        <th>Role(s)</th>
                        <th>Reporting Manager</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDirectory.map((emp) => {
                        const fullName = `${emp.firstName} ${emp.lastName}`.trim()
                        const isSelf = emp.id === state.user?.id
                        return (
                          <tr
                            className="employee-row-clickable"
                            key={emp.id}
                            onClick={() => setViewingEmployeeId(emp.id)}
                          >
                            <td>
                              <div className="employee-row-identity">
                                <span className="employee-row-avatar">
                                  {emp.profilePhotoDataUrl ? (
                                    <img alt={fullName} src={emp.profilePhotoDataUrl} />
                                  ) : (
                                    getInitials(emp.firstName, emp.lastName)
                                  )}
                                </span>
                                <div className="employee-name-cell">
                                  <button
                                    className="employee-name-link"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      setViewingEmployeeId(emp.id)
                                    }}
                                    type="button"
                                  >
                                    <strong>{fullName}</strong>
                                  </button>
                                  {isSelf && <span className="employee-self-tag">You</span>}
                                  <small>{emp.email}{emp.phone ? ` · ${emp.phone}` : ''}</small>
                                </div>
                              </div>
                            </td>
                            <td>{emp.jobTitle || '—'}</td>
                            <td>{emp.department || '—'}</td>
                            <td>{emp.roles.map((r) => r.name).join(', ') || 'No role'}</td>
                            <td>
                              {emp.manager
                                ? `${emp.manager.firstName} ${emp.manager.lastName}`
                                : '—'}
                            </td>
                            <td>
                              <button
                                className="pel-link-btn"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setViewingEmployeeId(emp.id)
                                }}
                                type="button"
                              >
                                View profile
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )
            ) : filtered.length === 0 ? (
              <div className="pel-empty-state"><strong>No matching team members</strong><p>Try another search or reset your filters.</p></div>
            ) : (
              <div className="pel-table-wrap">
                <table className="pel-data-table">
                  <thead>
                    <tr>
                      <th>Employee</th>
                      <th>Role(s)</th>
                      <th>Department</th>
                      <th>Manager</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((emp) => {
                      const manager = employees.find((m) => m.id === emp.managerId)
                      const dirEntry = directoryById.get(emp.id)
                      const fullName = `${emp.firstName} ${emp.lastName}`.trim()
                      return (
                        <tr key={emp.id}>
                          <td>
                            <div className="employee-row-identity">
                              <span className="employee-row-avatar">
                                {dirEntry?.profilePhotoDataUrl ? (
                                  <img alt={fullName} src={dirEntry.profilePhotoDataUrl} />
                                ) : (
                                  getInitials(emp.firstName, emp.lastName)
                                )}
                              </span>
                              <div className="employee-name-cell">
                                {emp.status === 'ACTIVE' ? (
                                  <button
                                    className="employee-name-link"
                                    onClick={() => setViewingEmployeeId(emp.id)}
                                    type="button"
                                  >
                                    <strong>{fullName}</strong>
                                  </button>
                                ) : (
                                  <strong>{fullName}</strong>
                                )}
                                <small>{emp.email}{emp.phone ? ` · ${emp.phone}` : ''}</small>
                              </div>
                            </div>
                          </td>
                          <td>{emp.roles.map((r) => r.name).join(', ') || 'No role'}</td>
                          <td>{emp.department || emp.jobTitle || '—'}</td>
                          <td>{manager ? `${manager.firstName} ${manager.lastName}` : '—'}</td>
                          <td><span className={getStatusBadgeClass(emp.status)}>{emp.status}</span></td>
                          <td>
                            {emp.status === 'ACTIVE' && (
                              <button
                                className="pel-link-btn"
                                onClick={() => setViewingEmployeeId(emp.id)}
                                type="button"
                              >
                                View
                              </button>
                            )}
                            {canManage && (
                              <>
                                <button
                                  className="pel-link-btn"
                                  onClick={() => openEditEmployee(emp)}
                                  type="button"
                                >
                                  Edit
                                </button>
                                <button
                                  className="pel-link-btn"
                                  onClick={() => setTempPwTarget(emp)}
                                  type="button"
                                >
                                  Reset PW
                                </button>
                                {emp.id !== state.user?.id && (
                                  <button
                                    className="pel-link-btn"
                                    onClick={() => void handleToggleStatus(emp)}
                                    type="button"
                                  >
                                    {emp.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                                  </button>
                                )}
                              </>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : (
        <section className="pel-roles-grid">
          {roles.map((role) => (
            <div className="pel-table-card" key={role.id} style={{ padding: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                <div>
                  <h2 style={{ margin: '0 0 4px' }}>
                    {role.name}{' '}
                    {role.deactivatedAt && <span className={getStatusBadgeClass('Inactive')}>Inactive</span>}
                  </h2>
                  <p className="pel-muted-note" style={{ marginBottom: 14 }}>
                    {role.description || role.key}
                    {role.memberCount !== undefined ? ` · ${role.memberCount} member${role.memberCount === 1 ? '' : 's'}` : ''}
                    {role.key === 'admin' ? ' · Full access (protected)' : ''}
                  </p>
                </div>
                {canManageRoles && !role.isSystem && (
                  <button
                    className="pel-link-btn"
                    onClick={() => {
                      setEditingRole(role)
                      setEditRoleForm({
                        name: role.name,
                        description: role.description ?? '',
                        deactivated: Boolean(role.deactivatedAt),
                      })
                    }}
                    type="button"
                  >
                    Edit role
                  </button>
                )}
              </div>
              <div className="pel-permission-list">
                {groupedPermissions.map(([category, groupPerms]) => (
                  <div key={category} style={{ marginBottom: 12 }}>
                    <p className="pel-panel-eyebrow" style={{ margin: '8px 0 6px' }}>
                      {category.replaceAll('_', ' ').toUpperCase()}
                    </p>
                    {groupPerms.map((perm) => {
                      const checked = role.permissions.includes(perm.key)
                      return (
                        <label className="pel-perm-row" key={perm.key}>
                          <input
                            checked={checked}
                            disabled={!canManageRoles || role.key === 'admin'}
                            onChange={() => void togglePermission(role, perm.key)}
                            type="checkbox"
                          />
                          <span>
                            <strong>{perm.name}</strong>
                            <small>{perm.key}</small>
                          </span>
                        </label>
                      )
                    })}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}

      {canManage && showAdd && (
        <div className="pel-modal-backdrop" role="dialog" aria-modal="true" aria-label="Add employee">
          <form className="pel-modal-panel pel-modal-lg" onSubmit={handleCreateEmployee}>
            <div className="pel-modal-header">
              <h2>Invite team member</h2>
              <button className="pel-icon-button" onClick={() => setShowAdd(false)} type="button">×</button>
            </div>
            <div className="pel-form-grid">
              <label className="pel-field"><span>First name *</span><input required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} /></label>
              <label className="pel-field"><span>Last name *</span><input required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} /></label>
              <label className="pel-field"><span>Work email *</span><input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
              <label className="pel-field"><span>Phone</span><input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
              <label className="pel-field pel-field-full"><span>Temporary password * (min 12 chars)</span><input required minLength={12} type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
              <label className="pel-field"><span>Job title</span><input value={form.jobTitle} onChange={(e) => setForm({ ...form, jobTitle: e.target.value })} /></label>
              <label className="pel-field"><span>Department</span><input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} /></label>
              <label className="pel-field pel-field-full">
                <span>Reporting manager</span>
                <select value={form.managerId} onChange={(e) => setForm({ ...form, managerId: e.target.value })}>
                  <option value="">None</option>
                  {employees.filter((e) => e.status === 'ACTIVE').map((e) => (
                    <option key={e.id} value={e.id}>{e.firstName} {e.lastName}</option>
                  ))}
                </select>
              </label>
              <div className="pel-field pel-field-full">
                <span>Assigned roles (Administrators: {adminCount}/{MAX_ADMINS})</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 6 }}>
                  {activeRoles.map((r) => {
                    const checked = form.roleIds.includes(r.id)
                    const adminLimitReached =
                      r.key === 'admin' && !checked && adminCount >= MAX_ADMINS
                    return (
                      <label className="pel-perm-row" key={r.id} style={{ padding: '6px 10px', opacity: adminLimitReached ? 0.6 : 1 }}>
                        <input
                          checked={checked}
                          disabled={adminLimitReached}
                          name="roleIds"
                          onChange={(e) => {
                            const next = e.target.checked
                              ? Array.from(new Set([...form.roleIds, r.id]))
                              : form.roleIds.filter((id) => id !== r.id)
                            setForm({ ...form, roleIds: next })
                          }}
                          type="checkbox"
                          value={r.id}
                        />
                        <span>
                          <strong>{r.name}</strong>
                          {adminLimitReached ? ' (limit reached)' : ''}
                        </span>
                      </label>
                    )
                  })}
                </div>
              </div>
            </div>
            <div className="pel-modal-actions">
              <button className="pel-secondary-action" onClick={() => setShowAdd(false)} type="button">Cancel</button>
              <button className="pel-primary-action" disabled={saving} type="submit">{saving ? 'Creating…' : 'Create account'}</button>
            </div>
          </form>
        </div>
      )}

      {canManage && editingEmployee && (
        <div className="pel-modal-backdrop" role="dialog" aria-modal="true" aria-label="Edit employee">
          <form className="pel-modal-panel pel-modal-lg" onSubmit={handleSaveEdit}>
            <div className="pel-modal-header">
              <h2>Edit {editingEmployee.firstName} {editingEmployee.lastName}</h2>
              <button className="pel-icon-button" onClick={() => setEditingEmployee(null)} type="button">×</button>
            </div>
            <div className="pel-form-grid">
              <label className="pel-field"><span>First name *</span><input required value={editForm.firstName} onChange={(e) => setEditForm({ ...editForm, firstName: e.target.value })} /></label>
              <label className="pel-field"><span>Last name *</span><input required value={editForm.lastName} onChange={(e) => setEditForm({ ...editForm, lastName: e.target.value })} /></label>
              <label className="pel-field"><span>Work email *</span><input required type="email" value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} /></label>
              <label className="pel-field"><span>Phone</span><input type="tel" value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} /></label>
              <label className="pel-field"><span>Job title</span><input value={editForm.jobTitle} onChange={(e) => setEditForm({ ...editForm, jobTitle: e.target.value })} /></label>
              <label className="pel-field"><span>Department</span><input value={editForm.department} onChange={(e) => setEditForm({ ...editForm, department: e.target.value })} /></label>
              <label className="pel-field"><span>Joining date</span><input type="date" value={editForm.joiningDate} onChange={(e) => setEditForm({ ...editForm, joiningDate: e.target.value })} /></label>
              <label className="pel-field">
                <span>Reporting manager</span>
                <select value={editForm.managerId} onChange={(e) => setEditForm({ ...editForm, managerId: e.target.value })}>
                  <option value="">None</option>
                  {employees.filter((e) => e.status === 'ACTIVE' && e.id !== editingEmployee.id).map((e) => (
                    <option key={e.id} value={e.id}>{e.firstName} {e.lastName}</option>
                  ))}
                </select>
              </label>
              {canManageRoles && (
                <div className="pel-field pel-field-full">
                  <span>Assigned roles (Administrators: {adminCount}/{MAX_ADMINS})</span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 6 }}>
                    {roles.filter((r) => !r.deactivatedAt || editForm.roleIds.includes(r.id)).map((r) => {
                      const checked = editForm.roleIds.includes(r.id)
                      const editingIsAdmin =
                        editingEmployee.status !== 'DEACTIVATED' &&
                        editingEmployee.roles.some((er) => er.key === 'admin')
                      const adminLimitReached =
                        r.key === 'admin' &&
                        !checked &&
                        !editingIsAdmin &&
                        adminCount >= MAX_ADMINS
                      return (
                        <label className="pel-perm-row" key={r.id} style={{ padding: '6px 10px', opacity: adminLimitReached ? 0.6 : 1 }}>
                          <input
                            checked={checked}
                            disabled={adminLimitReached}
                            name="roleIds"
                            onChange={(e) => {
                              const next = e.target.checked
                                ? Array.from(new Set([...editForm.roleIds, r.id]))
                                : editForm.roleIds.filter((id) => id !== r.id)
                              setEditForm({ ...editForm, roleIds: next })
                            }}
                            type="checkbox"
                            value={r.id}
                          />
                          <span>
                            <strong>{r.name}</strong>
                            {adminLimitReached ? ' (limit reached)' : ''}
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
            <div className="pel-modal-actions">
              <button className="pel-secondary-action" onClick={() => setEditingEmployee(null)} type="button">Cancel</button>
              <button className="pel-primary-action" disabled={saving} type="submit">{saving ? 'Saving…' : 'Save changes'}</button>
            </div>
          </form>
        </div>
      )}

      {canManageRoles && showCreateRole && (
        <div className="pel-modal-backdrop" role="dialog" aria-modal="true" aria-label="Create custom role">
          <form className="pel-modal-panel pel-modal-lg" onSubmit={handleCreateRole}>
            <div className="pel-modal-header">
              <h2>Create custom role</h2>
              <button className="pel-icon-button" onClick={() => setShowCreateRole(false)} type="button">×</button>
            </div>
            <div className="pel-form-grid">
              <label className="pel-field">
                <span>Role name *</span>
                <input
                  required
                  value={roleForm.name}
                  onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })}
                  placeholder="Senior Counsellor"
                />
              </label>
              <label className="pel-field">
                <span>Role key * (lowercase)</span>
                <input
                  required
                  pattern="^[a-z0-9][a-z0-9_-]*$"
                  value={roleForm.key}
                  onChange={(e) => setRoleForm({ ...roleForm, key: e.target.value })}
                  placeholder="senior_counsellor"
                />
              </label>
              <label className="pel-field pel-field-full">
                <span>Description</span>
                <input
                  value={roleForm.description}
                  onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })}
                  placeholder="Handles escalated applications and visa prep"
                />
              </label>
              <div className="pel-field pel-field-full">
                <span>Initial permissions</span>
                <div style={{ maxHeight: 260, overflowY: 'auto', marginTop: 8 }}>
                  {groupedPermissions.map(([category, groupPerms]) => (
                    <div key={category} style={{ marginBottom: 10 }}>
                      <p className="pel-panel-eyebrow" style={{ margin: '6px 0 4px' }}>
                        {category.replaceAll('_', ' ').toUpperCase()}
                      </p>
                      {groupPerms.map((perm) => {
                        const checked = roleForm.permissionKeys.includes(perm.key)
                        return (
                          <label className="pel-perm-row" key={perm.key}>
                            <input
                              checked={checked}
                              onChange={(e) => {
                                const next = e.target.checked
                                  ? [...roleForm.permissionKeys, perm.key]
                                  : roleForm.permissionKeys.filter((k) => k !== perm.key)
                                setRoleForm({ ...roleForm, permissionKeys: next })
                              }}
                              type="checkbox"
                            />
                            <span>
                              <strong>{perm.name}</strong>
                              <small>{perm.key}</small>
                            </span>
                          </label>
                        )
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="pel-modal-actions">
              <button className="pel-secondary-action" onClick={() => setShowCreateRole(false)} type="button">Cancel</button>
              <button className="pel-primary-action" disabled={saving} type="submit">{saving ? 'Creating…' : 'Create role'}</button>
            </div>
          </form>
        </div>
      )}

      {canManageRoles && editingRole && (
        <div className="pel-modal-backdrop" role="dialog" aria-modal="true" aria-label={`Edit ${editingRole.name}`}>
          <form className="pel-modal-panel" onSubmit={handleUpdateRole}>
            <div className="pel-modal-header">
              <h2>Edit role</h2>
              <button className="pel-icon-button" onClick={() => setEditingRole(null)} type="button">×</button>
            </div>
            <div className="pel-form-grid">
              <label className="pel-field pel-field-full">
                <span>Role name *</span>
                <input
                  required
                  value={editRoleForm.name}
                  onChange={(e) => setEditRoleForm({ ...editRoleForm, name: e.target.value })}
                />
              </label>
              <label className="pel-field pel-field-full">
                <span>Description</span>
                <input
                  value={editRoleForm.description}
                  onChange={(e) => setEditRoleForm({ ...editRoleForm, description: e.target.value })}
                />
              </label>
              <label className="pel-perm-row pel-field-full">
                <input
                  checked={editRoleForm.deactivated}
                  onChange={(e) => setEditRoleForm({ ...editRoleForm, deactivated: e.target.checked })}
                  type="checkbox"
                />
                <span>Deactivate role</span>
              </label>
            </div>
            <div className="pel-modal-actions">
              <button className="pel-secondary-action" onClick={() => setEditingRole(null)} type="button">Cancel</button>
              <button className="pel-primary-action" disabled={saving} type="submit">{saving ? 'Saving…' : 'Save role'}</button>
            </div>
          </form>
        </div>
      )}

      {canManage && tempPwTarget && (
        <div className="pel-modal-backdrop" role="dialog" aria-modal="true" aria-label="Set temporary password">
          <form className="pel-modal-panel" onSubmit={handleSetTempPassword}>
            <div className="pel-modal-header">
              <h2>Reset password for {tempPwTarget.firstName}</h2>
              <button className="pel-icon-button" onClick={() => setTempPwTarget(null)} type="button">×</button>
            </div>
            <label className="pel-field">
              <span>New temporary password * (min 12 chars)</span>
              <input required minLength={12} type="password" value={tempPassword} onChange={(e) => setTempPassword(e.target.value)} />
            </label>
            <div className="pel-modal-actions">
              <button className="pel-secondary-action" onClick={() => setTempPwTarget(null)} type="button">Cancel</button>
              <button className="pel-primary-action" disabled={saving} type="submit">Set password</button>
            </div>
          </form>
        </div>
      )}
      {viewingEmployeeId && (
        <EmployeeProfileModal
          employeeId={viewingEmployeeId}
          initialEmployee={directoryById.get(viewingEmployeeId) ?? null}
          isSelf={viewingEmployeeId === state.user?.id}
          onClose={() => setViewingEmployeeId(null)}
          onEdit={
            canManage
              ? () => {
                  const target = employees.find((e) => e.id === viewingEmployeeId)
                  setViewingEmployeeId(null)
                  if (target) openEditEmployee(target)
                }
              : undefined
          }
          onSelectEmployee={(nextId) => setViewingEmployeeId(nextId)}
        />
      )}
    </div>
  )
}
