import type { Statistic } from '../data/dashboardData'
import Icon from './Icon'

type StatCardProps = {
  onClick?: () => void
  statistic: Statistic
}

function StatCard({ onClick, statistic }: StatCardProps) {
  const content = (
    <>
      <div className="stat-topline">
        <span className="stat-label">{statistic.label}</span>
        <span className={`stat-icon stat-icon-${statistic.icon}`}>
          <Icon name={statistic.icon} size={19} />
        </span>
      </div>
      <div
        className={`stat-value${statistic.availability === 'available' ? '' : ' stat-value-unavailable'}`}
      >
        {statistic.value}
      </div>
      <div className="stat-bottomline">
        <span className="stat-note">{statistic.note}</span>
        {onClick && <span aria-hidden="true" className="stat-arrow">→</span>}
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
    <article className="stat-card">
      {content}
    </article>
  )
}

export default StatCard
