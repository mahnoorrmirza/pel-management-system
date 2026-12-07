import { useState } from 'react'
import {
  APPLICATION_STORAGE_KEY,
  isApplicationRecord,
} from '../applications/applicationData'
import { DOCUMENT_STORAGE_KEY, isDocumentRecord } from '../documents/documentData'
import { LEAD_STORAGE_KEY, isLeadRecord } from '../leads/leadData'
import { STUDENT_STORAGE_KEY, isStudentRecord } from '../students/studentData'
import { isTaskStore, TASK_STORAGE_KEY } from '../tasks/taskData'
import {
  configurationOptionGroups,
  DEFAULT_SYSTEM_SETTINGS,
  type SystemConfiguration,
  type SystemSettingsStore,
} from './systemSettingsData'

type SettingsOptionsPanelProps = {
  settings: SystemSettingsStore
  onSave: (settings: SystemSettingsStore) => boolean
}

function toFieldRecords<T extends object>(records: T[]): Record<string, unknown>[] {
  return records.map((record) => {
    const fields: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(record)) fields[key] = value
    return fields
  })
}

function readStoredRecords(key: string): Record<string, unknown>[] {
  const serialized = window.localStorage.getItem(key)
  if (serialized === null) return []
  const parsed: unknown = JSON.parse(serialized)

  if (key === STUDENT_STORAGE_KEY) {
    if (!Array.isArray(parsed) || !parsed.every(isStudentRecord)) {
      throw new Error('Stored student records are invalid; custom options were not removed.')
    }
    return toFieldRecords(parsed)
  }
  if (key === LEAD_STORAGE_KEY) {
    if (!Array.isArray(parsed) || !parsed.every(isLeadRecord)) {
      throw new Error('Stored lead records are invalid; custom options were not removed.')
    }
    return toFieldRecords(parsed)
  }
  if (key === APPLICATION_STORAGE_KEY) {
    if (!Array.isArray(parsed) || !parsed.every(isApplicationRecord)) {
      throw new Error('Stored application records are invalid; custom options were not removed.')
    }
    return toFieldRecords(parsed)
  }
  if (key === DOCUMENT_STORAGE_KEY) {
    if (!Array.isArray(parsed) || !parsed.every(isDocumentRecord)) {
      throw new Error('Stored document records are invalid; custom options were not removed.')
    }
    return toFieldRecords(parsed)
  }
  if (!isTaskStore(parsed)) {
    throw new Error('Stored task records are invalid; custom options were not removed.')
  }
  return toFieldRecords(parsed.tasks)
}

function getOptionUsageCount(key: keyof SystemConfiguration, value: string) {
  try {
    const students = readStoredRecords(STUDENT_STORAGE_KEY)
    const leads = readStoredRecords(LEAD_STORAGE_KEY)
    const applications = readStoredRecords(APPLICATION_STORAGE_KEY)
    const documents = readStoredRecords(DOCUMENT_STORAGE_KEY)
    const tasks = readStoredRecords(TASK_STORAGE_KEY)

    switch (key) {
      case 'countries':
        return [
          ...students.filter((record) => record.intendedDestination === value),
          ...leads.filter((record) => record.intendedDestination === value),
          ...applications.filter((record) => record.country === value),
        ].length
      case 'degreeLevels':
        return [
          ...students.filter(
            (record) =>
              record.intendedDegree === value || record.educationLevel === value,
          ),
          ...leads.filter(
            (record) =>
              record.intendedDegree === value || record.currentEducation === value,
          ),
        ].length
      case 'universities':
        return applications.filter((record) => record.university === value).length
      case 'intakes':
        return applications.filter((record) => record.intake === value).length
      case 'applicationStatuses':
        return applications.reduce((count, record) => {
          const history = Array.isArray(record.statusHistory)
            ? record.statusHistory
            : []
          const historyMatches = history.filter(
            (entry: unknown) =>
              typeof entry === 'object' &&
              entry !== null &&
              'status' in entry &&
              entry.status === value,
          ).length
          return count + Number(record.status === value) + historyMatches
        }, 0)
      case 'leadSources':
        return leads.filter((record) => record.source === value).length
      case 'leadStatuses':
        return leads.filter((record) => record.status === value).length
      case 'documentCategories':
        return documents.filter((record) => record.category === value).length
      case 'taskCategories':
        return tasks.filter((record) => record.category === value).length
    }
    return 0
  } catch (error) {
    return error instanceof Error ? error.message : 'Stored records could not be checked.'
  }
}

function SettingsOptionsPanel({ settings, onSave }: SettingsOptionsPanelProps) {
  const [values, setValues] = useState<Record<string, string>>({})
  const [error, setError] = useState('')

  function addOption(key: keyof SystemConfiguration, label: string) {
    const value = (values[key] ?? '').trim()
    const currentOptions = settings.configuration[key]
    if (!value) {
      setError(`Enter a value for ${label.toLowerCase()}.`)
      return
    }
    if (value.length > 120) {
      setError('Options must be 120 characters or fewer.')
      return
    }
    if (currentOptions.some((option) => option.toLowerCase() === value.toLowerCase())) {
      setError(`${value} already exists in ${label.toLowerCase()}.`)
      return
    }
    if (currentOptions.length >= 100) {
      setError(`${label} is limited to 100 options.`)
      return
    }

    const next: SystemSettingsStore = {
      ...settings,
      configuration: {
        ...settings.configuration,
        [key]: [...currentOptions, value],
      },
    }
    if (onSave(next)) {
      setValues((current) => ({ ...current, [key]: '' }))
      setError('')
    }
  }

  function removeOption(key: keyof SystemConfiguration, value: string) {
    const defaultOptions = DEFAULT_SYSTEM_SETTINGS.configuration[key]
    if (defaultOptions.some((option) => option.toLowerCase() === value.toLowerCase())) {
      setError('Built-in options cannot be removed.')
      return
    }

    const usage = getOptionUsageCount(key, value)
    if (typeof usage === 'string') {
      setError(usage)
      return
    }
    if (usage > 0) {
      setError(`“${value}” is used by ${usage} stored record${usage === 1 ? '' : 's'} and cannot be removed.`)
      return
    }

    const next: SystemSettingsStore = {
      ...settings,
      configuration: {
        ...settings.configuration,
        [key]: settings.configuration[key].filter((option) => option !== value),
      },
    }
    if (onSave(next)) setError('')
  }

  return (
    <section aria-labelledby="application-options-title" className="settings-card">
      <header className="settings-section-heading">
        <div>
          <p className="student-eyebrow">SHARED FORM OPTIONS</p>
          <h2 id="application-options-title">Application configuration</h2>
          <p>Add options used across the related module forms and filters.</p>
        </div>
      </header>
      {error && <p className="settings-inline-error" role="alert">{error}</p>}
      <div className="settings-option-groups">
        {configurationOptionGroups.map((group) => {
          const options = settings.configuration[group.key]
          const defaultOptions = DEFAULT_SYSTEM_SETTINGS.configuration[group.key]
          const inputId = `settings-option-${group.key}`

          return (
            <section aria-labelledby={`${inputId}-title`} className="settings-option-group" key={group.key}>
              <header>
                <div>
                  <h3 id={`${inputId}-title`}>{group.label}</h3>
                  <p>{group.description}</p>
                </div>
                <span>{options.length} options</span>
              </header>
              <ul className="settings-option-list">
                {options.map((option) => {
                  const isBuiltIn = defaultOptions.some(
                    (defaultOption) => defaultOption.toLowerCase() === option.toLowerCase(),
                  )
                  return (
                    <li key={option}>
                      <span>{option}</span>
                      {isBuiltIn ? (
                        <small className="settings-option-lock">Built-in</small>
                      ) : (
                        <button
                          aria-label={`Remove ${option} from ${group.label}`}
                          className="settings-option-remove"
                          onClick={() => removeOption(group.key, option)}
                          type="button"
                        >
                          Remove
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
              <div className="settings-option-add">
                <label className="sr-only" htmlFor={inputId}>Add {group.label.toLowerCase()} option</label>
                <input
                  id={inputId}
                  maxLength={120}
                  onChange={(event) =>
                    setValues((current) => ({
                      ...current,
                      [group.key]: event.target.value,
                    }))
                  }
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      addOption(group.key, group.label)
                    }
                  }}
                  placeholder={`Add ${group.label.toLowerCase()}...`}
                  value={values[group.key] ?? ''}
                />
                <button
                  className="student-secondary-button"
                  disabled={options.length >= 100}
                  onClick={() => addOption(group.key, group.label)}
                  type="button"
                >
                  Add option
                </button>
              </div>
            </section>
          )
        })}
      </div>
      <p className="settings-inline-note">
        Built-in values are protected. Added values can be removed only when no stored records use them.
      </p>
    </section>
  )
}

export default SettingsOptionsPanel
