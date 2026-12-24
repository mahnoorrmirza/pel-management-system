import { useCallback, useEffect, useState } from 'react'
import { apiClient, type ReportsSummaryApi } from '../../api/apiClient'
import './Reports.css'

function BreakdownCard({
  title,
  items,
}: {
  title: string
  items: { label: string; count: number }[]
}) {
  const max = Math.max(1, ...items.map((i) => i.count))
  return (
    <section className="pel-table-card" style={{ padding: 20 }}>
      <h2 style={{ margin: '0 0 14px', fontSize: 16 }}>{title}</h2>
      {items.length === 0 ? (
        <p className="pel-muted-note">Nothing here yet.</p>
      ) : (
        items.map((item) => (
          <div className="pel-breakdown-row" key={item.label}>
            <span className="pel-breakdown-label">{item.label.replaceAll('_', ' ')}</span>
            <span className="pel-breakdown-track">
              <i style={{ width: `${Math.max(6, Math.round((item.count / max) * 100))}%` }} />
            </span>
            <strong className="pel-breakdown-count">{item.count}</strong>
          </div>
        ))
      )}
    </section>
  )
}

export default function ReportsAnalytics() {
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [report, setReport] = useState<ReportsSummaryApi | null>(null)
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState<'' | 'xlsx' | 'csv' | 'pdf'>('')
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setReport(await apiClient.getReportsSummary(dateFrom || undefined, dateTo || undefined))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Give it another try.')
    } finally {
      setLoading(false)
    }
  }, [dateFrom, dateTo])

  async function handleExport(format: 'xlsx' | 'csv' | 'pdf') {
    setExporting(format)
    setError('')
    try {
      const { blob, filename } = await apiClient.downloadExport(
        'reports',
        format,
        dateFrom || undefined,
        dateTo || undefined,
      )
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed. Please try again.')
    } finally {
      setExporting('')
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  return (
    <div className="pel-module-shell">
      <header className="leads-header">
        <div>
          <p className="pel-panel-eyebrow">ANALYTICS</p>
          <h1>Reports</h1>
          <p>Live database metrics scoped to your role and reporting team.</p>
        </div>
        <div className="leads-header-actions">
          <input aria-label="From date" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          <input aria-label="To date" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          <button
            className="pel-secondary-action"
            disabled={Boolean(exporting)}
            onClick={() => void handleExport('xlsx')}
            type="button"
          >
            {exporting === 'xlsx' ? 'Exporting…' : 'Excel'}
          </button>
          <button
            className="pel-secondary-action"
            disabled={Boolean(exporting)}
            onClick={() => void handleExport('csv')}
            type="button"
          >
            {exporting === 'csv' ? 'Exporting…' : 'CSV'}
          </button>
          <button
            className="pel-secondary-action"
            disabled={Boolean(exporting)}
            onClick={() => void handleExport('pdf')}
            type="button"
          >
            {exporting === 'pdf' ? 'Exporting…' : 'PDF'}
          </button>
          <button className="pel-secondary-action" onClick={() => void load()} type="button">Refresh</button>
        </div>
      </header>

      {error && <div className="pel-inline-alert is-error" role="alert">{error}</div>}

      {loading ? (
        <div className="pel-empty-state"><strong>Loading reports…</strong></div>
      ) : !report ? (
        <div className="pel-empty-state"><strong>Nothing here yet.</strong></div>
      ) : (
        <>
          <section className="pel-kpi-grid">
            <div className="pel-table-card" style={{ padding: 18 }}>
              <span className="pel-muted-note">Total students</span>
              <h2 style={{ margin: '6px 0 0', fontSize: 28 }}>{report.overview.totalStudents}</h2>
            </div>
            <div className="pel-table-card" style={{ padding: 18 }}>
              <span className="pel-muted-note">Enquiries</span>
              <h2 style={{ margin: '6px 0 0', fontSize: 28 }}>{report.overview.totalLeads}</h2>
            </div>
            <div className="pel-table-card" style={{ padding: 18 }}>
              <span className="pel-muted-note">Conversion rate</span>
              <h2 style={{ margin: '6px 0 0', fontSize: 28 }}>{report.overview.conversionRate}%</h2>
            </div>
            <div className="pel-table-card" style={{ padding: 18 }}>
              <span className="pel-muted-note">Overdue tasks</span>
              <h2 style={{ margin: '6px 0 0', fontSize: 28 }}>{report.overview.overdueTasks}</h2>
            </div>
          </section>

          <div className="pel-roles-grid" style={{ marginTop: 18 }}>
            <BreakdownCard title="Applications by status" items={report.applicationsByStatus} />
            <BreakdownCard title="Applications by country" items={report.applicationsByCountry} />
            <BreakdownCard title="Enquiries by source" items={report.leadsBySource} />
            <BreakdownCard title="Visa progress" items={report.applicationsByVisaStatus} />
            <BreakdownCard title="Documents by status" items={report.documentsByStatus} />
            <BreakdownCard title="Tasks by status" items={report.tasksByStatus} />
          </div>

          <section className="pel-table-card" style={{ marginTop: 18, padding: 20 }}>
            <h2 style={{ margin: '0 0 12px', fontSize: 16 }}>Team workload</h2>
            {report.employeeWorkload.length === 0 ? (
              <p className="pel-muted-note">No team members in scope.</p>
            ) : (
              <div className="pel-table-wrap">
                <table className="pel-data-table">
                  <thead>
                    <tr><th>Employee</th><th>Students</th><th>Applications</th><th>Open tasks</th></tr>
                  </thead>
                  <tbody>
                    {report.employeeWorkload.map((row) => (
                      <tr key={row.id}>
                        <td><strong>{row.name}</strong><small>{row.jobTitle ?? ''}</small></td>
                        <td>{row.students}</td>
                        <td>{row.applications}</td>
                        <td>{row.openTasks}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
