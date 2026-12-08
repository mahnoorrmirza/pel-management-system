function ApplicationOverview() {
  return (
    <section aria-labelledby="applications-title" className="panel applications-panel">
      <div className="panel-heading">
        <div>
          <h2 id="applications-title">Application overview</h2>
          <p>Application records are not available from the backend yet</p>
        </div>
        <span className="connection-status">Not connected</span>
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
            <tr>
              <td className="empty-table" colSpan={4}>
                Application data is not connected. No records are displayed.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="panel-footnote">
        Application metrics and records will appear when backend support is available.
      </div>
    </section>
  )
}

export default ApplicationOverview
