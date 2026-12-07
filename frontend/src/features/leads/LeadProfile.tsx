import { formatLeadDate, getLeadStatuses, isFollowUpOverdue } from './leadData'
import { formatSystemDateTime } from '../settings/systemSettingsData'
import type { Lead, LeadStatus } from './types'

type LeadProfileProps = {
  lead: Lead
  onBack: () => void
  onChangeStatus: (status: LeadStatus) => void
  onLogFollowUp: () => void
  onConvert: () => void
  onEdit: () => void
  onDelete: () => void
}

function formatContactDate(value: string) {
  return formatSystemDateTime(value)
}

function LeadProfile({
  lead,
  onBack,
  onChangeStatus,
  onLogFollowUp,
  onConvert,
  onEdit,
  onDelete,
}: LeadProfileProps) {
  const overdue = isFollowUpOverdue(lead)
  const leadStatuses = getLeadStatuses()

  return (
    <section aria-labelledby="lead-profile-title" className="student-profile">
      <button className="student-back-button" onClick={onBack} type="button">
        <span aria-hidden="true">←</span> Back to leads
      </button>

      <header className="student-profile-heading">
        <div className="student-profile-identity">
          <span className="student-profile-avatar lead-profile-avatar">
            {lead.fullName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')}
          </span>
          <div>
            <p className="student-eyebrow">LEAD PROFILE</p>
            <h1 id="lead-profile-title">{lead.fullName}</h1>
            <span className="student-profile-id">{lead.id}</span>
          </div>
        </div>
        <div className="lead-profile-actions">
          <button className="student-secondary-button" onClick={onEdit} type="button">
            Edit lead
          </button>
          <button className="student-delete-button" onClick={onDelete} type="button">
            Delete lead
          </button>
          {lead.status === 'Converted' ? (
            <span className="lead-status-pill lead-status-converted">
              <span />
              Converted
            </span>
          ) : (
            <select
              aria-label={`Lead status for ${lead.fullName}`}
              className={`lead-status-select lead-status-${lead.status.toLowerCase().replaceAll(' ', '-')}`}
              onChange={(event) => {
                const status = leadStatuses.find(
                  (candidate) =>
                    candidate !== 'Converted' && candidate === event.target.value,
                )
                if (status) onChangeStatus(status)
              }}
              value={lead.status}
            >
              {leadStatuses
                .filter((status) => status !== 'Converted')
                .map((status) => <option key={status}>{status}</option>)}
            </select>
          )}
          <button className="student-secondary-button" onClick={onLogFollowUp} type="button">
            Log contact / follow-up
          </button>
          {lead.status !== 'Converted' && (
            <button className="student-primary-button" onClick={onConvert} type="button">
              Convert to student
            </button>
          )}
        </div>
      </header>

      {lead.status === 'Converted' && lead.conversion && (
        <div className="lead-conversion-banner" role="status">
          Converted to student <strong>{lead.conversion.studentId}</strong> on{' '}
          {formatLeadDate(lead.conversion.convertedAt)} by {lead.conversion.convertedBy}.
        </div>
      )}

      <div className="student-profile-grid">
        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Contact information</h2>
            <span>LEAD DETAILS</span>
          </div>
          <dl className="student-detail-grid">
            <div><dt>Phone number</dt><dd>{lead.phone}</dd></div>
            <div><dt>Email address</dt><dd>{lead.email}</dd></div>
            <div><dt>City</dt><dd>{lead.city}</dd></div>
            <div><dt>Lead source</dt><dd>{lead.source}</dd></div>
          </dl>
        </section>

        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Study preferences</h2>
            <span>INTENDED STUDY</span>
          </div>
          <dl className="student-detail-grid">
            <div><dt>Destination</dt><dd>{lead.intendedDestination}</dd></div>
            <div><dt>Intended degree</dt><dd>{lead.intendedDegree}</dd></div>
            <div><dt>Preferred subject</dt><dd>{lead.preferredSubject}</dd></div>
            <div><dt>Current education</dt><dd>{lead.currentEducation}</dd></div>
            <div><dt>Academic result</dt><dd>{lead.academicScore}</dd></div>
            <div><dt>English proficiency</dt><dd>{lead.englishProficiency}</dd></div>
          </dl>
        </section>

        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Assignment &amp; follow-up</h2>
            <span>OWNERSHIP</span>
          </div>
          <div className="lead-profile-assignee">
            <span className="student-assignee-avatar">
              {lead.assignedEmployee.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')}
            </span>
            <div>
              <strong>{lead.assignedEmployee}</strong>
              <small>Assigned employee</small>
            </div>
          </div>
          <div className="student-registration-line">
            <span>Enquiry date</span>
            <strong>{formatLeadDate(lead.enquiryDate)}</strong>
          </div>
          <div className="student-registration-line">
            <span>Next follow-up</span>
            {lead.followUpDate ? (
              <strong className={overdue ? 'lead-profile-overdue' : ''}>
                {formatLeadDate(lead.followUpDate)}{overdue ? ' · Overdue' : ''}
              </strong>
            ) : (
              <strong>Not scheduled</strong>
            )}
          </div>
        </section>

        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Enquiry notes</h2>
            <span>ADVISOR CONTEXT</span>
          </div>
          <p className={`student-profile-note${lead.notes ? '' : ' student-profile-note-empty'}`}>
            {lead.notes || 'No enquiry notes have been added.'}
          </p>
        </section>

        <section className="student-profile-card student-profile-applications">
          <div className="student-card-heading">
            <h2>Contact history</h2>
            <span>{lead.contactHistory.length} ENTRIES</span>
          </div>
          {lead.contactHistory.length ? (
            <ol className="student-activity-timeline">
              {lead.contactHistory.map((contact) => (
                <li key={contact.id}>
                  <span className="student-timeline-dot" />
                  <div className="lead-contact-record">
                    <p><strong>{contact.employee}</strong> {contact.note}</p>
                    <time>{formatContactDate(contact.contactedAt)}</time>
                    {contact.followUpDate && (
                      <small>
                        Follow-up scheduled for {formatLeadDate(contact.followUpDate)}
                      </small>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <div className="student-profile-empty">
              No contact has been logged yet.
            </div>
          )}
        </section>
      </div>
    </section>
  )
}

export default LeadProfile
