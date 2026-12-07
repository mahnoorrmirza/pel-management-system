import type { Statistic } from '../data/dashboardData'
import Icon from './Icon'

type StatCardProps = {
  statistic: Statistic
  onClick?: () => void
}

function StatCard({ statistic, onClick }: StatCardProps) {
  const content = (
    <>
      <div className="stat-topline">
        <span className="stat-label">{statistic.label}</span>
        <span className={`stat-icon stat-icon-${statistic.icon}`}>
          <Icon name={statistic.icon} size={19} />
        </span>
      </div>
      <div className="stat-value">{statistic.value}</div>
      <div className="stat-bottomline">
        <span className="stat-note">{statistic.note}</span>
        {statistic.trend && (
          <span className={`stat-trend trend-${statistic.trendDirection}`}>
            {statistic.trendDirection === 'up' && <span aria-hidden="true">↗</span>}
            {statistic.trend}
          </span>
        )}
      </div>
    </>
  )

  if (onClick) {
    return (
      <button className="stat-card stat-card-button" onClick={onClick} type="button">
        {content}
      </button>
    )
  }

  return (
    <article className="stat-card">{content}</article>
  )
}

export default StatCard
