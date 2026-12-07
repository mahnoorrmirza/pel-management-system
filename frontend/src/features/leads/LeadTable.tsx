import { formatLeadDate, getLeadStatuses, isFollowUpOverdue } from './leadData'
import type { Lead, LeadStatus } from './types'

type LeadTableProps = {
  leads: Lead[]
  onSelectLead: (leadId: string) => void
  onChangeStatus: (leadId: string, status: LeadStatus) => void
}

function LeadTable({ leads, onSelectLead, onChangeStatus }: LeadTableProps) {
  const leadStatuses = getLeadStatuses()

  if (leads.length === 0) {
    return (
      <div className="student-empty-state">
        <span className="student-empty-icon" aria-hidden="true">⌕</span>
        <strong>No leads match these filters</strong>
        <p>Try a different search or clear one of the selected filters.</p>
      </div>
    )
  }

  return (
    <div className="lead-table-scroll">
      <table className="lead-table">
        <thead>
          <tr>
            <th scope="col">LEAD</th>
            <th scope="col">CONTACT</th>
            <th scope="col">CITY</th>
            <th scope="col">DESTINATION / DEGREE</th>
            <th scope="col">SOURCE</th>
            <th scope="col">ASSIGNED TO</th>
            <th scope="col">ENQUIRY DATE</th>
            <th scope="col">FOLLOW-UP</th>
            <th scope="col">STATUS</th>
            <th scope="col"><span className="sr-only">Open lead</span></th>
          </tr>
        </thead>
        <tbody>
          {leads.map((lead) => {
            const overdue = isFollowUpOverdue(lead)

            return (
              <tr key={lead.id}>
                <td>
                  <div className="student-table-person">
                    <span className="student-row-avatar lead-row-avatar">
                      {lead.fullName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')}
                    </span>
                    <span>
                      <button
                        className="student-name-link"
                        onClick={() => onSelectLead(lead.id)}
                        type="button"
                      >
                        {lead.fullName}
                      </button>
                      <small>{lead.id}</small>
                    </span>
                  </div>
                </td>
                <td>
                  <div className="student-contact-cell">
                    <span>{lead.phone}</span>
                    <small>{lead.email}</small>
                  </div>
                </td>
                <td>{lead.city}</td>
                <td>
                  <span className="lead-destination-cell">
                    <strong>{lead.intendedDestination}</strong>
                    <small>{lead.intendedDegree}</small>
                  </span>
                </td>
                <td>{lead.source}</td>
                <td>{lead.assignedEmployee}</td>
                <td>{formatLeadDate(lead.enquiryDate)}</td>
                <td>
                  {lead.followUpDate ? (
                    <span className={`lead-followup-date${overdue ? ' lead-followup-overdue' : ''}`}>
                      {overdue && <span className="lead-overdue-mark">!</span>}
                      {formatLeadDate(lead.followUpDate)}
                      {overdue && <small>Overdue</small>}
                    </span>
                  ) : (
                    <span className="lead-no-followup">Not scheduled</span>
                  )}
                </td>
                <td>
                  {lead.status === 'Converted' ? (
                    <span className={`lead-status-pill lead-status-${lead.status.toLowerCase().replaceAll(' ', '-')}`}>
                      <span />
                      {lead.status}
                    </span>
                  ) : (
                    <select
                      aria-label={`Change status for ${lead.fullName}`}
                      className={`lead-status-select lead-status-${lead.status.toLowerCase().replaceAll(' ', '-')}`}
                      onChange={(event) => {
                        const status = leadStatuses.find(
                          (candidate) =>
                            candidate !== 'Converted' &&
                            candidate === event.target.value,
                        )
                        if (status) onChangeStatus(lead.id, status)
                      }}
                      value={lead.status}
                    >
                      {leadStatuses
                        .filter((status) => status !== 'Converted')
                        .map((status) => <option key={status}>{status}</option>)}
                    </select>
                  )}
                </td>
                <td>
                  <button
                    aria-label={`Open ${lead.fullName} lead`}
                    className="student-row-open"
                    onClick={() => onSelectLead(lead.id)}
                    type="button"
                  >
                    →
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export default LeadTable
