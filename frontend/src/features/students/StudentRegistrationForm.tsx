import { useState, type FormEvent } from 'react'
import type {
  AssignableEmployeeApiRecord,
  CustomFieldApiRecord,
} from '../../api/apiClient'
import { useAuth } from '../../auth/AuthContext'
import { formatAssignedLabel } from '../../components/ui/ownershipLabel'
import { useWorkspaceSettings } from '../../settings/WorkspaceSettingsContext'
import { educationLevels, studentStatuses } from './studentOptions'
import type { StudentFormValues } from './types'

type StudentRegistrationFormProps = {
  onCancel: () => void
  onSave: (values: StudentFormValues) => void | Promise<void>
  initialValues?: StudentFormValues
  employees?: AssignableEmployeeApiRecord[]
  canAssign?: boolean
  isEditing?: boolean
  isSaving?: boolean
  error?: string | null
}

const DEFAULT_COUNTRIES = [
  'United Kingdom',
  'Canada',
  'Australia',
  'United States',
  'Germany',
  'Ireland',
  'New Zealand',
  'Italy',
  'France',
  'Sweden',
]

const DEFAULT_DEGREE_LEVELS = [
  'Foundation',
  'Diploma',
  'Bachelor’s',
  'Master’s',
  'PhD',
]

const emptyValues: StudentFormValues = {
  reference: '',
  fullName: '',
  email: '',
  phone: '',
  dateOfBirth: '',
  city: '',
  educationLevel: '',
  previousQualification: '',
  academicScore: '',
  intendedDestination: '',
  intendedDegree: '',
  preferredSubject: '',
  assignedEmployeeId: null,
  assignedEmployee: '',
  notes: '',
  customFields: {},
}

function StudentRegistrationForm({
  onCancel,
  onSave,
  initialValues = emptyValues,
  employees = [],
  canAssign = false,
  isEditing = false,
  isSaving = false,
  error = null,
}: StudentRegistrationFormProps) {
  const { state } = useAuth()
  const { getActiveOptions, getActiveStudentFields } = useWorkspaceSettings()
  const [values, setValues] = useState<StudentFormValues>({
    ...emptyValues,
    ...initialValues,
    customFields: { ...(initialValues.customFields ?? {}) },
  })
  const [validationError, setValidationError] = useState<string | null>(null)

  const configuredCountries = getActiveOptions('COUNTRIES')
  const countries = configuredCountries.length > 0 ? configuredCountries : DEFAULT_COUNTRIES
  const configuredDegrees = getActiveOptions('DEGREE_LEVELS')
  const degreeLevels = configuredDegrees.length > 0 ? configuredDegrees : DEFAULT_DEGREE_LEVELS
  const customFieldDefs = getActiveStudentFields()
  const activeEmployees = employees.filter((e) => e.status === 'ACTIVE')

  function setCustomFieldValue(key: string, nextValue: unknown) {
    setValues((prev) => ({
      ...prev,
      customFields: {
        ...prev.customFields,
        [key]: nextValue,
      },
    }))
  }

  function renderCustomField(field: CustomFieldApiRecord) {
    const rawValue = values.customFields[field.key]
    if (field.fieldType === 'TEXTAREA') {
      return (
        <label className="form-field form-field-wide" key={field.key}>
          <span>{field.label} {field.required && <b>*</b>}</span>
          <textarea
            onChange={(e) => setCustomFieldValue(field.key, e.target.value)}
            required={field.required}
            rows={2}
            value={typeof rawValue === 'string' ? rawValue : ''}
          />
        </label>
      )
    }
    if (field.fieldType === 'CHECKBOX') {
      return (
        <label className="form-field" key={field.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <input
            checked={Boolean(rawValue)}
            onChange={(e) => setCustomFieldValue(field.key, e.target.checked)}
            required={field.required}
            type="checkbox"
          />
          <span>{field.label} {field.required && <b>*</b>}</span>
        </label>
      )
    }
    if (field.fieldType === 'SELECT') {
      return (
        <label className="form-field" key={field.key}>
          <span>{field.label} {field.required && <b>*</b>}</span>
          <select
            onChange={(e) => setCustomFieldValue(field.key, e.target.value)}
            required={field.required}
            value={typeof rawValue === 'string' ? rawValue : ''}
          >
            <option value="">Select {field.label.toLowerCase()}…</option>
            {(field.options ?? []).map((opt) => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
        </label>
      )
    }
    if (field.fieldType === 'MULTI_SELECT') {
      const selectedValues = Array.isArray(rawValue)
        ? rawValue.map((item) => String(item))
        : []
      return (
        <div className="form-field form-field-wide" key={field.key}>
          <span>{field.label} {field.required && <b>*</b>}</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 6 }}>
            {(field.options ?? []).map((opt) => {
              const checked = selectedValues.includes(opt)
              return (
                <label key={opt} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 400 }}>
                  <input
                    checked={checked}
                    onChange={(e) => {
                      const next = e.target.checked
                        ? [...selectedValues, opt]
                        : selectedValues.filter((v) => v !== opt)
                      setCustomFieldValue(field.key, next)
                    }}
                    type="checkbox"
                  />
                  <span>{opt}</span>
                </label>
              )
            })}
          </div>
        </div>
      )
    }

    const inputType =
      field.fieldType === 'NUMBER'
        ? 'number'
        : field.fieldType === 'DATE'
          ? 'date'
          : field.fieldType === 'EMAIL'
            ? 'email'
            : field.fieldType === 'PHONE'
              ? 'tel'
              : field.fieldType === 'URL'
                ? 'url'
                : 'text'

    return (
      <label className="form-field" key={field.key}>
        <span>{field.label} {field.required && <b>*</b>}</span>
        <input
          onChange={(e) =>
            setCustomFieldValue(
              field.key,
              field.fieldType === 'NUMBER'
                ? e.target.value === ''
                  ? ''
                  : Number(e.target.value)
                : e.target.value,
            )
          }
          required={field.required}
          type={inputType}
          value={rawValue === undefined || rawValue === null ? '' : String(rawValue)}
        />
      </label>
    )
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setValidationError(null)
    for (const field of customFieldDefs) {
      if (field.required && field.fieldType === 'MULTI_SELECT') {
        const selected = values.customFields[field.key]
        if (!Array.isArray(selected) || selected.length === 0) {
          setValidationError(`Please select at least one option for "${field.label}".`)
          return
        }
      }
    }
    onSave(values)
  }

  return (
    <div
      className="student-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel()
      }}
    >
      <section
        aria-labelledby="student-form-title"
        aria-modal="true"
        className="student-form-dialog"
        role="dialog"
      >
        <header className="student-form-header">
          <div>
            <p className="student-eyebrow">STUDENT MANAGEMENT</p>
            <h2 id="student-form-title">
              {isEditing ? 'Edit student profile' : 'Register a student'}
            </h2>
            <p>
              {isEditing
                ? 'Update the student’s details in the organization record.'
                : 'Enter the student’s details to create an organization record.'}
            </p>
          </div>
          <button
            aria-label="Close registration form"
            className="student-form-close"
            onClick={onCancel}
            type="button"
          >
            ×
          </button>
        </header>

        <form className="student-form" onSubmit={handleSubmit}>
          <fieldset>
            <legend>Personal information</legend>
            <div className="student-form-grid">
              <label className="form-field">
                <span>Student ID / Serial number <small>Optional</small></span>
                <input
                  maxLength={32}
                  name="reference"
                  onChange={(event) => setValues({ ...values, reference: event.target.value })}
                  pattern="^$|^[A-Za-z0-9][A-Za-z0-9._/-]{1,31}$"
                  placeholder="Leave blank to auto-generate"
                  title="2–32 characters: letters, numbers, dots, underscores, slashes, or hyphens."
                  value={values.reference ?? ''}
                />
              </label>
              <label className="form-field">
                <span>Full name <b>*</b></span>
                <input
                  autoComplete="name"
                  name="fullName"
                  onChange={(event) => setValues({ ...values, fullName: event.target.value })}
                  placeholder="Full name"
                  required
                  value={values.fullName}
                />
              </label>
              <label className="form-field">
                <span>Email address <b>*</b></span>
                <input
                  autoComplete="email"
                  name="email"
                  onChange={(event) => setValues({ ...values, email: event.target.value })}
                  placeholder="name@example.com"
                  required
                  type="email"
                  value={values.email}
                />
              </label>
              <label className="form-field">
                <span>Phone number <b>*</b></span>
                <input
                  autoComplete="tel"
                  name="phone"
                  onChange={(event) => setValues({ ...values, phone: event.target.value })}
                  placeholder="+92 300 000 0000"
                  required
                  type="tel"
                  value={values.phone}
                />
              </label>
              <label className="form-field">
                <span>Date of birth <b>*</b></span>
                <input
                  name="dateOfBirth"
                  onChange={(event) => setValues({ ...values, dateOfBirth: event.target.value })}
                  required
                  type="date"
                  value={values.dateOfBirth}
                />
              </label>
              <label className="form-field">
                <span>City <b>*</b></span>
                <input
                  autoComplete="address-level2"
                  name="city"
                  onChange={(event) => setValues({ ...values, city: event.target.value })}
                  placeholder="City"
                  required
                  value={values.city}
                />
              </label>
            </div>
          </fieldset>

          <fieldset>
            <legend>Academic background</legend>
            <div className="student-form-grid">
              <label className="form-field">
                <span>Education level <b>*</b></span>
                <select
                  name="educationLevel"
                  onChange={(event) => setValues({ ...values, educationLevel: event.target.value })}
                  required
                  value={values.educationLevel}
                >
                  <option disabled value="">Select education level</option>
                  {educationLevels.map((level) => <option key={level} value={level}>{level}</option>)}
                </select>
              </label>
              <label className="form-field">
                <span>Academic percentage / CGPA <b>*</b></span>
                <input
                  name="academicScore"
                  onChange={(event) => setValues({ ...values, academicScore: event.target.value })}
                  placeholder="e.g. 3.65 CGPA or 82%"
                  required
                  value={values.academicScore}
                />
              </label>
              <label className="form-field form-field-wide">
                <span>Previous qualification <b>*</b></span>
                <input
                  name="previousQualification"
                  onChange={(event) => setValues({ ...values, previousQualification: event.target.value })}
                  placeholder="Qualification, subject and institution"
                  required
                  value={values.previousQualification}
                />
              </label>
            </div>
          </fieldset>

          <fieldset>
            <legend>Study preferences &amp; assignment</legend>
            <div className="student-form-grid">
              <label className="form-field">
                <span>Intended destination <b>*</b></span>
                <select
                  name="intendedDestination"
                  onChange={(event) => setValues({ ...values, intendedDestination: event.target.value })}
                  required
                  value={values.intendedDestination}
                >
                  <option disabled value="">Select destination</option>
                  {values.intendedDestination && !countries.includes(values.intendedDestination) && (
                    <option value={values.intendedDestination}>{values.intendedDestination}</option>
                  )}
                  {countries.map((destination) => <option key={destination} value={destination}>{destination}</option>)}
                </select>
              </label>
              <label className="form-field">
                <span>Intended degree <b>*</b></span>
                <select
                  name="intendedDegree"
                  onChange={(event) => setValues({ ...values, intendedDegree: event.target.value })}
                  required
                  value={values.intendedDegree}
                >
                  <option disabled value="">Select degree</option>
                  {values.intendedDegree && !degreeLevels.includes(values.intendedDegree) && (
                    <option value={values.intendedDegree}>{values.intendedDegree}</option>
                  )}
                  {degreeLevels.map((level) => <option key={level} value={level}>{level}</option>)}
                </select>
              </label>
              <label className="form-field">
                <span>Preferred subject <b>*</b></span>
                <input
                  name="preferredSubject"
                  onChange={(event) => setValues({ ...values, preferredSubject: event.target.value })}
                  placeholder="e.g. Data Science"
                  required
                  value={values.preferredSubject}
                />
              </label>
              <label className="form-field">
                <span>Assigned employee</span>
                {canAssign && activeEmployees.length > 0 ? (
                  <select
                    name="assignedEmployeeId"
                    onChange={(event) => {
                      const id = event.target.value || null
                      const emp = activeEmployees.find((e) => e.id === id)
                      setValues({
                        ...values,
                        assignedEmployeeId: id,
                        assignedEmployee: emp ? `${emp.firstName} ${emp.lastName}` : '',
                      })
                    }}
                    value={values.assignedEmployeeId ?? ''}
                  >
                    <option value="">Unassigned</option>
                    {activeEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.firstName} {emp.lastName}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    aria-readonly="true"
                    name="assignedEmployee"
                    readOnly
                    value={(() => {
                      const perms = state.user?.permissions ?? []
                      const defaultsToSelf =
                        !isEditing &&
                        !values.assignedEmployeeId &&
                        !perms.includes('students.view.all') &&
                        !perms.includes('students.view.team') &&
                        perms.includes('students.view.assigned')
                      if (defaultsToSelf) return 'Assigned to you'
                      return formatAssignedLabel(
                        values.assignedEmployeeId,
                        values.assignedEmployee,
                        state.user?.id,
                      )
                    })()}
                  />
                )}
              </label>
              {isEditing && (
                <label className="form-field">
                  <span>Current status <b>*</b></span>
                  <select
                    name="status"
                    onChange={(event) => {
                      const status = studentStatuses.find(
                        (candidate) => candidate === event.target.value,
                      )
                      if (status) setValues({ ...values, status })
                    }}
                    required
                    value={values.status ?? 'New enquiry'}
                  >
                    {studentStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
                  </select>
                </label>
              )}
            </div>
          </fieldset>

          {customFieldDefs.length > 0 && (
            <fieldset>
              <legend>Custom fields</legend>
              <div className="student-form-grid">
                {customFieldDefs.map(renderCustomField)}
              </div>
            </fieldset>
          )}

          <fieldset>
            <legend>Additional notes</legend>
            <label className="form-field form-field-wide">
              <span>Notes <small>Optional</small></span>
              <textarea
                name="notes"
                onChange={(event) => setValues({ ...values, notes: event.target.value })}
                placeholder="Add helpful context for the assigned employee..."
                rows={3}
                value={values.notes}
              />
            </label>
          </fieldset>

          {(validationError || error) && (
            <div className="student-storage-message" role="alert">
              {validationError || error}
            </div>
          )}

          <div className="student-form-actions">
            <span>Leave Student ID blank to auto-generate the next serial number.</span>
            <div>
              <button
                className="student-secondary-button"
                disabled={isSaving}
                onClick={onCancel}
                type="button"
              >
                Cancel
              </button>
              <button className="student-primary-button" disabled={isSaving} type="submit">
                {isSaving
                  ? 'Saving…'
                  : isEditing
                    ? 'Save changes'
                    : 'Register student'}
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  )
}

export default StudentRegistrationForm
