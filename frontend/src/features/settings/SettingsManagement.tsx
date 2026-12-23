import { useState, type ChangeEvent, type FormEvent } from 'react'
import type { EmployeeRole } from '../employees/types'
import SettingsDataPanel from './SettingsDataPanel'
import SettingsOptionsPanel from './SettingsOptionsPanel'
import {
  HOME_PAGES,
  loadSystemSettings,
  persistSystemSettings,
  type GeneralSettings,
  type NotificationPreferences,
  type SystemSettingsStore,
  type UserPreferences,
} from './systemSettingsData'
import './Settings.css'

type SettingsSection =
  | 'general'
  | 'preferences'
  | 'options'
  | 'notifications'
  | 'data'
  | 'system'

type SettingsManagementProps = {
  currentRole: EmployeeRole
}

const sections: { id: SettingsSection; label: string; description: string }[] = [
  { id: 'general', label: 'General settings', description: 'Company identity and locale' },
  { id: 'preferences', label: 'User preferences', description: 'Profile and dashboard' },
  { id: 'options', label: 'Application options', description: 'Reusable form choices' },
  { id: 'notifications', label: 'Notifications', description: 'In-app preference toggles' },
  { id: 'data', label: 'Data management', description: 'Prototype backup and storage' },
  { id: 'system', label: 'System information', description: 'Environment and modules' },
]

const notificationLabels: {
  key: keyof NotificationPreferences
  label: string
  description: string
}[] = [
  {
    key: 'newLeadAssignments',
    label: 'New lead assignments',
    description: 'In-app preference for leads assigned to this user.',
  },
  {
    key: 'newStudentAssignments',
    label: 'New student assignments',
    description: 'In-app preference for students assigned to this user.',
  },
  {
    key: 'upcomingFollowUps',
    label: 'Upcoming follow-ups',
    description: 'In-app preference for approaching follow-up dates.',
  },
  {
    key: 'overdueTasks',
    label: 'Overdue tasks',
    description: 'In-app preference for tasks past their due date.',
  },
  {
    key: 'applicationStatusUpdates',
    label: 'Application status updates',
    description: 'In-app preference for application status changes.',
  },
  {
    key: 'documentStatusUpdates',
    label: 'Document status updates',
    description: 'In-app preference for document review changes.',
  },
]

function getImageData(file: File, onResult: (result: string) => void, onError: (message: string) => void) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    onError('Choose a PNG, JPG or WebP image.')
    return
  }
  if (file.size === 0 || file.size > 512 * 1024) {
    onError('Images must be smaller than 512 KiB.')
    return
  }

  const reader = new FileReader()
  reader.onerror = () => onError('The selected image could not be read.')
  reader.onload = () => {
    if (typeof reader.result === 'string') onResult(reader.result)
    else onError('The selected image has an unsupported format.')
  }
  reader.readAsDataURL(file)
}

function SettingsManagement({ currentRole }: SettingsManagementProps) {
  const [settings, setSettings] = useState(() => loadSystemSettings().store)
  const [loadError, setLoadError] = useState(() => loadSystemSettings().error)
  const [activeSection, setActiveSection] = useState<SettingsSection>('general')
  const [feedback, setFeedback] = useState('')
  const [formError, setFormError] = useState('')

  function saveSettings(next: SystemSettingsStore, message: string) {
    const error = persistSystemSettings(next)
    if (error) {
      setFormError(error)
      setFeedback('')
      return false
    }

    setSettings(next)
    setFormError('')
    setLoadError(null)
    setFeedback(message)
    return true
  }

  function updateGeneral<K extends keyof GeneralSettings>(
    key: K,
    value: GeneralSettings[K],
  ) {
    setSettings((current) => ({
      ...current,
      general: { ...current.general, [key]: value },
    }))
  }

  function updatePreferences<K extends keyof UserPreferences>(
    key: K,
    value: UserPreferences[K],
  ) {
    setSettings((current) => ({
      ...current,
      preferences: { ...current.preferences, [key]: value },
    }))
  }

  function handleGeneralSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    saveSettings(settings, 'Company settings saved in this browser.')
  }

  function handlePreferencesSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    saveSettings(settings, 'User preferences saved in this browser.')
  }

  function handleNotificationsSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    saveSettings(settings, 'In-app notification preferences saved.')
  }

  function handleImageChange(
    event: ChangeEvent<HTMLInputElement>,
    field: 'logoDataUrl' | 'profilePhotoDataUrl',
  ) {
    const file = event.target.files?.[0]
    if (!file) return

    setFeedback('')
    setFormError('')
    getImageData(
      file,
      (dataUrl) => {
        if (field === 'logoDataUrl') updateGeneral(field, dataUrl)
        else updatePreferences(field, dataUrl)
      },
      setFormError,
    )
    event.target.value = ''
  }

  function refreshAfterImport() {
    const loaded = loadSystemSettings()
    setSettings(loaded.store)
    setLoadError(loaded.error)
    setFormError('')
    setFeedback('Supported backup imported. Stored demo records were replaced as confirmed.')
  }

  if (currentRole !== 'Admin') {
    return (
      <section className="settings-page">
        <div className="settings-access-denied" role="alert">
          <h1>Administrator access required</h1>
          <p>Settings controls are limited to the administrator demo role in this prototype.</p>
        </div>
      </section>
    )
  }

  const { general, preferences } = settings

  return (
    <div className="settings-page">
      <div className="settings-demo-notice" role="note">
        <span aria-hidden="true" className="settings-notice-mark">i</span>
        <div>
          <strong>Frontend prototype settings</strong>
          <span>
            Values are stored in this browser only. Role restrictions are UI demonstrations, not
            backend authorization.
          </span>
        </div>
      </div>

      <header className="settings-page-heading">
        <div>
          <p className="student-eyebrow">WORKSPACE ADMINISTRATION</p>
          <h1>Settings &amp; system configuration</h1>
          <p>Manage company details, personal preferences and reusable demo options.</p>
        </div>
        <span className="settings-admin-badge">ADMIN VIEW · DEMO ONLY</span>
      </header>

      {(loadError || formError) && (
        <div className="student-storage-message" role="alert">{formError || loadError}</div>
      )}
      {feedback && (
        <div className="student-confirmation" role="status">
          {feedback}
          <button aria-label="Dismiss settings message" onClick={() => setFeedback('')} type="button">
            ×
          </button>
        </div>
      )}

      <div className="settings-layout">
        <nav aria-label="Settings sections" className="settings-nav">
          {sections.map((section) => (
            <button
              aria-current={activeSection === section.id ? 'page' : undefined}
              className={activeSection === section.id ? 'settings-nav-item settings-nav-item-active' : 'settings-nav-item'}
              key={section.id}
              onClick={() => {
                setActiveSection(section.id)
                setFormError('')
                setFeedback('')
              }}
              type="button"
            >
              <span>{section.label}</span>
              <small>{section.description}</small>
            </button>
          ))}
        </nav>

        <div className="settings-panel">
          {activeSection === 'general' && (
            <section aria-labelledby="general-settings-title" className="settings-card">
              <header className="settings-section-heading">
                <div>
                  <p className="student-eyebrow">ORGANIZATION</p>
                  <h2 id="general-settings-title">General settings</h2>
                  <p>Set the company details used by this local workspace.</p>
                </div>
              </header>
              <form className="settings-form" onSubmit={handleGeneralSave}>
                <div className="settings-logo-row">
                  <span className="settings-logo-preview">
                    {general.logoDataUrl ? (
                      <img alt="Company logo preview" src={general.logoDataUrl} />
                    ) : (
                      <span>PE</span>
                    )}
                  </span>
                  <div>
                    <strong>Company logo</strong>
                    <p>Optional PNG, JPG or WebP · maximum 512 KiB</p>
                    <div className="settings-inline-actions">
                      <label className="settings-upload-button">
                        Choose image
                        <input
                          accept="image/png,image/jpeg,image/webp"
                          aria-label="Upload company logo"
                          onChange={(event) => handleImageChange(event, 'logoDataUrl')}
                          type="file"
                        />
                      </label>
                      {general.logoDataUrl && (
                        <button
                          className="settings-text-button"
                          onClick={() => updateGeneral('logoDataUrl', null)}
                          type="button"
                        >
                          Remove logo
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="settings-fields-grid">
                  <label className="form-field">
                    <span>Company name <b>*</b></span>
                    <input
                      autoComplete="organization"
                      maxLength={120}
                      onChange={(event) => updateGeneral('companyName', event.target.value)}
                      required
                      value={general.companyName}
                    />
                  </label>
                  <label className="form-field">
                    <span>Company email</span>
                    <input
                      autoComplete="email"
                      onChange={(event) => updateGeneral('companyEmail', event.target.value)}
                      type="email"
                      value={general.companyEmail}
                    />
                  </label>
                  <label className="form-field">
                    <span>Contact number</span>
                    <input
                      autoComplete="tel"
                      maxLength={40}
                      onChange={(event) => updateGeneral('contactNumber', event.target.value)}
                      type="tel"
                      value={general.contactNumber}
                    />
                  </label>
                  <label className="form-field">
                    <span>Website URL</span>
                    <input
                      autoComplete="url"
                      onChange={(event) => updateGeneral('websiteUrl', event.target.value)}
                      placeholder="https://example.com"
                      type="url"
                      value={general.websiteUrl}
                    />
                  </label>
                  <label className="form-field settings-field-wide">
                    <span>Office address</span>
                    <textarea
                      autoComplete="street-address"
                      maxLength={400}
                      onChange={(event) => updateGeneral('officeAddress', event.target.value)}
                      rows={3}
                      value={general.officeAddress}
                    />
                  </label>
                  <label className="form-field">
                    <span>Default language</span>
                    <select
                      onChange={(event) => updateGeneral('language', event.target.value as GeneralSettings['language'])}
                      value={general.language}
                    >
                      <option>English</option>
                      <option>Urdu</option>
                    </select>
                    <small>Language selection is stored; translations are not yet implemented.</small>
                  </label>
                  <label className="form-field">
                    <span>Date format</span>
                    <select
                      onChange={(event) => updateGeneral('dateFormat', event.target.value as GeneralSettings['dateFormat'])}
                      value={general.dateFormat}
                    >
                      <option>DD/MM/YYYY</option>
                      <option>MM/DD/YYYY</option>
                      <option>YYYY-MM-DD</option>
                    </select>
                  </label>
                  <label className="form-field">
                    <span>Time zone</span>
                    <select
                      onChange={(event) => updateGeneral('timeZone', event.target.value)}
                      value={general.timeZone}
                    >
                      <option value="Asia/Karachi">Asia/Karachi</option>
                      <option value="UTC">UTC</option>
                      <option value="Europe/London">Europe/London</option>
                      <option value="Europe/Berlin">Europe/Berlin</option>
                    </select>
                  </label>
                </div>
                <div className="settings-form-footer">
                  <span>Settings are saved to browser localStorage.</span>
                  <button className="student-primary-button" type="submit">Save general settings</button>
                </div>
              </form>
            </section>
          )}

          {activeSection === 'preferences' && (
            <section aria-labelledby="user-preferences-title" className="settings-card">
              <header className="settings-section-heading">
                <div>
                  <p className="student-eyebrow">PERSONAL WORKSPACE</p>
                  <h2 id="user-preferences-title">User preferences</h2>
                  <p>Profile details are fictional and do not change authentication.</p>
                </div>
              </header>
              <form className="settings-form" onSubmit={handlePreferencesSave}>
                <div className="settings-profile-row">
                  <span className="settings-profile-preview">
                    {preferences.profilePhotoDataUrl ? (
                      <img alt="Profile photo preview" src={preferences.profilePhotoDataUrl} />
                    ) : (
                      preferences.profileName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')
                    )}
                  </span>
                  <div>
                    <strong>Profile photo or initials</strong>
                    <p>Optional PNG, JPG or WebP · maximum 512 KiB</p>
                    <div className="settings-inline-actions">
                      <label className="settings-upload-button">
                        Choose image
                        <input
                          accept="image/png,image/jpeg,image/webp"
                          aria-label="Upload profile photo"
                          onChange={(event) => handleImageChange(event, 'profilePhotoDataUrl')}
                          type="file"
                        />
                      </label>
                      {preferences.profilePhotoDataUrl && (
                        <button
                          className="settings-text-button"
                          onClick={() => updatePreferences('profilePhotoDataUrl', null)}
                          type="button"
                        >
                          Remove photo
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                <div className="settings-fields-grid">
                  <label className="form-field">
                    <span>Profile name <b>*</b></span>
                    <input
                      autoComplete="name"
                      maxLength={120}
                      onChange={(event) => updatePreferences('profileName', event.target.value)}
                      required
                      value={preferences.profileName}
                    />
                  </label>
                  <label className="form-field">
                    <span>Email address</span>
                    <input
                      autoComplete="email"
                      onChange={(event) => updatePreferences('email', event.target.value)}
                      type="email"
                      value={preferences.email}
                    />
                  </label>
                  <label className="form-field">
                    <span>Phone number</span>
                    <input
                      autoComplete="tel"
                      maxLength={40}
                      onChange={(event) => updatePreferences('phone', event.target.value)}
                      type="tel"
                      value={preferences.phone}
                    />
                  </label>
                  <label className="form-field">
                    <span>Default page after opening the app</span>
                    <select
                      onChange={(event) => updatePreferences('defaultHomePage', event.target.value as UserPreferences['defaultHomePage'])}
                      value={preferences.defaultHomePage}
                    >
                      {HOME_PAGES.map((page) => <option key={page}>{page}</option>)}
                    </select>
                  </label>
                  <div className="settings-theme-note">
                    <strong>Theme</strong>
                    <span>Use the theme toggle in the top navigation. Your preference is saved on this device.</span>
                  </div>
                </div>
                <div className="settings-form-footer">
                  <span>Profile name and photo appear in the top navigation.</span>
                  <button className="student-primary-button" type="submit">Save preferences</button>
                </div>
              </form>
            </section>
          )}

          {activeSection === 'options' && (
            <SettingsOptionsPanel
              settings={settings}
              onSave={(next) => saveSettings(next, 'Application options saved for relevant forms.')}
            />
          )}

          {activeSection === 'notifications' && (
            <section aria-labelledby="notification-settings-title" className="settings-card">
              <header className="settings-section-heading">
                <div>
                  <p className="student-eyebrow">REMINDERS</p>
                  <h2 id="notification-settings-title">Notification preferences</h2>
                  <p>Choose which in-app reminder categories are enabled for this demo profile.</p>
                </div>
              </header>
              <form className="settings-form" onSubmit={handleNotificationsSave}>
                <div className="settings-notification-list">
                  {notificationLabels.map(({ key, label, description }) => (
                    <label className="settings-notification-row" key={key}>
                      <span>
                        <strong>{label}</strong>
                        <small>{description}</small>
                      </span>
                      <input
                        checked={preferences.notifications[key]}
                        onChange={(event) =>
                          setSettings((current) => ({
                            ...current,
                            preferences: {
                              ...current.preferences,
                              notifications: {
                                ...current.preferences.notifications,
                                [key]: event.target.checked,
                              },
                            },
                          }))
                        }
                        type="checkbox"
                      />
                    </label>
                  ))}
                </div>
                <p className="settings-inline-note">
                  These preferences do not send email, SMS or push notifications.
                </p>
                <div className="settings-form-footer">
                  <span>Preferences are saved in this browser.</span>
                  <button className="student-primary-button" type="submit">Save notification preferences</button>
                </div>
              </form>
            </section>
          )}

          {activeSection === 'data' && (
            <SettingsDataPanel onImportComplete={refreshAfterImport} />
          )}

          {activeSection === 'system' && (
            <section aria-labelledby="system-information-title" className="settings-card">
              <header className="settings-section-heading">
                <div>
                  <p className="student-eyebrow">ABOUT THIS WORKSPACE</p>
                  <h2 id="system-information-title">System information</h2>
                  <p>Environment and storage details for the current browser session.</p>
                </div>
                <span className="settings-prototype-badge">FRONTEND PROTOTYPE</span>
              </header>
              <dl className="settings-system-list">
                <div><dt>Application name</dt><dd>Pak Euro Links Management System</dd></div>
                <div><dt>Current version</dt><dd>1.0 (prototype)</dd></div>
                <div><dt>Available modules</dt><dd>Dashboard, Students, Leads &amp; Enquiries, Applications, Documents, Tasks &amp; Follow-ups, Employees, Reports, Settings</dd></div>
                <div><dt>Environment</dt><dd>Fictional browser-based demonstration</dd></div>
                <div><dt>Storage type</dt><dd>Browser localStorage; data is not shared with a server</dd></div>
              </dl>
              <div className="settings-security-note" role="note">
                <strong>No production security</strong>
                <span>
                  This frontend does not authenticate users or enforce permissions. Real authorization,
                  secure backups and server-side validation must be implemented before production use.
                </span>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}

export default SettingsManagement
