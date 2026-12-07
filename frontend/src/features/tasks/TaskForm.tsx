import { useState, type FormEvent } from 'react'
import type { ApplicationRecord } from '../applications/types'
import type { Lead } from '../leads/types'
import type { Student } from '../students/types'
import {
  isTaskCategory,
  isTaskPriority,
  isTaskStatus,
  getTaskCategories,
  taskPriorities,
  taskStatuses,
} from './taskData'
import { getAssignableEmployeeNames } from '../employees/employeeData'
import type { TaskFormValues } from './types'

type TaskFormProps = {
  students: Student[]
  leads: Lead[]
  applications: ApplicationRecord[]
  initialValues?: TaskFormValues
  isEditing?: boolean
  onCancel: () => void
  onSave: (values: TaskFormValues) => void
}

const blankValues: TaskFormValues = {
  title: '',
  description: '',
  category: 'Student Follow-up',
  studentId: '',
  leadId: '',
  applicationId: '',
  assignedEmployee: 'Amina Rahman',
  priority: 'Medium',
  dueAt: '',
  status: 'Pending',
  notes: '',
}

function TaskForm({
  students,
  leads,
  applications,
  initialValues,
  isEditing = false,
  onCancel,
  onSave,
}: TaskFormProps) {
  const [values, setValues] = useState(
    () =>
      initialValues ?? {
        ...blankValues,
        assignedEmployee: getAssignableEmployeeNames()[0] ?? '',
      },
  )
  const [formError, setFormError] = useState('')
  const taskCategories = getTaskCategories()
  const employeeOptions = getAssignableEmployeeNames(values.assignedEmployee)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const application = applications.find(
      (record) => record.id === values.applicationId,
    )
    if (application && values.studentId && application.studentId !== values.studentId) {
      setFormError('The selected application belongs to a different student.')
      return
    }

    setFormError('')
    onSave({
      ...values,
      title: values.title.trim(),
      description: values.description.trim(),
      notes: values.notes.trim(),
    })
  }

  return (
    <div
      className="student-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel()
      }}
    >
      <section
        aria-labelledby="task-form-title"
        aria-modal="true"
        className="student-form-dialog task-form-dialog"
        role="dialog"
      >
        <header className="student-form-header">
          <div>
            <p className="student-eyebrow">TASK MANAGEMENT</p>
            <h2 id="task-form-title">{isEditing ? 'Edit task' : 'Create a task'}</h2>
            <p>Assign a task, link relevant records and set its due date.</p>
          </div>
          <button
            aria-label="Close task form"
            className="student-form-close"
            onClick={onCancel}
            type="button"
          >
            ×
          </button>
        </header>

        <form className="student-form" onSubmit={handleSubmit}>
          <fieldset>
            <legend>Task details</legend>
            <div className="student-form-grid">
              <label className="form-field form-field-wide">
                <span>Task title <b>*</b></span>
                <input
                  autoFocus
                  maxLength={120}
                  name="title"
                  onChange={(event) => setValues({ ...values, title: event.target.value })}
                  required
                  value={values.title}
                />
              </label>
              <label className="form-field form-field-wide">
                <span>Description <b>*</b></span>
                <textarea
                  name="description"
                  onChange={(event) => setValues({ ...values, description: event.target.value })}
                  required
                  rows={3}
                  value={values.description}
                />
              </label>
              <label className="form-field">
                <span>Category <b>*</b></span>
                <select
                  name="category"
                  onChange={(event) => {
                    if (isTaskCategory(event.target.value)) {
                      setValues({ ...values, category: event.target.value })
                    }
                  }}
                  required
                  value={values.category}
                >
                  {taskCategories.map((category) => <option key={category}>{category}</option>)}
                </select>
              </label>
              <label className="form-field">
                <span>Priority <b>*</b></span>
                <select
                  name="priority"
                  onChange={(event) => {
                    if (isTaskPriority(event.target.value)) {
                      setValues({ ...values, priority: event.target.value })
                    }
                  }}
                  required
                  value={values.priority}
                >
                  {taskPriorities.map((priority) => <option key={priority}>{priority}</option>)}
                </select>
              </label>
              <label className="form-field">
                <span>Assigned employee <b>*</b></span>
                <select
                  name="assignedEmployee"
                  onChange={(event) => setValues({ ...values, assignedEmployee: event.target.value })}
                  required
                  value={values.assignedEmployee}
                >
                  {employeeOptions.map((employee) => <option key={employee}>{employee}</option>)}
                </select>
              </label>
              <label className="form-field">
                <span>Due date &amp; time <b>*</b></span>
                <input
                  name="dueAt"
                  onChange={(event) => setValues({ ...values, dueAt: event.target.value })}
                  required
                  type="datetime-local"
                  value={values.dueAt}
                />
              </label>
              {isEditing && (
                <label className="form-field">
                  <span>Status <b>*</b></span>
                  <select
                    name="status"
                    onChange={(event) => {
                      if (isTaskStatus(event.target.value)) {
                        setValues({ ...values, status: event.target.value })
                      }
                    }}
                    required
                    value={values.status}
                  >
                    {taskStatuses.map((status) => <option key={status}>{status}</option>)}
                  </select>
                </label>
              )}
            </div>
          </fieldset>

          <fieldset>
            <legend>Related records <small>Optional</small></legend>
            <div className="student-form-grid">
              <label className="form-field">
                <span>Related student</span>
                <select
                  name="studentId"
                  onChange={(event) => {
                    const studentId = event.target.value
                    const linkedApplication = applications.find(
                      (application) => application.id === values.applicationId,
                    )
                    setValues({
                      ...values,
                      studentId,
                      applicationId:
                        linkedApplication && linkedApplication.studentId !== studentId
                          ? ''
                          : values.applicationId,
                    })
                  }}
                  value={values.studentId}
                >
                  <option value="">No student linked</option>
                  {students.map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.fullName} · {student.id}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span>Related lead</span>
                <select
                  name="leadId"
                  onChange={(event) => setValues({ ...values, leadId: event.target.value })}
                  value={values.leadId}
                >
                  <option value="">No lead linked</option>
                  {leads.map((lead) => (
                    <option key={lead.id} value={lead.id}>
                      {lead.fullName} · {lead.id}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-field form-field-wide">
                <span>Related application</span>
                <select
                  name="applicationId"
                  onChange={(event) => {
                    const application = applications.find(
                      (record) => record.id === event.target.value,
                    )
                    setValues({
                      ...values,
                      applicationId: event.target.value,
                      studentId: application?.studentId ?? values.studentId,
                    })
                  }}
                  value={values.applicationId}
                >
                  <option value="">No application linked</option>
                  {applications.map((application) => (
                    <option key={application.id} value={application.id}>
                      {application.id} · {application.studentName} · {application.university}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </fieldset>

          <fieldset>
            <legend>Notes</legend>
            <label className="form-field">
              <span>Task notes <small>Optional</small></span>
              <textarea
                name="notes"
                onChange={(event) => setValues({ ...values, notes: event.target.value })}
                rows={3}
                value={values.notes}
              />
            </label>
          </fieldset>

          {formError && <p className="task-form-error" role="alert">{formError}</p>}

          <div className="student-form-actions">
            <span>Tasks are saved in this browser&apos;s local demo storage.</span>
            <div>
              <button className="student-secondary-button" onClick={onCancel} type="button">
                Cancel
              </button>
              <button className="student-primary-button" type="submit">
                {isEditing ? 'Save changes' : 'Create task'}
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  )
}

export default TaskForm
