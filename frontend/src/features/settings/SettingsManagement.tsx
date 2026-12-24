import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react'
import {
  apiClient,
  type CustomFieldApiRecord,
  type SystemOptionApiRecord,
} from '../../api/apiClient'
import { useAuth } from '../../auth/AuthContext'
import { useWorkspaceSettings, type OrganizationProfileSettings, type UserNotificationPreferences } from '../../settings/WorkspaceSettingsContext'
import ArchivePanel from '../archive/ArchivePanel'
import './Settings.css'

const OPTION_GROUPS = [
  { key: 'COUNTRIES', label: 'Countries' },
  { key: 'UNIVERSITIES', label: 'Universities' },
  { key: 'DEGREE_LEVELS', label: 'Degree levels' },
  { key: 'INTAKES', label: 'Intakes' },
  { key: 'APPLICATION_STATUSES', label: 'Application statuses' },
  { key: 'LEAD_SOURCES', label: 'Enquiry sources' },
  { key: 'LEAD_STATUSES', label: 'Enquiry statuses' },
  { key: 'DOCUMENT_CATEGORIES', label: 'Document categories' },
  { key: 'TASK_CATEGORIES', label: 'Task categories' },
]

const FIELD_TYPES: CustomFieldApiRecord['fieldType'][] = [
  'TEXT',
  'TEXTAREA',
  'NUMBER',
  'DATE',
  'SELECT',
  'MULTI_SELECT',
  'CHECKBOX',
  'EMAIL',
  'PHONE',
  'URL',
]

const TIME_ZONES = [
  'Asia/Karachi',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Dublin',
  'America/Toronto',
  'America/New_York',
  'Australia/Sydney',
  'UTC',
]

const NOTIFICATION_LABELS: {
  key: keyof UserNotificationPreferences
  label: string
  description: string
}[] = [
  { key: 'newLeadAssignments', label: 'New enquiry assignments', description: 'When an enquiry is assigned to you.' },
  { key: 'newStudentAssignments', label: 'New student assignments', description: 'When a student profile is assigned to you.' },
  { key: 'upcomingFollowUps', label: 'Upcoming follow-ups', description: 'Reminders before scheduled follow-up calls.' },
  { key: 'overdueTasks', label: 'Overdue tasks', description: 'Alerts when assigned tasks pass their due date.' },
  { key: 'applicationStatusUpdates', label: 'Application status updates', description: 'When application or visa milestones change.' },
  { key: 'documentStatusUpdates', label: 'Document review updates', description: 'When uploaded documents are reviewed.' },
]

const MAX_LOGO_BYTES = 500 * 1024

export default function SettingsManagement() {
  const { state } = useAuth()
  const {
    payload,
    loading,
    companyName,
    orgProfile,
    preferences,
    refreshSettings,
  } = useWorkspaceSettings()

  const perms = useMemo(() => state.user?.permissions ?? [], [state.user?.permissions])
  const isAdmin = state.user?.roles.some((r) => r.key === 'admin') ?? false
  const canOrg = isAdmin || perms.includes('settings.org.manage')
  const canOptions = isAdmin || perms.includes('settings.options.manage')
  const canFields = isAdmin || perms.includes('settings.fields.manage')

  const homePageOptions = useMemo(() => {
    const canAny = (keys: string[]) => isAdmin || keys.some((k) => perms.includes(k))
    const items: string[] = ['Dashboard']
    if (canAny(['students.view.all', 'students.view.team', 'students.view.assigned'])) items.push('Students')
    if (canAny(['leads.view.all', 'leads.view.team', 'leads.view.assigned'])) items.push('Leads & Enquiries')
    if (canAny(['applications.view.all', 'applications.view.team', 'applications.view.assigned'])) items.push('Applications')
    if (canAny(['documents.view.all', 'documents.view.team', 'documents.view.assigned'])) items.push('Documents')
    if (canAny(['tasks.view.all', 'tasks.view.team', 'tasks.view.assigned', 'tasks.view.created'])) items.push('Tasks & Follow-ups')
    if (canAny(['reports.view.all', 'reports.view.team', 'reports.view.assigned'])) items.push('Reports & Analytics')
    if (canAny(['employees.view'])) items.push('Employees')
    return items
  }, [isAdmin, perms])

  const [tab, setTab] = useState<'preferences' | 'organization' | 'lists' | 'fields' | 'archive'>(
    canOrg ? 'organization' : 'preferences',
  )
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)

  // Preferences form
  const [defaultHomePage, setDefaultHomePage] = useState(preferences.defaultHomePage)
  const [notifications, setNotifications] = useState<UserNotificationPreferences>(
    preferences.notifications,
  )

  // Organization form
  const [orgName, setOrgName] = useState(companyName)
  const [orgDraft, setOrgDraft] = useState<OrganizationProfileSettings>(orgProfile)

  // Management lists state
  const [selectedGroup, setSelectedGroup] = useState('COUNTRIES')
  const [newOptionLabel, setNewOptionLabel] = useState('')
  const [editingOptionId, setEditingOptionId] = useState<string | null>(null)
  const [editingOptionLabel, setEditingOptionLabel] = useState('')

  // Custom fields state
  const [newField, setNewField] = useState({
    key: '',
    label: '',
    fieldType: 'TEXT' as CustomFieldApiRecord['fieldType'],
    options: '',
    required: false,
    sortOrder: 0,
  })
  const [editingField, setEditingField] = useState<CustomFieldApiRecord | null>(null)
  const [editFieldDraft, setEditFieldDraft] = useState({
    label: '',
    fieldType: 'TEXT' as CustomFieldApiRecord['fieldType'],
    options: '',
    required: false,
    sortOrder: 0,
    isActive: true,
  })

  const [prevCompanyName, setPrevCompanyName] = useState(companyName)
  const [prevOrgProfile, setPrevOrgProfile] = useState(orgProfile)
  if (companyName !== prevCompanyName || orgProfile !== prevOrgProfile) {
    setPrevCompanyName(companyName)
    setPrevOrgProfile(orgProfile)
    setOrgName(companyName)
    setOrgDraft(orgProfile)
  }

  const [prevPreferences, setPrevPreferences] = useState(preferences)
  if (preferences !== prevPreferences) {
    setPrevPreferences(preferences)
    setDefaultHomePage(preferences.defaultHomePage)
    setNotifications(preferences.notifications)
  }

  function handleLogoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Logo must be a PNG, JPEG, or WebP image.')
      return
    }
    if (file.size > MAX_LOGO_BYTES) {
      setError('Logo image must be 500 KB or smaller.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setError('')
        setOrgDraft((prev) => ({ ...prev, logoDataUrl: reader.result as string }))
      }
    }
    reader.onerror = () => setError('Could not read the selected image file.')
    reader.readAsDataURL(file)
  }

  async function savePreferences(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await apiClient.updateUserPreferences({
        defaultHomePage,
        notifications,
      })
      await refreshSettings()
      setNotice('Your preferences have been saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save preferences.')
    } finally {
      setSaving(false)
    }
  }

  async function saveOrg(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await apiClient.updateOrganizationSettings({
        name: orgName.trim(),
        settings: {
          logoDataUrl: orgDraft.logoDataUrl,
          companyEmail: orgDraft.companyEmail.trim(),
          contactNumber: orgDraft.contactNumber.trim(),
          officeAddress: orgDraft.officeAddress.trim(),
          websiteUrl: orgDraft.websiteUrl.trim(),
          language: orgDraft.language,
          dateFormat: orgDraft.dateFormat,
          timeZone: orgDraft.timeZone,
        },
      })
      await refreshSettings()
      setNotice('Organization settings saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save organization settings.')
    } finally {
      setSaving(false)
    }
  }

  async function addOption(event: FormEvent) {
    event.preventDefault()
    if (!newOptionLabel.trim()) return
    setError('')
    setNotice('')
    try {
      await apiClient.createSystemOption({ group: selectedGroup, label: newOptionLabel.trim() })
      setNewOptionLabel('')
      await refreshSettings()
      setNotice('Option added.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add option.')
    }
  }

  async function saveOptionRename(opt: SystemOptionApiRecord) {
    const label = editingOptionLabel.trim()
    if (!label) return
    setError('')
    setNotice('')
    try {
      await apiClient.updateSystemOption(opt.id, { label })
      setEditingOptionId(null)
      setEditingOptionLabel('')
      await refreshSettings()
      setNotice('Option updated.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not rename option.')
    }
  }

  async function toggleOption(opt: SystemOptionApiRecord) {
    setError('')
    setNotice('')
    try {
      await apiClient.updateSystemOption(opt.id, { isActive: !opt.isActive })
      await refreshSettings()
      setNotice(opt.isActive ? 'Option disabled.' : 'Option enabled.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update option.')
    }
  }

  async function deleteOption(opt: SystemOptionApiRecord) {
    setError('')
    setNotice('')
    try {
      await apiClient.deleteSystemOption(opt.id)
      await refreshSettings()
      setNotice('Option deleted.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Built-in options cannot be deleted.')
    }
  }

  async function addCustomField(event: FormEvent) {
    event.preventDefault()
    setError('')
    setNotice('')
    const needsOptions = newField.fieldType === 'SELECT' || newField.fieldType === 'MULTI_SELECT'
    const parsedOptions = needsOptions
      ? newField.options.split(',').map((s) => s.trim()).filter(Boolean)
      : undefined
    if (needsOptions && (!parsedOptions || parsedOptions.length === 0)) {
      setError('Select and Multi-Select fields require at least one option.')
      return
    }
    try {
      await apiClient.createCustomField({
        key: newField.key.trim().toLowerCase(),
        label: newField.label.trim(),
        fieldType: newField.fieldType,
        options: parsedOptions,
        required: newField.required,
        sortOrder: Number(newField.sortOrder) || 0,
      })
      setNewField({ key: '', label: '', fieldType: 'TEXT', options: '', required: false, sortOrder: 0 })
      await refreshSettings()
      setNotice('Custom student field added.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create custom field.')
    }
  }

  function openEditField(field: CustomFieldApiRecord) {
    setEditingField(field)
    setEditFieldDraft({
      label: field.label,
      fieldType: field.fieldType,
      options: (field.options ?? []).join(', '),
      required: field.required,
      sortOrder: field.sortOrder,
      isActive: field.isActive,
    })
  }

  async function saveEditField(event: FormEvent) {
    event.preventDefault()
    if (!editingField) return
    setError('')
    setNotice('')
    const needsOptions =
      editFieldDraft.fieldType === 'SELECT' || editFieldDraft.fieldType === 'MULTI_SELECT'
    const parsedOptions = needsOptions
      ? editFieldDraft.options.split(',').map((s) => s.trim()).filter(Boolean)
      : null
    if (needsOptions && (!parsedOptions || parsedOptions.length === 0)) {
      setError('Select and Multi-Select fields require at least one option.')
      return
    }
    setSaving(true)
    try {
      await apiClient.updateCustomField(editingField.id, {
        label: editFieldDraft.label.trim(),
        fieldType: editFieldDraft.fieldType,
        options: parsedOptions,
        required: editFieldDraft.required,
        sortOrder: Number(editFieldDraft.sortOrder) || 0,
        isActive: editFieldDraft.isActive,
      })
      setEditingField(null)
      await refreshSettings()
      setNotice('Custom field updated.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update custom field.')
    } finally {
      setSaving(false)
    }
  }

  async function toggleFieldActive(field: CustomFieldApiRecord) {
    setError('')
    setNotice('')
    try {
      await apiClient.updateCustomField(field.id, { isActive: !field.isActive })
      await refreshSettings()
      setNotice(field.isActive ? 'Custom field deactivated.' : 'Custom field activated.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update custom field.')
    }
  }

  async function deleteField(field: CustomFieldApiRecord) {
    setError('')
    setNotice('')
    try {
      await apiClient.deleteCustomField(field.id)
      await refreshSettings()
      setNotice('Custom field removed.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove custom field.')
    }
  }

  const groupOptions = (payload?.options ?? [])
    .filter((o) => o.group === selectedGroup)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label))

  return (
    <div className="pel-module-shell">
      <header className="leads-header">
        <div>
          <p className="pel-panel-eyebrow">WORKSPACE CONFIG</p>
          <h1>Settings</h1>
          <p>Manage your preferences, organization profile, dropdown lists, and custom student fields.</p>
        </div>
        <div className="leads-header-actions">
          <button className="pel-secondary-action" onClick={() => void refreshSettings()} type="button">
            Refresh
          </button>
        </div>
      </header>

      {error && <div className="pel-inline-alert is-error" role="alert">{error}</div>}
      {notice && <div className="pel-inline-alert is-success" role="status">{notice}</div>}

      <div className="pel-tab-row" role="tablist">
        <button
          aria-selected={tab === 'preferences'}
          className={`pel-tab-btn${tab === 'preferences' ? ' is-active' : ''}`}
          onClick={() => setTab('preferences')}
          role="tab"
          type="button"
        >
          My preferences
        </button>
        {canOrg && (
          <button
            aria-selected={tab === 'organization'}
            className={`pel-tab-btn${tab === 'organization' ? ' is-active' : ''}`}
            onClick={() => setTab('organization')}
            role="tab"
            type="button"
          >
            Organization
          </button>
        )}
        {canOptions && (
          <button
            aria-selected={tab === 'lists'}
            className={`pel-tab-btn${tab === 'lists' ? ' is-active' : ''}`}
            onClick={() => setTab('lists')}
            role="tab"
            type="button"
          >
            Management lists
          </button>
        )}
        {canFields && (
          <button
            aria-selected={tab === 'fields'}
            className={`pel-tab-btn${tab === 'fields' ? ' is-active' : ''}`}
            onClick={() => setTab('fields')}
            role="tab"
            type="button"
          >
            Custom student fields
          </button>
        )}
        <button
          aria-selected={tab === 'archive'}
          className={`pel-tab-btn${tab === 'archive' ? ' is-active' : ''}`}
          onClick={() => setTab('archive')}
          role="tab"
          type="button"
        >
          Archived records
        </button>
      </div>

      {loading && !payload ? (
        <div className="pel-empty-state"><strong>Loading settings…</strong></div>
      ) : tab === 'preferences' ? (
        <section className="pel-table-card" style={{ padding: 24 }}>
          <form onSubmit={savePreferences} className="pel-form-grid" style={{ maxWidth: 640 }}>
            <label className="pel-field pel-field-full">
              <span>Default home page</span>
              <select
                value={homePageOptions.includes(defaultHomePage) ? defaultHomePage : 'Dashboard'}
                onChange={(e) => setDefaultHomePage(e.target.value)}
              >
                {homePageOptions.map((pageName) => (
                  <option key={pageName} value={pageName}>{pageName}</option>
                ))}
              </select>
            </label>
            <div className="pel-field pel-field-full">
              <span>Notification preferences</span>
              <div style={{ display: 'grid', gap: 10, marginTop: 8 }}>
                {NOTIFICATION_LABELS.map((item) => (
                  <label className="pel-perm-row" key={item.key}>
                    <input
                      checked={notifications[item.key]}
                      onChange={(e) =>
                        setNotifications((prev) => ({ ...prev, [item.key]: e.target.checked }))
                      }
                      type="checkbox"
                    />
                    <span>
                      <strong>{item.label}</strong>
                      <small>{item.description}</small>
                    </span>
                  </label>
                ))}
              </div>
            </div>
            <div className="pel-field-full">
              <button className="pel-primary-action" disabled={saving} type="submit">
                {saving ? 'Saving…' : 'Save preferences'}
              </button>
            </div>
          </form>
        </section>
      ) : tab === 'organization' && canOrg ? (
        <section className="pel-table-card" style={{ padding: 24 }}>
          <form onSubmit={saveOrg} className="pel-form-grid" style={{ maxWidth: 720 }}>
            <label className="pel-field">
              <span>Organization name *</span>
              <input required value={orgName} onChange={(e) => setOrgName(e.target.value)} />
            </label>
            <label className="pel-field">
              <span>Workspace slug</span>
              <input disabled value={payload?.organization.slug ?? ''} />
            </label>
            <label className="pel-field">
              <span>Company email</span>
              <input
                type="email"
                placeholder="info@pakeurolinks.com"
                value={orgDraft.companyEmail}
                onChange={(e) => setOrgDraft({ ...orgDraft, companyEmail: e.target.value })}
              />
            </label>
            <label className="pel-field">
              <span>Contact number</span>
              <input
                type="tel"
                placeholder="+92 42 0000 0000"
                value={orgDraft.contactNumber}
                onChange={(e) => setOrgDraft({ ...orgDraft, contactNumber: e.target.value })}
              />
            </label>
            <label className="pel-field pel-field-full">
              <span>Office address</span>
              <input
                placeholder="Street, city, country"
                value={orgDraft.officeAddress}
                onChange={(e) => setOrgDraft({ ...orgDraft, officeAddress: e.target.value })}
              />
            </label>
            <label className="pel-field">
              <span>Website URL</span>
              <input
                type="url"
                placeholder="https://example.com"
                value={orgDraft.websiteUrl}
                onChange={(e) => setOrgDraft({ ...orgDraft, websiteUrl: e.target.value })}
              />
            </label>
            <label className="pel-field">
              <span>Language</span>
              <select
                value={orgDraft.language}
                onChange={(e) =>
                  setOrgDraft({ ...orgDraft, language: e.target.value === 'Urdu' ? 'Urdu' : 'English' })
                }
              >
                <option value="English">English</option>
                <option value="Urdu">Urdu</option>
              </select>
            </label>
            <label className="pel-field">
              <span>Date format</span>
              <select
                value={orgDraft.dateFormat}
                onChange={(e) => {
                  const val = e.target.value
                  if (val === 'DD/MM/YYYY' || val === 'MM/DD/YYYY' || val === 'YYYY-MM-DD') {
                    setOrgDraft({ ...orgDraft, dateFormat: val })
                  }
                }}
              >
                <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              </select>
            </label>
            <label className="pel-field">
              <span>Time zone</span>
              <select
                value={orgDraft.timeZone}
                onChange={(e) => setOrgDraft({ ...orgDraft, timeZone: e.target.value })}
              >
                {TIME_ZONES.map((tz) => (
                  <option key={tz} value={tz}>{tz}</option>
                ))}
              </select>
            </label>
            <div className="pel-field pel-field-full">
              <span>Organization logo (PNG, JPEG, or WebP, max 500 KB)</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', marginTop: 8 }}>
                {orgDraft.logoDataUrl ? (
                  <img
                    alt="Organization logo preview"
                    src={orgDraft.logoDataUrl}
                    style={{ maxHeight: 56, maxWidth: 160, objectFit: 'contain', borderRadius: 6, border: '1px solid var(--border, #dce2ea)', padding: 4, background: '#fff' }}
                  />
                ) : (
                  <span className="pel-muted-note">No logo uploaded.</span>
                )}
                <input
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoChange}
                  type="file"
                />
                {orgDraft.logoDataUrl && (
                  <button
                    className="pel-secondary-action"
                    onClick={() => setOrgDraft({ ...orgDraft, logoDataUrl: null })}
                    type="button"
                  >
                    Remove logo
                  </button>
                )}
              </div>
            </div>
            <div className="pel-field-full">
              <button className="pel-primary-action" disabled={saving} type="submit">
                {saving ? 'Saving…' : 'Save organization settings'}
              </button>
            </div>
          </form>
        </section>
      ) : tab === 'lists' && canOptions ? (
        <section className="pel-table-card" style={{ padding: 24 }}>
          <div className="pel-filter-bar" style={{ marginBottom: 16 }}>
            <select
              aria-label="Select option list"
              value={selectedGroup}
              onChange={(e) => {
                setSelectedGroup(e.target.value)
                setEditingOptionId(null)
              }}
            >
              {OPTION_GROUPS.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
            </select>
            <form onSubmit={addOption} style={{ display: 'flex', gap: 8, flex: 1 }}>
              <input
                placeholder="Add new option…"
                value={newOptionLabel}
                onChange={(e) => setNewOptionLabel(e.target.value)}
              />
              <button className="pel-primary-action" type="submit">Add</button>
            </form>
          </div>
          <div className="pel-table-wrap">
            <table className="pel-data-table">
              <thead>
                <tr>
                  <th>Label</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {groupOptions.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', padding: 24 }}>
                      No options configured for this list yet.
                    </td>
                  </tr>
                ) : (
                  groupOptions.map((opt) => (
                    <tr key={opt.id}>
                      <td>
                        {editingOptionId === opt.id ? (
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                            <input
                              aria-label="Rename option"
                              value={editingOptionLabel}
                              onChange={(e) => setEditingOptionLabel(e.target.value)}
                            />
                            <button
                              className="pel-link-btn"
                              onClick={() => void saveOptionRename(opt)}
                              type="button"
                            >
                              Save
                            </button>
                            <button
                              className="pel-link-btn"
                              onClick={() => {
                                setEditingOptionId(null)
                                setEditingOptionLabel('')
                              }}
                              type="button"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <strong>{opt.label}</strong>
                        )}
                      </td>
                      <td>{opt.isBuiltIn ? 'Built-in' : 'Custom'}</td>
                      <td>{opt.isActive ? 'Active' : 'Inactive'}</td>
                      <td>
                        {editingOptionId !== opt.id && (
                          <button
                            className="pel-link-btn"
                            onClick={() => {
                              setEditingOptionId(opt.id)
                              setEditingOptionLabel(opt.label)
                            }}
                            type="button"
                          >
                            Rename
                          </button>
                        )}
                        <button
                          className="pel-link-btn"
                          onClick={() => void toggleOption(opt)}
                          type="button"
                        >
                          {opt.isActive ? 'Disable' : 'Enable'}
                        </button>
                        {!opt.isBuiltIn && (
                          <button
                            className="pel-link-btn"
                            onClick={() => void deleteOption(opt)}
                            type="button"
                          >
                            Delete
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : canFields ? (
        <section className="pel-table-card" style={{ padding: 24 }}>
          <form onSubmit={addCustomField} className="pel-form-grid" style={{ marginBottom: 24 }}>
            <label className="pel-field">
              <span>Field key (lowercase_snake) *</span>
              <input
                required
                pattern="^[a-z][a-z0-9_]*$"
                value={newField.key}
                onChange={(e) => setNewField({ ...newField, key: e.target.value })}
                placeholder="passport_expiry"
              />
            </label>
            <label className="pel-field">
              <span>Label *</span>
              <input
                required
                value={newField.label}
                onChange={(e) => setNewField({ ...newField, label: e.target.value })}
                placeholder="Passport Expiry"
              />
            </label>
            <label className="pel-field">
              <span>Type</span>
              <select
                value={newField.fieldType}
                onChange={(e) =>
                  setNewField({ ...newField, fieldType: e.target.value as CustomFieldApiRecord['fieldType'] })
                }
              >
                {FIELD_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
            <label className="pel-field">
              <span>Sort order</span>
              <input
                min={0}
                type="number"
                value={newField.sortOrder}
                onChange={(e) => setNewField({ ...newField, sortOrder: Number(e.target.value) })}
              />
            </label>
            {(newField.fieldType === 'SELECT' || newField.fieldType === 'MULTI_SELECT') && (
              <label className="pel-field pel-field-full">
                <span>Options (comma-separated) *</span>
                <input
                  required
                  value={newField.options}
                  onChange={(e) => setNewField({ ...newField, options: e.target.value })}
                  placeholder="Option A, Option B"
                />
              </label>
            )}
            <label className="pel-perm-row">
              <input
                checked={newField.required}
                onChange={(e) => setNewField({ ...newField, required: e.target.checked })}
                type="checkbox"
              />
              <span>Required field</span>
            </label>
            <div className="pel-field-full">
              <button className="pel-primary-action" type="submit">+ Add custom field</button>
            </div>
          </form>

          <div className="pel-table-wrap">
            <table className="pel-data-table">
              <thead>
                <tr>
                  <th>Label</th>
                  <th>Key</th>
                  <th>Type</th>
                  <th>Required</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {(payload?.customFields ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: 24 }}>
                      No custom student fields yet.
                    </td>
                  </tr>
                ) : (
                  (payload?.customFields ?? [])
                    .slice()
                    .sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label))
                    .map((field) => (
                      <tr key={field.id}>
                        <td>
                          <strong>{field.label}</strong>
                          {field.options?.length ? (
                            <small>{field.options.join(', ')}</small>
                          ) : null}
                        </td>
                        <td><code>{field.key}</code></td>
                        <td>{field.fieldType}</td>
                        <td>{field.required ? 'Yes' : 'No'}</td>
                        <td>{field.isActive ? 'Active' : 'Inactive'}</td>
                        <td>
                          <button
                            className="pel-link-btn"
                            onClick={() => openEditField(field)}
                            type="button"
                          >
                            Edit
                          </button>
                          <button
                            className="pel-link-btn"
                            onClick={() => void toggleFieldActive(field)}
                            type="button"
                          >
                            {field.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            className="pel-link-btn"
                            onClick={() => void deleteField(field)}
                            type="button"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : tab === 'archive' ? (
        <ArchivePanel />
      ) : null}

      {editingField && (
        <div className="pel-modal-backdrop" role="dialog" aria-modal="true" aria-label={`Edit ${editingField.label}`}>
          <form className="pel-modal-panel" onSubmit={saveEditField}>
            <div className="pel-modal-header">
              <h2>Edit custom field</h2>
              <button className="pel-icon-button" onClick={() => setEditingField(null)} type="button">×</button>
            </div>
            <div className="pel-form-grid">
              <label className="pel-field pel-field-full">
                <span>Field key</span>
                <input disabled value={editingField.key} />
              </label>
              <label className="pel-field">
                <span>Label *</span>
                <input
                  required
                  value={editFieldDraft.label}
                  onChange={(e) => setEditFieldDraft({ ...editFieldDraft, label: e.target.value })}
                />
              </label>
              <label className="pel-field">
                <span>Type</span>
                <select
                  value={editFieldDraft.fieldType}
                  onChange={(e) =>
                    setEditFieldDraft({
                      ...editFieldDraft,
                      fieldType: e.target.value as CustomFieldApiRecord['fieldType'],
                    })
                  }
                >
                  {FIELD_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
              <label className="pel-field">
                <span>Sort order</span>
                <input
                  min={0}
                  type="number"
                  value={editFieldDraft.sortOrder}
                  onChange={(e) =>
                    setEditFieldDraft({ ...editFieldDraft, sortOrder: Number(e.target.value) })
                  }
                />
              </label>
              {(editFieldDraft.fieldType === 'SELECT' || editFieldDraft.fieldType === 'MULTI_SELECT') && (
                <label className="pel-field pel-field-full">
                  <span>Options (comma-separated) *</span>
                  <input
                    required
                    value={editFieldDraft.options}
                    onChange={(e) => setEditFieldDraft({ ...editFieldDraft, options: e.target.value })}
                    placeholder="Option A, Option B"
                  />
                </label>
              )}
              <label className="pel-perm-row">
                <input
                  checked={editFieldDraft.required}
                  onChange={(e) => setEditFieldDraft({ ...editFieldDraft, required: e.target.checked })}
                  type="checkbox"
                />
                <span>Required</span>
              </label>
              <label className="pel-perm-row">
                <input
                  checked={editFieldDraft.isActive}
                  onChange={(e) => setEditFieldDraft({ ...editFieldDraft, isActive: e.target.checked })}
                  type="checkbox"
                />
                <span>Active</span>
              </label>
            </div>
            <div className="pel-modal-actions">
              <button className="pel-secondary-action" onClick={() => setEditingField(null)} type="button">Cancel</button>
              <button className="pel-primary-action" disabled={saving} type="submit">
                {saving ? 'Saving…' : 'Save field'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
