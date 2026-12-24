import type { DashboardSummary } from '../data/dashboardData'

function ApplicationOverview({
  overview,
  deadlines,
  onOpenApplications,
}: {
  overview: DashboardSummary['applicationOverview']
  deadlines: DashboardSummary['upcomingDeadlines']
  onOpenApplications: () => void
}) {
  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

  const maxCount = Math.max(1, ...overview.breakdown.map((item) => item.count))

  return (
    <section aria-labelledby="applications-title" className="panel applications-panel">
      <div className="panel-heading">
        <div>
          <h2 id="applications-title">Application overview</h2>
          <p>
            {overview.status === 'not_authorized'
              ? 'You do not have access to application pipeline data'
              : overview.total === 0
                ? 'No applications yet — add one when a student is ready'
                : `${overview.total} application${overview.total === 1 ? '' : 's'} across your workspace`}
          </p>
        </div>
        <button className="pel-text-action" onClick={onOpenApplications} type="button">
          Open applications <span aria-hidden="true">→</span>
        </button>
      </div>

      {overview.status === 'not_authorized' ? (
        <div className="pel-empty-state">
          <strong>Access restricted</strong>
          <p>Your role doesn’t include application pipeline access.</p>
        </div>
      ) : overview.breakdown.length === 0 ? (
        <div className="application-pipeline-empty">
          <strong>Nothing here yet.</strong>
          <p>Once applications are created, status breakdowns and upcoming 30-day deadlines will appear here.</p>
          <button className="pel-text-action" onClick={onOpenApplications} type="button">
            Go to applications <span aria-hidden="true">→</span>
          </button>
        </div>
      ) : (
        <div className="pel-app-overview-grid">
          <div className="pel-app-breakdown">
            {overview.breakdown.map((slice) => {
              const pct = Math.max(6, Math.round((slice.count / maxCount) * 100))
              return (
                <div className="pel-breakdown-row" key={slice.status}>
                  <span className="pel-breakdown-label">{slice.status}</span>
                  <span className="pel-breakdown-track">
                    <i style={{ width: `${pct}%` }} />
                  </span>
                  <strong className="pel-breakdown-count">{slice.count}</strong>
                </div>
              )
            })}
          </div>

          <div className="pel-deadline-list">
            <h3>Draft deadlines (next 30 days)</h3>
            {deadlines.items.length === 0 ? (
              <p className="pel-muted-note">You’re all caught up — no draft deadlines in the next 30 days.</p>
            ) : (
              <ul>
                {deadlines.items.map((item) => (
                  <li key={item.id}>
                    <div>
                      <strong>{item.university}</strong>
                      <span>
                        {item.studentName} · {item.label}
                      </span>
                    </div>
                    <time>{formatDate(item.dueDate)}</time>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

export default ApplicationOverview
