import type { ReactNode } from 'react'
import type { CountItem, TrendPoint } from './reportData'

const chartColors = ['#c5a15e', '#233955', '#6f8ca8', '#8ba58f', '#b27c76', '#9d91b0']

type ChartPanelProps = {
  title: string
  description?: string
  children: ReactNode
  className?: string
}

type AnalyticsMetricCardProps = {
  label: string
  value: string | number
  caption: string
  tone?: 'navy' | 'gold' | 'green' | 'red'
}

export function AnalyticsMetricCard({
  label,
  value,
  caption,
  tone = 'navy',
}: AnalyticsMetricCardProps) {
  return (
    <article className={`analytics-metric-card analytics-metric-${tone}`}>
      <span className="analytics-metric-label">{label}</span>
      <strong>{value}</strong>
      <span className="analytics-metric-caption">{caption}</span>
    </article>
  )
}

export function ChartPanel({
  title,
  description,
  children,
  className = '',
}: ChartPanelProps) {
  return (
    <section className={`analytics-chart-panel${className ? ` ${className}` : ''}`}>
      <header className="analytics-chart-heading">
        <div>
          <h3>{title}</h3>
          {description && <p>{description}</p>}
        </div>
      </header>
      {children}
    </section>
  )
}

type BarChartProps = {
  items: CountItem[]
  emptyMessage?: string
}

export function BarChart({
  items,
  emptyMessage = 'No records in this date range.',
}: BarChartProps) {
  if (!items.length) {
    return <p className="analytics-chart-empty">{emptyMessage}</p>
  }

  const maximum = Math.max(1, ...items.map((item) => item.value))
  return (
    <div className="analytics-bar-chart">
      {items.map((item) => (
        <div className="analytics-bar-row" key={item.label}>
          <span className="analytics-bar-label" title={item.label}>{item.label}</span>
          <div
            aria-label={`${item.label}: ${item.value}`}
            className="analytics-bar-track"
            role="img"
          >
            <span
              className="analytics-bar-fill"
              style={{ width: `${(item.value / maximum) * 100}%` }}
            />
          </div>
          <strong className="analytics-bar-value">{item.value}</strong>
        </div>
      ))}
    </div>
  )
}

type DonutChartProps = {
  items: CountItem[]
  emptyMessage?: string
}

export function DonutChart({
  items,
  emptyMessage = 'No records in this date range.',
}: DonutChartProps) {
  const visibleItems = items.filter((item) => item.value > 0)
  const total = visibleItems.reduce((sum, item) => sum + item.value, 0)
  if (!total) return <p className="analytics-chart-empty">{emptyMessage}</p>

  const radius = 43
  const circumference = 2 * Math.PI * radius
  const segments = visibleItems.map((item, index) => {
    const length = (item.value / total) * circumference
    const offset = visibleItems
      .slice(0, index)
      .reduce((sum, priorItem) => sum + (priorItem.value / total) * circumference, 0)
    return { item, index, length, offset }
  })

  return (
    <div className="analytics-donut-layout">
      <svg
        aria-label={`Donut chart showing ${total} records`}
        className="analytics-donut"
        role="img"
        viewBox="0 0 120 120"
      >
        <circle
          className="analytics-donut-track"
          cx="60"
          cy="60"
          r={radius}
        />
        {segments.map(({ item, index, length, offset }) => (
          <circle
            className="analytics-donut-segment"
            cx="60"
            cy="60"
            key={item.label}
            r={radius}
            stroke={chartColors[index % chartColors.length]}
            strokeDasharray={`${length} ${circumference - length}`}
            strokeDashoffset={-offset}
            transform="rotate(-90 60 60)"
          />
        ))}
        <text className="analytics-donut-total" textAnchor="middle" x="60" y="58">
          {total}
        </text>
        <text className="analytics-donut-caption" textAnchor="middle" x="60" y="73">
          records
        </text>
      </svg>
      <ul className="analytics-donut-legend">
        {visibleItems.map((item, index) => (
          <li key={item.label}>
            <span
              aria-hidden="true"
              className="analytics-legend-swatch"
              style={{ backgroundColor: chartColors[index % chartColors.length] }}
            />
            <span className="analytics-legend-label" title={item.label}>{item.label}</span>
            <strong>{item.value}</strong>
          </li>
        ))}
      </ul>
    </div>
  )
}

type LineChartProps = {
  points: TrendPoint[]
  emptyMessage?: string
}

export function LineChart({
  points,
  emptyMessage = 'No activity in this date range.',
}: LineChartProps) {
  if (!points.length || points.every((point) => point.value === 0)) {
    return <p className="analytics-chart-empty">{emptyMessage}</p>
  }

  const width = 720
  const height = 220
  const left = 38
  const right = 12
  const top = 14
  const bottom = 35
  const graphWidth = width - left - right
  const graphHeight = height - top - bottom
  const maximum = Math.max(1, ...points.map((point) => point.value))
  const coordinates = points.map((point, index) => ({
    x: points.length === 1 ? left + graphWidth / 2 : left + (index / (points.length - 1)) * graphWidth,
    y: top + graphHeight - (point.value / maximum) * graphHeight,
    ...point,
  }))
  const stride = Math.max(1, Math.ceil(points.length / 6))
  const labels = coordinates.filter(
    (_, index) => index % stride === 0 || index === coordinates.length - 1,
  )

  return (
    <svg
      aria-label={`Line chart with ${points.length} time buckets`}
      className="analytics-line-chart"
      role="img"
      viewBox={`0 0 ${width} ${height}`}
    >
      {[0, 1, 2, 3].map((step) => {
        const y = top + (graphHeight / 3) * step
        const value = Math.round(maximum * (1 - step / 3))
        return (
          <g key={step}>
            <line className="analytics-grid-line" x1={left} x2={width - right} y1={y} y2={y} />
            <text className="analytics-axis-label" textAnchor="end" x={left - 7} y={y + 3}>
              {value}
            </text>
          </g>
        )
      })}
      <polyline
        className="analytics-line-path"
        points={coordinates.map((point) => `${point.x},${point.y}`).join(' ')}
      />
      {coordinates.map((point) => (
        <circle
          className="analytics-line-point"
          cx={point.x}
          cy={point.y}
          key={`${point.label}-${point.x}`}
          r="3.5"
        >
          <title>{`${point.label}: ${point.value}`}</title>
        </circle>
      ))}
      {labels.map((point) => (
        <text
          className="analytics-axis-label"
          key={`${point.label}-${point.x}-label`}
          textAnchor="middle"
          x={point.x}
          y={height - 10}
        >
          {point.label}
        </text>
      ))}
    </svg>
  )
}

