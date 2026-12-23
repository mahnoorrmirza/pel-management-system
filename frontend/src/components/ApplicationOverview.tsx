function ApplicationOverview({
  onOpenApplications,
}: {
  onOpenApplications: () => void
}) {
  return (
    <section aria-labelledby="applications-title" className="panel applications-panel">
      <div className="panel-heading">
        <div>
          <h2 id="applications-title">Application overview</h2>
          <p>Application records are not available from the backend yet</p>
        </div>
        <span className="connection-status">Not connected</span>
      </div>

      <div className="application-pipeline-empty">
        <div className="application-pipeline-steps" aria-hidden="true">
          {['Draft', 'Submitted', 'Review', 'Offer', 'Visa'].map((stage, index) => (
            <span key={stage}>
              <i>{index + 1}</i>
              <b>{stage}</b>
            </span>
          ))}
        </div>
        <strong>No application pipeline data yet</strong>
        <p>
          The dashboard API does not currently expose application records.
          Open the applications workspace to continue with the available local workflow.
        </p>
        <button className="pel-text-action" onClick={onOpenApplications} type="button">
          Open applications <span aria-hidden="true">→</span>
        </button>
      </div>
    </section>
  )
}

export default ApplicationOverview
