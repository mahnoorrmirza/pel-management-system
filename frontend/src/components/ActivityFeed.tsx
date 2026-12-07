import type { Activity } from '../data/dashboardData'

type ActivityFeedProps = {
  activities: Activity[]
  onViewReports: () => void
  onViewTasks: () => void
}

function ActivityFeed({ activities, onViewReports, onViewTasks }: ActivityFeedProps) {
  return (
    <section aria-labelledby="activity-title" className="panel activity-panel">
      <div className="panel-heading">
        <div>
          <h2 id="activity-title">Recent activity</h2>
          <p>Latest updates from your team</p>
        </div>
        <button className="text-button" onClick={onViewReports} type="button">
          Reports
        </button>
      </div>

      <div className="activity-list">
        {activities.map((activity) => (
          <article className="activity-item" key={`${activity.initials}-${activity.time}`}>
            <span className={`activity-avatar avatar-${activity.tone}`}>
              {activity.initials}
            </span>
            <div className="activity-description">
              <p>
                <strong>{activity.person}</strong> {activity.action}{' '}
                <b>{activity.subject}</b>
              </p>
              <span>{activity.time}</span>
            </div>
          </article>
        ))}
      </div>
      <button className="activity-all-button" onClick={onViewTasks} type="button">
        View tasks & follow-ups <span aria-hidden="true">→</span>
      </button>
    </section>
  )
}

export default ActivityFeed
