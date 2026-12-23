import { useState, type CSSProperties } from 'react'
import type { DashboardSummary } from '../data/dashboardData'

type DashboardSnapshotProps = {
  onNavigate: (page: string) => void
  summary: DashboardSummary
}

const metricConfig = [
  { key: 'totalStudents', label: 'Students', page: 'Students' },
  { key: 'activeApplications', label: 'Applications', page: 'Applications' },
  { key: 'newEnquiries', label: 'Enquiries', page: 'Leads & Enquiries' },
  { key: 'visaApproved', label: 'Visa approved', page: 'Students' },
] as const

function DashboardSnapshot({ onNavigate, summary }: DashboardSnapshotProps) {
  const [selected, setSelected] = useState<(typeof metricConfig)[number]['key']>(
    'totalStudents',
  )
  const available = metricConfig.map((metric) => {
    const result = summary.metrics[metric.key]
    return {
      ...metric,
      value: result.status === 'available' ? result.value : null,
    }
  })
  const maximum = Math.max(
    1,
    ...available.map((metric) => metric.value ?? 0),
  )
  const selectedMetric = available.find((metric) => metric.key === selected)

  return (
    <section aria-labelledby="snapshot-title" className="pel-chart-card">
      <header className="pel-panel-header">
        <div>
          <p className="pel-panel-eyebrow">LIVE ORGANIZATION SNAPSHOT</p>
          <h2 id="snapshot-title">Portfolio pulse</h2>
          <p>Current connected records across the core workflow.</p>
        </div>
        <span className="pel-live-badge">
          <i /> API connected
        </span>
      </header>
      <div className="pel-chart-layout">
        <div aria-label="Organization metric chart" className="pel-bar-chart">
          {available.map((metric) => {
            const percentage =
              metric.value === null ? 0 : Math.max(8, (metric.value / maximum) * 100)
            return (
              <button
                aria-label={`${metric.label}: ${
                  metric.value === null ? 'unavailable' : metric.value
                }`}
                className={`pel-chart-bar${selected === metric.key ? ' is-selected' : ''}`}
                disabled={metric.value === null}
                key={metric.key}
                onClick={() => {
                  setSelected(metric.key)
                  onNavigate(metric.page)
                }}
                style={{ '--bar-size': `${percentage}%` } as CSSProperties}
                type="button"
              >
                <span className="pel-chart-bar-label">{metric.label}</span>
                <span className="pel-chart-bar-track">
                  <i />
                </span>
                <strong>{metric.value ?? '—'}</strong>
              </button>
            )
          })}
        </div>
        <div className="pel-chart-detail" aria-live="polite">
          <span>Selected metric</span>
          <strong>{selectedMetric?.label}</strong>
          <b>{selectedMetric?.value ?? 'Unavailable'}</b>
          <p>
            {selectedMetric?.value === null
              ? 'This metric is not available to your account.'
              : 'Select a metric to open its corresponding workspace.'}
          </p>
        </div>
      </div>
    </section>
  )
}

export default DashboardSnapshot
