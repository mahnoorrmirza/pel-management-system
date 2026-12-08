import type { Statistic } from '../data/dashboardData'
import Icon from './Icon'

type StatCardProps = { statistic: Statistic }

function StatCard({ statistic }: StatCardProps) {
  return (
    <article className="stat-card">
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
      </div>
    </article>
  )
}

export default StatCard
