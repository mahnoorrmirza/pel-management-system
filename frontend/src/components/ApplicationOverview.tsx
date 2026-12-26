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

export function ApplicationStatusCard({
  overview,
  onOpenApplications,
}: {
  overview: DashboardSummary['applicationOverview']
  onOpenApplications: () => void
}) {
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
              ? 'You don’t have access to application pipeline data'
              : overview.total === 0
                ? 'No applications yet — add one whenever a student is ready'
                : `${overview.total} application${overview.total === 1 ? '' : 's'} tracked right now`}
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
          <strong>No applications yet</strong>
          <p>Once applications are created, status breakdowns will show up here.</p>
          <button className="pel-text-action" onClick={onOpenApplications} type="button">
            Go to applications <span aria-hidden="true">→</span>
          </button>
        </div>
      ) : (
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
      )}
    </section>
  )
}

export default ApplicationStatusCard

