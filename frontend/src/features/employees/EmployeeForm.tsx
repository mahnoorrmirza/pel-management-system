import { useState, type FormEvent } from 'react'
import {
  employeeDepartments,
  employeeRoles,
  isEmployeeRole,
} from './employeeData'
import type { EmployeeFormValues } from './types'

type EmployeeFormProps = {
  initialValues?: EmployeeFormValues
  isEditing?: boolean
  onCancel: () => void
  onSave: (values: EmployeeFormValues) => string | null
}

const emptyValues: EmployeeFormValues = {
  fullName: '',
  email: '',
  phone: '',
  jobTitle: '',
  department: '',
  joiningDate: '',
  role: 'Employee',
  status: 'Active',
}

function EmployeeForm({
  initialValues = emptyValues,
  isEditing = false,
  onCancel,
  onSave,
}: EmployeeFormProps) {
  const [values, setValues] = useState(initialValues)
  const [formError, setFormError] = useState('')
  const departments =
    values.department && !employeeDepartments.includes(values.department)
      ? [...employeeDepartments, values.department]
      : employeeDepartments

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const error = onSave({
      ...values,
      fullName: values.fullName.trim(),
      email: values.email.trim(),
      phone: values.phone.trim(),
      jobTitle: values.jobTitle.trim(),
      department: values.department.trim(),
    })
    setFormError(error ?? '')
  }

  return (
    <div
      className="student-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel()
      }}
    >
      <section
        aria-labelledby="employee-form-title"
        aria-modal="true"
        className="student-form-dialog employee-form-dialog"
        role="dialog"
      >
        <header className="student-form-header">
          <div>
            <p className="student-eyebrow">EMPLOYEE MANAGEMENT</p>
            <h2 id="employee-form-title">
              {isEditing ? 'Edit employee' : 'Add employee'}
            </h2>
            <p>
              {isEditing
                ? 'Update this fictional demo employee record.'
                : 'Create a fictional employee record for this prototype.'}
            </p>
          </div>
          <button
            aria-label="Close employee form"
            className="student-form-close"
            onClick={onCancel}
            type="button"
          >
            ×
          </button>
        </header>

        <form className="student-form" onSubmit={handleSubmit}>
          <fieldset>
            <legend>Personal &amp; employment details</legend>
            <div className="student-form-grid">
              <label className="form-field form-field-wide">
                <span>Full name <b>*</b></span>
                <input
                  autoComplete="name"
                  maxLength={100}
                  name="fullName"
                  onChange={(event) =>
                    setValues({ ...values, fullName: event.target.value })
                  }
                  required
                  value={values.fullName}
                />
              </label>
              <label className="form-field">
                <span>Email address <b>*</b></span>
                <input
                  autoComplete="email"
                  name="email"
                  onChange={(event) =>
                    setValues({ ...values, email: event.target.value })
                  }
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
                  onChange={(event) =>
                    setValues({ ...values, phone: event.target.value })
                  }
                  required
                  type="tel"
                  value={values.phone}
                />
              </label>
              <label className="form-field">
                <span>Job title <b>*</b></span>
                <input
                  name="jobTitle"
                  onChange={(event) =>
                    setValues({ ...values, jobTitle: event.target.value })
                  }
                  required
                  value={values.jobTitle}
                />
              </label>
              <label className="form-field">
                <span>Department <b>*</b></span>
                <select
                  name="department"
                  onChange={(event) =>
                    setValues({ ...values, department: event.target.value })
                  }
                  required
                  value={values.department}
                >
                  <option disabled value="">Select department</option>
                  {departments.map((department) => (
                    <option key={department}>{department}</option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span>Joining date <b>*</b></span>
                <input
                  name="joiningDate"
                  onChange={(event) =>
                    setValues({ ...values, joiningDate: event.target.value })
                  }
                  required
                  type="date"
                  value={values.joiningDate}
                />
              </label>
              <label className="form-field">
                <span>Role <b>*</b></span>
                <select
                  name="role"
                  onChange={(event) => {
                    if (isEmployeeRole(event.target.value)) {
                      setValues({ ...values, role: event.target.value })
                    }
                  }}
                  required
                  value={values.role}
                >
                  {employeeRoles.map((role) => <option key={role}>{role}</option>)}
                </select>
              </label>
              <label className="form-field">
                <span>Account status <b>*</b></span>
                <select
                  name="status"
                  onChange={(event) => {
                    if (event.target.value === 'Active' || event.target.value === 'Inactive') {
                      setValues({ ...values, status: event.target.value })
                    }
                  }}
                  required
                  value={values.status}
                >
                  <option>Active</option>
                  <option>Inactive</option>
                </select>
              </label>
            </div>
          </fieldset>

          {formError && (
            <p className="employee-form-error" role="alert">{formError}</p>
          )}

          <div className="student-form-actions">
            <span>Employee ID is generated automatically when saved.</span>
            <div>
              <button className="student-secondary-button" onClick={onCancel} type="button">
                Cancel
              </button>
              <button className="student-primary-button" type="submit">
                {isEditing ? 'Save changes' : 'Add employee'}
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  )
}

export default EmployeeForm
