import { useState, type FormEvent } from 'react'
import type { FollowUpFormValues } from './types'

type FollowUpFormProps = {
  leadName: string
  onCancel: () => void
  onSave: (values: FollowUpFormValues) => void
}

function FollowUpForm({ leadName, onCancel, onSave }: FollowUpFormProps) {
  const [values, setValues] = useState<FollowUpFormValues>({
    note: '',
    followUpDate: '',
  })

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
        aria-labelledby="lead-followup-title"
        aria-modal="true"
        className="student-form-dialog lead-followup-dialog"
        role="dialog"
      >
        <header className="student-form-header">
          <div>
            <p className="student-eyebrow">CONTACT HISTORY</p>
            <h2 id="lead-followup-title">Log contact with {leadName}</h2>
            <p>Record the conversation and optionally schedule a follow-up.</p>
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
            <legend>Contact notes</legend>
            <div className="student-form-grid">
              <label className="form-field form-field-wide">
                <span>Notes after contacting <b>*</b></span>
                <textarea
                  autoFocus
                  name="note"
                  onChange={(event) => setValues({ ...values, note: event.target.value })}
                  placeholder="Summarize what was discussed and any agreed next steps..."
                  required
                  rows={4}
                  value={values.note}
                />
              </label>
              <label className="form-field form-field-wide">
                <span>Next follow-up date <small>Optional</small></span>
                <input
                  min={new Date().toLocaleDateString('en-CA')}
                  name="followUpDate"
                  onChange={(event) => setValues({ ...values, followUpDate: event.target.value })}
                  type="date"
                  value={values.followUpDate}
                />
              </label>
            </div>
          </fieldset>
          <div className="student-form-actions">
            <span>A missing date clears the current follow-up reminder.</span>
            <div>
              <button className="student-secondary-button" onClick={onCancel} type="button">
                Cancel
              </button>
              <button className="student-primary-button" type="submit">
                Save contact note
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  )
}

export default FollowUpForm
