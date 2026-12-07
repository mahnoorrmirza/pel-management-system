import { useState, type FormEvent } from 'react'
import { educationLevels, studentStatuses } from './studentData'
import { getAssignableEmployeeNames } from '../employees/employeeData'
import { getSystemSettings } from '../settings/systemSettingsData'
import type { StudentFormValues } from './types'

type StudentRegistrationFormProps = {
  onCancel: () => void
  onSave: (values: StudentFormValues) => void
  initialValues?: StudentFormValues
  isEditing?: boolean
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
}: StudentRegistrationFormProps) {
  const [values, setValues] = useState(initialValues)
  const { countries, degreeLevels } = getSystemSettings().configuration
  const employeeOptions = getAssignableEmployeeNames(values.assignedEmployee)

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
                ? 'Update the student’s details in this demo profile.'
                : 'Enter the student’s details to create a demo profile.'}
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
                <span>Assigned employee <b>*</b></span>
                <select
                  name="assignedEmployee"
                  onChange={(event) => setValues({ ...values, assignedEmployee: event.target.value })}
                  required
                  value={values.assignedEmployee}
                >
                  <option disabled value="">Assign an employee</option>
                  {employeeOptions.map((employee) => <option key={employee}>{employee}</option>)}
                </select>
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

          <div className="student-form-actions">
            <span>New IDs follow PEL-2026-0001 format.</span>
            <div>
              <button className="student-secondary-button" onClick={onCancel} type="button">
                Cancel
              </button>
              <button className="student-primary-button" type="submit">
                {isEditing ? 'Save changes' : 'Register student'}
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  )
}

export default StudentRegistrationForm
