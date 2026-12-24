import type { DashboardSummary } from '../data/dashboardData'

const SEGMENT_COLORS = [
  '#2A57A3',
  '#B8923A',
  '#7C8DA8',
  '#1B7550',
  '#9A5B00',
  '#5B3FA8',
  '#0B8A8A',
  '#B3392F',
]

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

  const totalCount = Math.max(
    1,
    overview.breakdown.reduce((sum, item) => sum + item.count, 0),
  )

  return (
    <section aria-labelledby="applications-title" className="panel applications-panel">
      <div className="panel-heading">
        <div>
          <h2 id="applications-title">Application status</h2>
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
          <strong>No applications yet.</strong>
          <p>Once applications are created, status breakdowns and upcoming 30-day deadlines will appear here.</p>
          <button className="pel-text-action" onClick={onOpenApplications} type="button">
            Go to applications <span aria-hidden="true">→</span>
          </button>
        </div>
      ) : (
        <div className="pel-app-overview-grid">
          <div className="pel-app-breakdown">
            <div aria-label="Application status distribution" className="pel-seg-bar" role="img">
              {overview.breakdown.map((slice, index) => (
                <span
                  key={slice.status}
                  style={{
                    width: `${(slice.count / totalCount) * 100}%`,
                    backgroundColor: SEGMENT_COLORS[index % SEGMENT_COLORS.length],
                  }}
                  title={`${slice.status}: ${slice.count}`}
                />
              ))}
            </div>
            <div className="pel-seg-legend">
              {overview.breakdown.map((slice, index) => (
                <span key={slice.status}>
                  <i
                    className="pel-seg-dot"
                    style={{
                      backgroundColor: SEGMENT_COLORS[index % SEGMENT_COLORS.length],
                    }}
                  />
                  {slice.status}: <b>{slice.count}</b>
                </span>
              ))}
            </div>
          </div>

          <div className="pel-deadline-list">
            <h3>Draft applications with deadlines soon</h3>
            {deadlines.items.length === 0 ? (
              <p className="pel-muted-note">Nothing due in 30 days.</p>
            ) : (
              <ul>
                {deadlines.items.map((item) => (
                  <li key={item.id}>
                    <div>
                      <strong>{item.studentName}</strong>
                      <span>
                        {item.university} · {item.label}
                      </span>
                    </div>
                    <span className="pel-tone-badge tone-warn">
                      <time>{formatDate(item.dueDate)}</time>
                    </span>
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
