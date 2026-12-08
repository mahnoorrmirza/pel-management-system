import { useState, type FormEvent } from 'react'
import { educationLevels, studentStatuses } from './studentOptions'
import { getSystemSettings } from '../settings/systemSettingsData'
import type { StudentFormValues } from './types'

type StudentRegistrationFormProps = {
  onCancel: () => void
  onSave: (values: StudentFormValues) => void | Promise<void>
  initialValues?: StudentFormValues
  isEditing?: boolean
  isSaving?: boolean
  error?: string | null
}

const emptyValues: StudentFormValues = {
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
  assignedEmployee: '',
  notes: '',
}

function StudentRegistrationForm({
  onCancel,
  onSave,
  initialValues = emptyValues,
  isEditing = false,
  isSaving = false,
  error = null,
}: StudentRegistrationFormProps) {
  const [values, setValues] = useState(initialValues)
  const { countries, degreeLevels } = getSystemSettings().configuration

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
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
              <label className="form-field form-field-wide">
                <span>Full name <b>*</b></span>
                <input
                  autoComplete="name"
                  name="fullName"
                  onChange={(event) => setValues({ ...values, fullName: event.target.value })}
                  placeholder="e.g. Hira Ahmed"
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
                  {educationLevels.map((level) => <option key={level}>{level}</option>)}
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
                  {countries.map((destination) => <option key={destination}>{destination}</option>)}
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
                  {degreeLevels.map((level) => <option key={level}>{level}</option>)}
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
                <input
                  aria-readonly="true"
                  name="assignedEmployee"
                  readOnly
                  value={values.assignedEmployee || 'Unassigned'}
                />
                <small>Assignment is not available in this form. Existing assignments are left unchanged.</small>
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
                    {studentStatuses.map((status) => <option key={status}>{status}</option>)}
                  </select>
                </label>
              )}
            </div>
          </fieldset>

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

          {error && (
            <div className="student-storage-message" role="alert">
              {error}
            </div>
          )}

          <div className="student-form-actions">
            <span>Student reference numbers are generated by the server.</span>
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
