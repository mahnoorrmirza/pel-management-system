import { useState, type FormEvent } from 'react'
import type { Lead } from '../leads/types'
import type { Student } from '../students/types'
import {
  followUpInteractionTypes,
} from './taskData'
import { getAssignableEmployeeNames } from '../employees/employeeData'
import type {
  FollowUpFormValues,
  TaskRecord,
} from './types'

type FollowUpFormProps = {
  students: Student[]
  leads: Lead[]
  tasks: TaskRecord[]
  initialTaskId?: string
  initialStudentId?: string
  initialLeadId?: string
  onCancel: () => void
  onSave: (values: FollowUpFormValues) => void
}

function FollowUpForm({
  students,
  leads,
  tasks,
  initialTaskId = '',
  initialStudentId = '',
  initialLeadId = '',
  onCancel,
  onSave,
}: FollowUpFormProps) {
  const [values, setValues] = useState<FollowUpFormValues>({
    taskId: initialTaskId,
    studentId: initialStudentId,
    leadId: initialLeadId,
    interactionType: 'Call',
    employee: getAssignableEmployeeNames()[0] ?? '',
    notes: '',
    nextFollowUpAt: '',
  })
  const [formError, setFormError] = useState('')
  const employeeOptions = getAssignableEmployeeNames(values.employee)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!values.studentId && !values.leadId) {
      setFormError('Link this interaction to an existing student or lead.')
      return
    }

    setFormError('')
    onSave({ ...values, notes: values.notes.trim() })
  }

  return (
    <div
      className="student-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel()
      }}
    >
      <section
        aria-labelledby="followup-form-title"
        aria-modal="true"
        className="student-form-dialog task-form-dialog"
        role="dialog"
      >
        <header className="student-form-header">
          <div>
            <p className="student-eyebrow">CONTACT HISTORY</p>
            <h2 id="followup-form-title">Log a follow-up</h2>
            <p>Record the interaction and schedule the next contact if needed.</p>
          </div>
          <button
            aria-label="Close follow-up form"
            className="student-form-close"
            onClick={onCancel}
            type="button"
          >
            ×
          </button>
        </header>

        <form className="student-form" onSubmit={handleSubmit}>
          <fieldset>
            <legend>Interaction details</legend>
            <div className="student-form-grid">
              <label className="form-field">
                <span>Interaction type <b>*</b></span>
                <select
                  name="interactionType"
                  onChange={(event) => {
                    const interactionType = followUpInteractionTypes.find(
                      (type) => type === event.target.value,
                    )
                    if (interactionType) {
                      setValues({ ...values, interactionType })
                    }
                  }}
                  required
                  value={values.interactionType}
                >
                  {followUpInteractionTypes.map((type) => <option key={type}>{type}</option>)}
                </select>
              </label>
              <label className="form-field">
                <span>Recorded by <b>*</b></span>
                <select
                  name="employee"
                  onChange={(event) => setValues({ ...values, employee: event.target.value })}
                  required
                  value={values.employee}
                >
                  {employeeOptions.map((employee) => <option key={employee}>{employee}</option>)}
                </select>
              </label>
              <label className="form-field form-field-wide">
                <span>Related task <small>Optional</small></span>
                <select
                  name="taskId"
                  onChange={(event) => {
                    const task = tasks.find((record) => record.id === event.target.value)
                    setValues({
                      ...values,
                      taskId: event.target.value,
                      studentId: task?.studentId ?? values.studentId,
                      leadId: task?.leadId ?? values.leadId,
                    })
                  }}
                  value={values.taskId}
                >
                  <option value="">No task linked</option>
                  {tasks.map((task) => (
                    <option key={task.id} value={task.id}>
                      {task.id} · {task.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span>Related student <small>Student or lead required</small></span>
                <select
                  name="studentId"
                  onChange={(event) => setValues({ ...values, studentId: event.target.value })}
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
                <span>Follow-up notes <b>*</b></span>
                <textarea
                  autoFocus
                  name="notes"
                  onChange={(event) => setValues({ ...values, notes: event.target.value })}
                  required
                  rows={4}
                  value={values.notes}
                />
              </label>
              <label className="form-field form-field-wide">
                <span>Next follow-up date &amp; time <small>Optional</small></span>
                <input
                  name="nextFollowUpAt"
                  onChange={(event) => setValues({ ...values, nextFollowUpAt: event.target.value })}
                  type="datetime-local"
                  value={values.nextFollowUpAt}
                />
              </label>
            </div>
          </fieldset>

          {formError && <p className="task-form-error" role="alert">{formError}</p>}

          <div className="student-form-actions">
            <span>Interaction time is recorded when the note is saved.</span>
            <div>
              <button className="student-secondary-button" onClick={onCancel} type="button">
                Cancel
              </button>
              <button className="student-primary-button" type="submit">
                Save follow-up
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  )
}

export default FollowUpForm
