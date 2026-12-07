import { useState, type FormEvent } from 'react'
import {
  getApplicationStatuses,
  isApplicationStatus,
} from './applicationData'
import { getAssignableEmployeeNames } from '../employees/employeeData'
import { getSystemSettings } from '../settings/systemSettingsData'
import type {
  ApplicationFormValues,
} from './types'
import type { Student } from '../students/types'

type ApplicationFormProps = {
  students: Student[]
  onCancel: () => void
  onSave: (values: ApplicationFormValues) => void
  initialValues?: ApplicationFormValues
  isEditing?: boolean
}

const emptyValues: ApplicationFormValues = {
  studentId: '',
  country: '',
  university: '',
  program: '',
  intake: '',
  assignedEmployee: '',
  submissionDate: '',
  status: 'Not Started',
  notes: '',
  applicationDeadline: '',
  documentDeadline: '',
  depositDeadline: '',
}

function ApplicationForm({
  students,
  onCancel,
  onSave,
  initialValues,
  isEditing = false,
}: ApplicationFormProps) {
  const [values, setValues] = useState(initialValues ?? emptyValues)
  const { configuration } = getSystemSettings()
  const applicationStatuses = getApplicationStatuses()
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
        aria-labelledby="application-form-title"
        aria-modal="true"
        className="student-form-dialog"
        role="dialog"
      >
        <header className="student-form-header">
          <div>
            <p className="student-eyebrow">APPLICATION MANAGEMENT</p>
            <h2 id="application-form-title">
              {isEditing ? 'Edit application' : 'Add an application'}
            </h2>
            <p>
              {isEditing
                ? 'Update the student application and its key details.'
                : 'Link the application to a student and capture its key details.'}
            </p>
          </div>
          <button
            aria-label="Close application form"
            className="student-form-close"
            onClick={onCancel}
            type="button"
          >
            ×
          </button>
        </header>

        <form className="student-form" onSubmit={handleSubmit}>
          <fieldset>
            <legend>Student &amp; program</legend>
            <div className="student-form-grid">
              <label className="form-field form-field-wide">
                <span>Student <b>*</b></span>
                <select
                  autoComplete="off"
                  name="studentId"
                  onChange={(event) => {
                    const student = students.find((record) => record.id === event.target.value)
                    const activeEmployees = getAssignableEmployeeNames()
                    setValues({
                      ...values,
                      studentId: event.target.value,
                      country: student?.intendedDestination ?? values.country,
                      assignedEmployee:
                        values.assignedEmployee ||
                        (student && activeEmployees.includes(student.assignedEmployee)
                          ? student.assignedEmployee
                          : ''),
                    })
                  }}
                  required
                  value={values.studentId}
                >
                  <option disabled value="">Select a student</option>
                  {students.map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.fullName} · {student.id}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span>Country <b>*</b></span>
                <select
                  name="country"
                  onChange={(event) => setValues({ ...values, country: event.target.value })}
                  required
                  value={values.country}
                >
                  <option disabled value="">Select a country</option>
                  {configuration.countries.map((country) => (
                    <option key={country}>{country}</option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span>Intake <b>*</b></span>
                <input
                  name="intake"
                  onChange={(event) => setValues({ ...values, intake: event.target.value })}
                  list="application-intake-options"
                  placeholder="e.g. Fall 2027"
                  required
                  value={values.intake}
                />
                <datalist id="application-intake-options">
                  {configuration.intakes.map((intake) => <option key={intake} value={intake} />)}
                </datalist>
              </label>
              <label className="form-field">
                <span>University <b>*</b></span>
                <input
                  list="application-university-options"
                  name="university"
                  onChange={(event) => setValues({ ...values, university: event.target.value })}
                  placeholder="University name"
                  required
                  value={values.university}
                />
                <datalist id="application-university-options">
                  {configuration.universities.map((university) => (
                    <option key={university} value={university} />
                  ))}
                </datalist>
              </label>
              <label className="form-field">
                <span>Degree / program <b>*</b></span>
                <input
                  name="program"
                  onChange={(event) => setValues({ ...values, program: event.target.value })}
                  placeholder="e.g. MSc Data Science"
                  required
                  value={values.program}
                />
              </label>
            </div>
          </fieldset>

          <fieldset>
            <legend>Assignment &amp; status</legend>
            <div className="student-form-grid">
              <label className="form-field">
                <span>Assigned employee <b>*</b></span>
                <select
                  name="assignedEmployee"
                  onChange={(event) =>
                    setValues({ ...values, assignedEmployee: event.target.value })
                  }
                  required
                  value={values.assignedEmployee}
                >
                  <option disabled value="">Assign an employee</option>
                  {employeeOptions.map((employee) => (
                    <option key={employee}>{employee}</option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span>Application status <b>*</b></span>
                <select
                  name="status"
                  onChange={(event) => {
                    if (isApplicationStatus(event.target.value)) {
                      setValues({ ...values, status: event.target.value })
                    }
                  }}
                  required
                  value={values.status}
                >
                  {applicationStatuses.map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span>Application submission date</span>
                <input
                  name="submissionDate"
                  onChange={(event) =>
                    setValues({ ...values, submissionDate: event.target.value })
                  }
                  type="date"
                  value={values.submissionDate}
                />
              </label>
            </div>
          </fieldset>

          <fieldset>
            <legend>Important deadlines</legend>
            <div className="student-form-grid">
              <label className="form-field">
                <span>Application deadline</span>
                <input
                  name="applicationDeadline"
                  onChange={(event) =>
                    setValues({ ...values, applicationDeadline: event.target.value })
                  }
                  type="date"
                  value={values.applicationDeadline}
                />
              </label>
              <label className="form-field">
                <span>Document deadline</span>
                <input
                  name="documentDeadline"
                  onChange={(event) =>
                    setValues({ ...values, documentDeadline: event.target.value })
                  }
                  type="date"
                  value={values.documentDeadline}
                />
              </label>
              <label className="form-field">
                <span>Tuition deposit deadline</span>
                <input
                  name="depositDeadline"
                  onChange={(event) =>
                    setValues({ ...values, depositDeadline: event.target.value })
                  }
                  type="date"
                  value={values.depositDeadline}
                />
              </label>
            </div>
          </fieldset>

          <fieldset>
            <legend>Application notes</legend>
            <label className="form-field form-field-wide">
              <span>Notes <small>Optional</small></span>
              <textarea
                name="notes"
                onChange={(event) => setValues({ ...values, notes: event.target.value })}
                placeholder="Add context or next steps for the assigned employee..."
                rows={3}
                value={values.notes}
              />
            </label>
          </fieldset>

          <div className="student-form-actions">
            <span>Application ID is generated when the record is saved.</span>
            <div>
              <button className="student-secondary-button" onClick={onCancel} type="button">
                Cancel
              </button>
              <button className="student-primary-button" type="submit">
                Save application
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  )
}

export default ApplicationForm
