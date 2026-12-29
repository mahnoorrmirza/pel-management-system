import type { DashboardActivity } from '../data/dashboardData'
import type { SearchPage } from '../features/global-search/types'

type ActivityFeedProps = {
  activities: DashboardActivity[]
  status: 'available' | 'not_authorized'
  allowedPages?: Set<string>
  onOpenRecord?: (page: SearchPage, id: string) => void
}

const ENTITY_TYPE_TO_PAGE: Record<string, SearchPage> = {
  Student: 'Students',
  Lead: 'Enquiries',
  Application: 'Applications',
  Document: 'Documents',
  Task: 'My Tasks',
}

function formatRelativeTime(value: string): string {
  const timestamp = Date.parse(value)
  if (!Number.isFinite(timestamp)) return 'Time unavailable'

  const seconds = Math.round((timestamp - Date.now()) / 1000)
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
  if (Math.abs(seconds) < 60) return formatter.format(seconds, 'second')
  const minutes = Math.round(seconds / 60)
  if (Math.abs(minutes) < 60) return formatter.format(minutes, 'minute')
  const hours = Math.round(minutes / 60)
  if (Math.abs(hours) < 24) return formatter.format(hours, 'hour')
  return formatter.format(Math.round(hours / 24), 'day')
}

function getInitials(person: string): string {
  return person
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

function ActivityFeed({
  activities,
  status,
  allowedPages,
  onOpenRecord,
}: ActivityFeedProps) {
  return (
    <section aria-labelledby="activity-title" className="panel activity-panel">
      <div className="panel-heading">
        <div>
          <h2 id="activity-title">Recent activity</h2>
          <p>Latest updates relevant to you</p>
        </div>
      </div>

      <div className="activity-list">
        {status === 'not_authorized' ? (
          <div className="pel-empty-state">
            <span aria-hidden="true">◎</span>
            <strong>Activity is restricted</strong>
            <p>Your role doesn’t include recent activity access.</p>
          </div>
        ) : activities.length === 0 ? (
          <div className="pel-empty-state">
            <span aria-hidden="true">◎</span>
            <strong>Nothing new yet</strong>
            <p>Fresh updates will show up here as things move along.</p>
          </div>
        ) : (
          activities.map((activity) => {
            const targetPage = activity.entityType
              ? ENTITY_TYPE_TO_PAGE[activity.entityType]
              : undefined
            const canOpen = Boolean(
              onOpenRecord &&
                targetPage &&
                activity.entityId &&
                (!allowedPages ||
                  (targetPage === 'Documents'
                    ? allowedPages.has('Students')
                    : allowedPages.has(targetPage))),
            )

            return (
              <article className="activity-item" key={activity.id}>
                <span className={`activity-avatar avatar-${activity.tone}`}>
                  {getInitials(activity.person)}
                </span>
                <div className="activity-description">
                  <p>
                    <strong>{activity.person}</strong> {activity.action}{' '}
                    {canOpen && targetPage && activity.entityId ? (
                      <button
                        className="pel-link-btn"
                        onClick={() => onOpenRecord?.(targetPage, activity.entityId!)}
                        style={{ padding: 0, font: 'inherit', fontWeight: 700, textDecoration: 'underline' }}
                        type="button"
                      >
                        {activity.subject}
                      </button>
                    ) : (
                      <b>{activity.subject}</b>
                    )}
                  </p>
                  <span title={new Date(activity.occurredAt).toLocaleString()}>
                    {formatRelativeTime(activity.occurredAt)}
                  </span>
                </div>
              </article>
            )
          })
        )}
      </div>
    </section>
  )
}

export default ActivityFeed
