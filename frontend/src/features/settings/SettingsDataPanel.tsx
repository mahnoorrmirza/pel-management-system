import { useState, type ChangeEvent } from 'react'
import {
  APPLICATION_STORAGE_KEY,
  isApplicationRecord,
  sampleApplications,
} from '../applications/applicationData'
import {
  DOCUMENT_STORAGE_KEY,
  isDocumentRecord,
  sampleDocuments,
} from '../documents/documentData'
import {
  EMPLOYEE_STORAGE_KEY,
  isEmployeeStore,
  sampleEmployeeStore,
} from '../employees/employeeData'
import { LEAD_STORAGE_KEY, isLeadRecord, sampleLeads } from '../leads/leadData'
import {
  isStudentRecord,
  sampleStudents,
  STUDENT_STORAGE_KEY,
} from '../students/studentData'
import { isTaskStore, sampleTaskStore, TASK_STORAGE_KEY } from '../tasks/taskData'
import {
  emptyNotificationStore,
  isNotificationStore,
  NOTIFICATION_STORAGE_KEY,
} from '../global-search/notificationsData'
import {
  DEFAULT_SYSTEM_SETTINGS,
  DEMO_DATA_UPDATED_EVENT,
  isSystemSettingsStore,
  SETTINGS_STORAGE_KEY,
  SETTINGS_UPDATED_EVENT,
} from './systemSettingsData'

const APPLICATION_NAME = 'Pak Euro Links Management System'
const BACKUP_VERSION = 1
const MAX_BACKUP_SIZE = 20 * 1024 * 1024

const RECORD_STORAGE_KEYS = [
  STUDENT_STORAGE_KEY,
  LEAD_STORAGE_KEY,
  APPLICATION_STORAGE_KEY,
  DOCUMENT_STORAGE_KEY,
  TASK_STORAGE_KEY,
  EMPLOYEE_STORAGE_KEY,
] as const

const CLEAR_STORAGE_KEYS = [...RECORD_STORAGE_KEYS, NOTIFICATION_STORAGE_KEY]
const BACKUP_STORAGE_KEYS = [
  ...RECORD_STORAGE_KEYS,
  SETTINGS_STORAGE_KEY,
  NOTIFICATION_STORAGE_KEY,
]

type StorageKey = (typeof BACKUP_STORAGE_KEYS)[number]

type BackupData = Record<StorageKey, string | null>

type StorageSnapshot = {
  savedStores: number
  totalStores: number
  sizeBytes: number
  error: string | null
}

function getStorageSnapshot(): StorageSnapshot {
  try {
    let savedStores = 0
    let sizeBytes = 0
    for (const key of RECORD_STORAGE_KEYS) {
      const value = window.localStorage.getItem(key)
      if (value !== null) {
        savedStores += 1
        sizeBytes += new Blob([value]).size
      }
    }
    const savedSettings = window.localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (savedSettings !== null) sizeBytes += new Blob([savedSettings]).size
    const savedNotifications = window.localStorage.getItem(NOTIFICATION_STORAGE_KEY)
    if (savedNotifications !== null) sizeBytes += new Blob([savedNotifications]).size
    return {
      savedStores,
      totalStores: RECORD_STORAGE_KEYS.length,
      sizeBytes,
      error: null,
    }
  } catch (error) {
    return {
      savedStores: 0,
      totalStores: RECORD_STORAGE_KEYS.length,
      sizeBytes: 0,
      error: error instanceof Error ? error.message : 'Browser storage is unavailable.',
    }
  }
}

function isValidStoredValue(key: StorageKey, serialized: unknown) {
  if (serialized === null) return true
  if (typeof serialized !== 'string') return false

  let value: unknown
  try {
    value = JSON.parse(serialized)
  } catch {
    return false
  }

  if (key === STUDENT_STORAGE_KEY) {
    return Array.isArray(value) && value.every(isStudentRecord)
  }
  if (key === LEAD_STORAGE_KEY) {
    return Array.isArray(value) && value.every(isLeadRecord)
  }
  if (key === APPLICATION_STORAGE_KEY) {
    return Array.isArray(value) && value.every(isApplicationRecord)
  }
  if (key === DOCUMENT_STORAGE_KEY) {
    return Array.isArray(value) && value.every(isDocumentRecord)
  }
  if (key === TASK_STORAGE_KEY) return isTaskStore(value)
  if (key === EMPLOYEE_STORAGE_KEY) return isEmployeeStore(value)
  if (key === SETTINGS_STORAGE_KEY) return isSystemSettingsStore(value)
  return isNotificationStore(value)
}

function isSupportedBackup(value: unknown): value is {
  application: string
  version: number
  exportedAt: string
  data: BackupData
} {
  if (typeof value !== 'object' || value === null) return false
  const backup = value as Record<string, unknown>
  if (
    backup.application !== APPLICATION_NAME ||
    backup.version !== BACKUP_VERSION ||
    typeof backup.exportedAt !== 'string' ||
    typeof backup.data !== 'object' ||
    backup.data === null
  ) {
    return false
  }

  const data = backup.data as Record<string, unknown>
  if (
    !BACKUP_STORAGE_KEYS.every((key) =>
      Object.prototype.hasOwnProperty.call(data, key),
    ) ||
    !Object.keys(data).every((key) =>
      BACKUP_STORAGE_KEYS.includes(key as StorageKey),
    ) ||
    !isValidStoredValue(SETTINGS_STORAGE_KEY, data[SETTINGS_STORAGE_KEY])
  ) {
    return false
  }

  let previousSettings: string | null = null
  let previousSettingsCaptured = false
  try {
    previousSettings = window.localStorage.getItem(SETTINGS_STORAGE_KEY)
    previousSettingsCaptured = true
    const backupSettings = data[SETTINGS_STORAGE_KEY]
    if (backupSettings === null) {
      window.localStorage.removeItem(SETTINGS_STORAGE_KEY)
    } else if (typeof backupSettings === 'string') {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, backupSettings)
    }

    const recordsValid = BACKUP_STORAGE_KEYS
      .filter((key) => key !== SETTINGS_STORAGE_KEY)
      .every((key) => isValidStoredValue(key, data[key]))

    if (previousSettings === null) {
      window.localStorage.removeItem(SETTINGS_STORAGE_KEY)
    } else {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, previousSettings)
    }
    return recordsValid
  } catch {
    if (!previousSettingsCaptured) return false
    try {
      if (previousSettings === null) {
        window.localStorage.removeItem(SETTINGS_STORAGE_KEY)
      } else {
        window.localStorage.setItem(SETTINGS_STORAGE_KEY, previousSettings)
      }
    } catch {
      return false
    }
    return false
  }
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} bytes`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`
}

function getBackupValue(key: StorageKey) {
  const saved = window.localStorage.getItem(key)
  if (saved !== null) return saved

  if (key === STUDENT_STORAGE_KEY) return JSON.stringify(sampleStudents)
  if (key === LEAD_STORAGE_KEY) return JSON.stringify(sampleLeads)
  if (key === APPLICATION_STORAGE_KEY) return JSON.stringify(sampleApplications)
  if (key === DOCUMENT_STORAGE_KEY) return JSON.stringify(sampleDocuments)
  if (key === TASK_STORAGE_KEY) return JSON.stringify(sampleTaskStore)
  if (key === EMPLOYEE_STORAGE_KEY) return JSON.stringify(sampleEmployeeStore)
  if (key === SETTINGS_STORAGE_KEY) return JSON.stringify(DEFAULT_SYSTEM_SETTINGS)
  return JSON.stringify(emptyNotificationStore)
}

function SettingsDataPanel({ onImportComplete }: { onImportComplete: () => void }) {
  const [storage, setStorage] = useState(getStorageSnapshot)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [isImporting, setIsImporting] = useState(false)

  function exportBackup() {
    try {
      const data = Object.fromEntries(
        BACKUP_STORAGE_KEYS.map((key) => [
          key,
          getBackupValue(key),
        ]),
      ) as BackupData
      const backup = {
        application: APPLICATION_NAME,
        version: BACKUP_VERSION,
        exportedAt: new Date().toISOString(),
        data,
      }
      const blob = new Blob([JSON.stringify(backup, null, 2)], {
        type: 'application/json',
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      document.body.append(link)
      link.href = url
      link.download = `pak-euro-links-demo-backup-${new Date().toISOString().slice(0, 10)}.json`
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 0)
      setError('')
      setMessage('Prototype backup exported with saved records and fictional sample fallbacks for empty stores.')
      setStorage(getStorageSnapshot())
    } catch (caught) {
      setError(
        caught instanceof Error
          ? `Backup export failed: ${caught.message}`
          : 'Backup export failed because browser storage could not be read.',
      )
      setMessage('')
    }
  }

  async function importBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setError('')
    setMessage('')
    if (!file.name.toLowerCase().endsWith('.json')) {
      setError('Choose a JSON backup exported by this prototype.')
      return
    }
    if (file.size === 0 || file.size > MAX_BACKUP_SIZE) {
      setError('Backup files must be non-empty and no larger than 20 MiB.')
      return
    }

    setIsImporting(true)
    try {
      const parsed: unknown = JSON.parse(await file.text())
      if (!isSupportedBackup(parsed)) {
        setError('This backup is unsupported or contains invalid demo data. No records were changed.')
        return
      }

      const backup = parsed.data
      const existing = BACKUP_STORAGE_KEYS.some(
        (key) => window.localStorage.getItem(key) !== null,
      )
      if (
        !window.confirm(
          existing
            ? 'Importing this backup replaces all saved demo records and system settings in this browser. Export a copy first if needed. Continue?'
            : 'Import this validated prototype backup into this browser?',
        )
      ) {
        setMessage('Backup import cancelled. Existing data was not changed.')
        return
      }

      const previous = new Map<StorageKey, string | null>()
      for (const key of BACKUP_STORAGE_KEYS) {
        previous.set(key, window.localStorage.getItem(key))
      }
      try {
        for (const key of BACKUP_STORAGE_KEYS) {
          const serialized = backup[key]
          if (serialized === null) window.localStorage.removeItem(key)
          else window.localStorage.setItem(key, serialized)
        }
      } catch (caught) {
        let rollbackFailed = false
        for (const [key, value] of previous) {
          try {
            if (value === null) window.localStorage.removeItem(key)
            else window.localStorage.setItem(key, value)
          } catch {
            rollbackFailed = true
          }
        }
        setError(
          rollbackFailed
            ? 'Backup import failed and the browser could not restore every previous value. Check local storage before continuing.'
            : `Backup import failed; previous values were restored. ${caught instanceof Error ? caught.message : ''}`,
        )
        return
      }

      onImportComplete()
      window.dispatchEvent(new Event(SETTINGS_UPDATED_EVENT))
      window.dispatchEvent(new Event(DEMO_DATA_UPDATED_EVENT))
      setStorage(getStorageSnapshot())
      setMessage('Validated backup imported successfully.')
    } catch (caught) {
      setError(
        caught instanceof SyntaxError
          ? 'The selected file is not valid JSON.'
          : caught instanceof Error
            ? `Backup import failed: ${caught.message}`
            : 'Backup import failed because the file could not be read.',
      )
    } finally {
      setIsImporting(false)
    }
  }

  function clearDemoRecords() {
    if (
      !window.confirm(
        'Clear all locally saved student, lead, application, document, task and employee demo records, along with notifications? This cannot be undone. Company settings and user preferences will be kept.',
      )
    ) {
      setMessage('Clear operation cancelled. No demo records were removed.')
      return
    }

    const previous = new Map<string, string | null>()
    try {
      for (const key of CLEAR_STORAGE_KEYS) {
        previous.set(key, window.localStorage.getItem(key))
      }
      for (const key of CLEAR_STORAGE_KEYS) {
        window.localStorage.removeItem(key)
      }
      window.dispatchEvent(new Event(DEMO_DATA_UPDATED_EVENT))
      setStorage(getStorageSnapshot())
      setError('')
      setMessage('Saved demo records cleared. Modules will show their included fictional samples.')
    } catch (caught) {
      let rollbackFailed = false
      for (const [key, value] of previous) {
        try {
          if (value === null) window.localStorage.removeItem(key)
          else window.localStorage.setItem(key, value)
        } catch {
          rollbackFailed = true
        }
      }
      setError(
        rollbackFailed
          ? 'Clear operation failed and rollback was incomplete. Check the browser storage before continuing.'
          : `Demo records could not be cleared: ${caught instanceof Error ? caught.message : 'browser storage error'}`,
      )
      setMessage('')
    }
  }

  return (
    <section aria-labelledby="data-management-title" className="settings-card">
      <header className="settings-section-heading">
        <div>
          <p className="student-eyebrow">LOCAL DEMO STORAGE</p>
          <h2 id="data-management-title">Data management</h2>
          <p>Export and restore supported browser backups or clear saved demo records and notifications.</p>
        </div>
      </header>

      <div className="settings-storage-summary">
        <span className="settings-storage-icon" aria-hidden="true">DB</span>
        <div>
          <strong>Browser storage status</strong>
          <p>
            {storage.error
              ? `Storage status unavailable: ${storage.error}`
              : `${storage.savedStores} of ${storage.totalStores} module record stores contain saved data · approximately ${formatBytes(storage.sizeBytes)} including settings and notifications`}
          </p>
          <small>Browser localStorage; quota and server synchronization are not available.</small>
        </div>
        <button
          aria-label="Refresh storage status"
          className="settings-text-button"
          onClick={() => setStorage(getStorageSnapshot())}
          type="button"
        >
          Refresh
        </button>
      </div>

      {(error || message) && (
        <div className={error ? 'settings-data-message settings-data-error' : 'settings-data-message'} role={error ? 'alert' : 'status'}>
          {error || message}
          <button
            aria-label="Dismiss data management message"
            onClick={() => {
              setError('')
              setMessage('')
            }}
            type="button"
          >
            ×
          </button>
        </div>
      )}

      <div className="settings-data-actions">
        <article className="settings-data-action">
          <span className="settings-action-kicker">BACKUP</span>
          <h3>Export prototype data</h3>
          <p>Download a versioned JSON backup of saved records, sample fallbacks for empty stores, employees and settings.</p>
          <button className="student-primary-button" onClick={exportBackup} type="button">
            Export backup
          </button>
        </article>
        <article className="settings-data-action">
          <span className="settings-action-kicker">RESTORE</span>
          <h3>Import a supported backup</h3>
          <p>Only backups exported by this prototype are accepted. Existing values require explicit replacement confirmation.</p>
          <label className="student-secondary-button settings-file-button">
            {isImporting ? 'Validating backup…' : 'Choose backup file'}
            <input
              accept=".json,application/json"
              aria-label="Import prototype backup"
              disabled={isImporting}
              onChange={importBackup}
              type="file"
            />
          </label>
        </article>
        <article className="settings-data-action settings-data-action-danger">
          <span className="settings-action-kicker">RESET</span>
          <h3>Clear saved demo records</h3>
          <p>Remove locally saved module records and notifications. Company settings, reusable options and user preferences are retained.</p>
          <button className="settings-danger-button" onClick={clearDemoRecords} type="button">
            Clear demo data
          </button>
        </article>
      </div>

      <aside className="settings-security-note" role="note">
        <strong>Not secure document storage</strong>
        <span>
          Backups may contain fictional documents stored as browser data. Do not upload genuine or
          sensitive student information. Production use requires secure server-side storage,
          authorization and validated backup handling.
        </span>
      </aside>
    </section>
  )
}

export default SettingsDataPanel
