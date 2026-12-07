import type { Application } from '../data/dashboardData'

type ApplicationOverviewProps = {
  applications: Application[]
  onViewAll: () => void
}

function ApplicationOverview({ applications, onViewAll }: ApplicationOverviewProps) {
  return (
    <section aria-labelledby="applications-title" className="panel applications-panel">
      <div className="panel-heading">
        <div>
          <h2 id="applications-title">Application overview</h2>
          <p>Track progress across recent student applications</p>
        </div>
        <button className="text-button" onClick={onViewAll} type="button">
          All applications <span aria-hidden="true">→</span>
        </button>
      </div>

      <div className="table-scroll">
        <table className="applications-table">
          <thead>
            <tr>
              <th scope="col">STUDENT</th>
              <th scope="col">DESTINATION / PROGRAM</th>
              <th scope="col">SUBMITTED</th>
              <th scope="col">STATUS</th>
            </tr>
          </thead>
          <tbody>
            {applications.length > 0 ? (
              applications.map((application) => (
                <tr key={application.reference}>
                  <td>
                    <div className="student-cell">
                      <span className="student-avatar">{application.initials}</span>
                      <span>
                        <strong>{application.student}</strong>
                        <small>{application.reference}</small>
                      </span>
                    </div>
                  </td>
                  <td>
                    <span className="destination-cell">
                      <strong>{application.destination}</strong>
                      <small>{application.program}</small>
                    </span>
                  </td>
                  <td className="submitted-cell">{application.submitted}</td>
                  <td>
                    <span className={`status-pill status-${application.status.toLowerCase().replaceAll(' ', '-')}`}>
                      <span />
                      {application.status}
                    </span>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="empty-table" colSpan={4}>
                  No sample applications match your search.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="panel-footnote">
        Showing fictional sample records <span>·</span> Updated for demonstration
      </div>
    </section>
  )
}

export default ApplicationOverview
