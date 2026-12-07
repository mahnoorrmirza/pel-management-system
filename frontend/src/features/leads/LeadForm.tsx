import { useState, type FormEvent } from 'react'
import { getAssignableEmployeeNames } from '../employees/employeeData'
import { getSystemSettings } from '../settings/systemSettingsData'
import type { LeadFormValues } from './types'

type LeadFormProps = {
  onCancel: () => void
  onSave: (values: LeadFormValues) => void
  initialValues?: LeadFormValues
  isEditing?: boolean
}

const emptyValues: LeadFormValues = {
  fullName: '',
  phone: '',
  email: '',
  city: '',
  intendedDestination: '',
  intendedDegree: '',
  preferredSubject: '',
  currentEducation: '',
  academicScore: '',
  englishProficiency: '',
  source: 'Website',
  assignedEmployee: '',
  notes: '',
}

function LeadForm({
  onCancel,
  onSave,
  initialValues,
  isEditing = false,
}: LeadFormProps) {
  const [values, setValues] = useState(initialValues ?? emptyValues)
  const { configuration } = getSystemSettings()
  const employeeOptions = getAssignableEmployeeNames()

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
        aria-labelledby="lead-form-title"
        aria-modal="true"
        className="student-form-dialog"
        role="dialog"
      >
        <header className="student-form-header">
          <div>
            <p className="student-eyebrow">LEADS &amp; ENQUIRIES</p>
            <h2 id="lead-form-title">{isEditing ? 'Edit lead' : 'Add a new lead'}</h2>
            <p>{isEditing ? 'Update the enquiry and assigned advisor.' : 'Capture the enquiry and assign it to a student advisor.'}</p>
          </div>
          <button
            aria-label="Close lead form"
            className="student-form-close"
            onClick={onCancel}
            type="button"
          >
            ×
          </button>
        </header>

        <form className="student-form" onSubmit={handleSubmit}>
          <fieldset>
            <legend>Contact information</legend>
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
              <label className="form-field">
                <span>Lead source <b>*</b></span>
                <select
                  name="source"
                  onChange={(event) => {
                    const source = configuration.leadSources.find((item) => item === event.target.value)
                    if (source) setValues({ ...values, source })
                  }}
                  required
                  value={values.source}
                >
                  {configuration.leadSources.map((source) => <option key={source}>{source}</option>)}
                </select>
              </label>
            </div>
          </fieldset>

          <fieldset>
            <legend>Study plans</legend>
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
                  {configuration.countries.map((destination) => <option key={destination}>{destination}</option>)}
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
                  {configuration.degreeLevels.map((level) => <option key={level}>{level}</option>)}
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
                <span>Current education <b>*</b></span>
                <select
                  name="currentEducation"
                  onChange={(event) => setValues({ ...values, currentEducation: event.target.value })}
                  required
                  value={values.currentEducation}
                >
                  <option disabled value="">Select education level</option>
                  <option>Higher Secondary</option>
                  <option>Bachelor’s</option>
                  <option>Master’s</option>
                  <option>PhD</option>
                  <option>Other</option>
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
              <label className="form-field">
                <span>English proficiency <b>*</b></span>
                <input
                  name="englishProficiency"
                  onChange={(event) => setValues({ ...values, englishProficiency: event.target.value })}
                  placeholder="e.g. IELTS 7.0 or not tested"
                  required
                  value={values.englishProficiency}
                />
              </label>
              <label className="form-field form-field-wide">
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
            </div>
          </fieldset>

          <fieldset>
            <legend>Additional notes</legend>
            <label className="form-field form-field-wide">
              <span>Notes <small>Optional</small></span>
              <textarea
                name="notes"
                onChange={(event) => setValues({ ...values, notes: event.target.value })}
                placeholder="Add context about the enquiry or preferred intake..."
                rows={3}
                value={values.notes}
              />
            </label>
          </fieldset>

          <div className="student-form-actions">
            <span>{isEditing ? 'Changes are saved to the existing lead record.' : 'Lead ID is generated when the enquiry is saved.'}</span>
            <div>
              <button className="student-secondary-button" onClick={onCancel} type="button">
                Cancel
              </button>
              <button className="student-primary-button" type="submit">
                Save lead
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  )
}

export default LeadForm
