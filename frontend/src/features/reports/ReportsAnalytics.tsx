import { useEffect, useMemo, useState } from 'react'
import {
  AnalyticsMetricCard,
  BarChart,
  ChartPanel,
  DonutChart,
  LineChart,
} from './AnalyticsCharts'
import {
  buildReportView,
  formatReportDate,
  formatReportNumber,
  getDateRange,
  isReportDatePreset,
  isValidDateRange,
  loadReportRecords,
  reportDateOptions,
} from './reportData'
import type { DatePreset } from './reportData'
import './Reports.css'

type ExportKind =
  | 'summary'
  | 'students'
  | 'leads'
  | 'applications'
  | 'documents'
  | 'tasks'
  | 'employees'

type ReportsAnalyticsProps = {
  searchQuery: string
}

const exportOptions: { value: ExportKind; label: string }[] = [
  { value: 'summary', label: 'Summary metrics' },
  { value: 'students', label: 'Student records' },
  { value: 'leads', label: 'Lead records' },
  { value: 'applications', label: 'Application records' },
  { value: 'documents', label: 'Document records' },
  { value: 'tasks', label: 'Task records' },
  { value: 'employees', label: 'Employee performance' },
]

function csvCell(value: string | number) {
  let text = String(value ?? '')
  if (/^[=+\-@]/.test(text)) text = `'${text}`
  return `"${text.replaceAll('"', '""')}"`
}

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const csv = [
    headers.map(csvCell).join(','),
    ...rows.map((row) => row.map(csvCell).join(',')),
  ].join('\r\n')
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

function getExportRows(
  kind: ExportKind,
  view: ReturnType<typeof buildReportView>,
  start: string,
  end: string,
): { headers: string[]; rows: Array<Array<string | number>> } {
  switch (kind) {
    case 'students':
      return {
        headers: [
          'Student ID',
          'Full name',
          'Email',
          'Registration date',
          'Destination',
          'Education level',
          'Intended degree',
          'Assigned employee',
          'Current status',
        ],
        rows: view.students.map((student) => [
          student.id,
          student.fullName,
          student.email,
          student.registrationDate,
          student.intendedDestination,
          student.educationLevel,
          student.intendedDegree,
          student.assignedEmployee,
          student.status,
        ]),
      }
    case 'leads':
      return {
        headers: [
          'Lead ID',
          'Full name',
          'Email',
          'Enquiry date',
          'Destination',
          'Intended degree',
          'Lead source',
          'Assigned employee',
          'Current status',
          'Converted student ID',
          'Conversion date',
        ],
        rows: view.leads.map((lead) => [
          lead.id,
          lead.fullName,
          lead.email,
          lead.enquiryDate,
          lead.intendedDestination,
          lead.intendedDegree,
          lead.source,
          lead.assignedEmployee,
          lead.status,
          lead.conversion?.studentId ?? '',
          lead.conversion?.convertedAt ?? '',
        ]),
      }
    case 'applications':
      return {
        headers: [
          'Application ID',
          'Student ID',
          'Student name',
          'Country',
          'University',
          'Program',
          'Intake',
          'Created date',
          'Submission date',
          'Assigned employee',
          'Current status',
        ],
        rows: view.applications.map((application) => [
          application.id,
          application.studentId,
          application.studentName,
          application.country,
          application.university,
          application.program,
          application.intake,
          application.createdAt,
          application.submissionDate,
          application.assignedEmployee,
          application.status,
        ]),
      }
    case 'documents':
      return {
        headers: [
          'Document ID',
          'File name',
          'Student ID',
          'Student name',
          'Category',
          'Upload date',
          'Uploaded by',
          'Status',
        ],
        rows: view.documents.map((document) => [
          document.id,
          document.fileName,
          document.studentId,
          document.studentName,
          document.category,
          document.uploadedAt,
          document.uploadedBy,
          document.status,
        ]),
      }
    case 'tasks':
      return {
        headers: [
          'Task ID',
          'Title',
          'Category',
          'Due date',
          'Assigned employee',
          'Priority',
          'Status',
        ],
        rows: view.tasks.map((task) => [
          task.id,
          task.title,
          task.category,
          task.dueAt,
          task.assignedEmployee,
          task.priority,
          task.status,
        ]),
      }
    case 'employees':
      return {
        headers: [
          'Employee ID',
          'Employee name',
          'Department',
          'Role',
          'Account status',
          'Students assigned',
          'Leads handled',
          'Applications managed',
          'Tasks completed',
          'Pending tasks',
          'Overdue tasks',
          'Follow-up activity',
        ],
        rows: view.employeeMetrics.map((metric) => [
          metric.employee.id,
          metric.employee.fullName,
          metric.employee.department,
          metric.employee.role,
          metric.employee.status,
          metric.studentsAssigned,
          metric.leadsHandled,
          metric.applicationsManaged,
          metric.tasksCompleted,
          metric.pendingTasks,
          metric.overdueTasks,
          metric.followUpActivity,
        ]),
      }
    case 'summary':
    default:
      return {
        headers: ['Metric', 'Value', 'Date filter / basis'],
        rows: [
          ['Registered students', view.students.length, `Registration date ${start} to ${end}`],
          ['Leads / enquiries', view.leads.length, `Enquiry date ${start} to ${end}`],
          [
            'Lead-to-student conversion rate',
            `${view.conversionRate}% (${view.convertedLeads}/${view.leads.length})`,
            `Enquiry cohort ${start} to ${end}; converted when the lead has a conversion record`,
          ],
          ['Applications created', view.applications.length, `Creation date ${start} to ${end}`],
          ['Applications submitted', view.submittedApplications.length, `Submission date ${start} to ${end}`],
          ['Offers received', view.offersReceived, `Current status of applications created ${start} to ${end}`],
          ['Rejected applications', view.rejectedApplications, `Current status of applications created ${start} to ${end}`],
          ['Visa-approved students', view.visaApprovedStudents, `Current status of students registered ${start} to ${end}`],
          ['Pending tasks', view.pendingTasks.length, `Pending task due date ${start} to ${end}`],
          ['Completed tasks', view.completedTasks.length, `Task completion date ${start} to ${end}`],
        ],
      }
  }
}

function ReportsAnalytics({ searchQuery }: ReportsAnalyticsProps) {
  const [records] = useState(loadReportRecords)
  const [now, setNow] = useState(() => new Date())
  const [preset, setPreset] = useState<DatePreset>('this-year')
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')
  const [exportKind, setExportKind] = useState<ExportKind>('summary')
  const [exportConfirmation, setExportConfirmation] = useState('')

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const range = useMemo(
    () => getDateRange(preset, now, customStart, customEnd),
    [customEnd, customStart, now, preset],
  )
  const validRange = isValidDateRange(range)
  const view = useMemo(
    () => buildReportView(records, range, searchQuery, now),
    [now, range, records, searchQuery],
  )

  const summaryMetrics = [
    {
      label: 'Registered students',
      value: formatReportNumber(view.students.length),
      caption: 'Registration date in range',
      tone: 'navy' as const,
    },
    {
      label: 'Leads & enquiries',
      value: formatReportNumber(view.leads.length),
      caption: 'Enquiry date in range',
      tone: 'gold' as const,
    },
    {
      label: 'Lead conversion rate',
      value: `${view.conversionRate}%`,
      caption: `${view.convertedLeads} of ${view.leads.length} leads in cohort converted`,
      tone: 'green' as const,
    },
    {
      label: 'Applications',
      value: formatReportNumber(view.applications.length),
      caption: 'Created date in range',
      tone: 'navy' as const,
    },
    {
      label: 'Applications submitted',
      value: formatReportNumber(view.submittedApplications.length),
      caption: 'Submission date in range',
      tone: 'gold' as const,
    },
    {
      label: 'Offers received',
      value: formatReportNumber(view.offersReceived),
      caption: 'Conditional or unconditional offer',
      tone: 'green' as const,
    },
    {
      label: 'Rejected applications',
      value: formatReportNumber(view.rejectedApplications),
      caption: 'Current status of applications created in range',
      tone: 'red' as const,
    },
    {
      label: 'Visa-approved students',
      value: formatReportNumber(view.visaApprovedStudents),
      caption: 'Student status in this registration cohort',
      tone: 'green' as const,
    },
    {
      label: 'Pending tasks',
      value: formatReportNumber(view.pendingTasks.length),
      caption: 'Pending / in progress; due date in range',
      tone: 'gold' as const,
    },
    {
      label: 'Completed tasks',
      value: formatReportNumber(view.completedTasks.length),
      caption: 'Completion date in range',
      tone: 'navy' as const,
    },
  ]

  function handleExport() {
    if (!validRange) {
      setExportConfirmation('Choose a valid date range before exporting.')
      return
    }

    const exportData = getExportRows(exportKind, view, range.start, range.end)
    const safeKind = exportKind.replaceAll(/[^a-z0-9-]/gi, '-')
    downloadCsv(
      `pak-euro-links-${safeKind}-${range.start}-to-${range.end}.csv`,
      exportData.headers,
      exportData.rows,
    )
    setExportConfirmation(
      `${exportOptions.find((option) => option.value === exportKind)?.label ?? 'Report'} CSV exported with ${exportData.rows.length} filtered row${exportData.rows.length === 1 ? '' : 's'}.`,
    )
  }

  const hasAnyRecords =
    view.students.length +
      view.leads.length +
      view.applications.length +
      view.submittedApplications.length +
      view.documents.length +
      view.tasks.length +
      view.pendingTasks.length +
      view.completedTasks.length >
    0

  const applicationOutcomes = [
    { label: 'Offers', value: view.offersReceived },
    { label: 'Rejected', value: view.rejectedApplications },
    {
      label: 'Other current statuses',
      value: Math.max(
        0,
        view.applications.length - view.offersReceived - view.rejectedApplications,
      ),
    },
  ]

  return (
    <div className="reports-page">
      <div className="reports-demo-notice">
        <span className="reports-demo-dot" />
        <span>
          <strong>Prototype analytics</strong>
          <span className="reports-notice-divider">·</span>
          Calculated from browser records; missing storage keys use the included fictional sample records.
        </span>
      </div>

      {records.errors.length > 0 && (
        <div className="reports-warning" role="alert">
          {records.errors.join(' ')}
        </div>
      )}
      {exportConfirmation && (
        <div className="reports-export-confirmation" role="status">
          <span>{exportConfirmation}</span>
          <button
            aria-label="Dismiss export message"
            onClick={() => setExportConfirmation('')}
            type="button"
          >
            ×
          </button>
        </div>
      )}

      <header className="reports-page-heading">
        <div>
          <p className="reports-eyebrow">PERFORMANCE &amp; INSIGHTS</p>
          <h1>Reports &amp; Analytics</h1>
          <p>Explore student, lead, application and team activity from prototype records.</p>
        </div>
        <div className="reports-filter-actions">
          <label className="reports-date-filter">
            <span>Date range</span>
            <select
              aria-label="Filter reports by date range"
              onChange={(event) => {
                if (isReportDatePreset(event.target.value)) {
                  setPreset(event.target.value)
                  setExportConfirmation('')
                }
              }}
              value={preset}
            >
              {reportDateOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          <div className="reports-export-controls">
            <label>
              <span className="sr-only">Choose CSV export</span>
              <select
                aria-label="Choose CSV export"
                onChange={(event) => {
                  if (exportOptions.some((option) => option.value === event.target.value)) {
                    const selected = exportOptions.find(
                      (option) => option.value === event.target.value,
                    )
                    if (selected) setExportKind(selected.value)
                    setExportConfirmation('')
                  }
                }}
                value={exportKind}
              >
                {exportOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            <button
              className="reports-export-button"
              disabled={!validRange}
              onClick={handleExport}
              type="button"
            >
              Export CSV
            </button>
          </div>
        </div>
      </header>

      {preset === 'custom' && (
        <div className="reports-custom-range">
          <label>
            <span>Start date</span>
            <input
              aria-label="Custom range start date"
              onChange={(event) => setCustomStart(event.target.value)}
              type="date"
              value={customStart}
            />
          </label>
          <label>
            <span>End date</span>
            <input
              aria-label="Custom range end date"
              onChange={(event) => setCustomEnd(event.target.value)}
              type="date"
              value={customEnd}
            />
          </label>
        </div>
      )}
      {!validRange && (
        <p className="reports-range-error" role="alert">
          Select a valid start and end date. The start date must be on or before the end date.
        </p>
      )}

      <div className="reports-range-summary">
        <span>
          Showing {validRange ? `${formatReportDate(range.start)} – ${formatReportDate(range.end)}` : 'no data until a valid range is selected'}
        </span>
        <span>
          {searchQuery.trim()
            ? `Search applied: “${searchQuery.trim()}”`
            : 'No record search applied'}
        </span>
      </div>

      {!hasAnyRecords && validRange && (
        <div className="reports-empty-state" role="status">
          <strong>No records in this reporting period</strong>
          <p>Try a wider date range or clear the report search to see available prototype records.</p>
        </div>
      )}

      <section aria-label="Analytics summary" className="reports-metrics-grid">
        {summaryMetrics.map((metric) => (
          <AnalyticsMetricCard
            caption={metric.caption}
            key={metric.label}
            label={metric.label}
            tone={metric.tone}
            value={metric.value}
          />
        ))}
      </section>

      <section aria-labelledby="student-analytics-heading" className="reports-section">
        <header className="reports-section-heading">
          <div>
            <p className="reports-eyebrow">STUDENT JOURNEY</p>
            <h2 id="student-analytics-heading">Student analytics</h2>
          </div>
          <span>Registration and enquiry cohort dates</span>
        </header>
        <div className="reports-charts-grid">
          <ChartPanel
            className="reports-chart-wide"
            description="Number of student registration records by reporting bucket."
            title="Student registrations over time"
          >
            <LineChart points={view.registrationTrend} />
          </ChartPanel>
          <ChartPanel
            description="Current student destination, grouped by registration date."
            title="Students by destination"
          >
            <DonutChart items={view.studentDestinations} />
          </ChartPanel>
          <ChartPanel title="Students by qualification">
            <BarChart items={view.studentQualifications} />
          </ChartPanel>
          <ChartPanel title="Students by intended degree">
            <DonutChart items={view.studentDegrees} />
          </ChartPanel>
          <ChartPanel title="Students by assigned employee">
            <BarChart items={view.studentAssignments} />
          </ChartPanel>
          <ChartPanel
            className="reports-chart-wide"
            description="Counts conversion events by conversion date; the rate card uses the selected enquiry cohort."
            title="Lead conversions over time"
          >
            <LineChart points={view.conversionTrend} />
          </ChartPanel>
        </div>
      </section>

      <section aria-labelledby="application-analytics-heading" className="reports-section">
        <header className="reports-section-heading">
          <div>
            <p className="reports-eyebrow">ADMISSIONS PROGRESS</p>
            <h2 id="application-analytics-heading">Application analytics</h2>
          </div>
          <span>Applications grouped by creation date; submissions by submission date</span>
        </header>
        <div className="reports-charts-grid">
          <ChartPanel
            className="reports-chart-wide"
            description="Submitted applications grouped by submission date."
            title="Application submissions over time"
          >
            <LineChart points={view.submissionTrend} />
          </ChartPanel>
          <ChartPanel title="Applications by country">
            <BarChart items={view.applicationsByCountry} />
          </ChartPanel>
          <ChartPanel
            description="Top eight universities by in-range application count."
            title="Applications by university"
          >
            <BarChart items={view.applicationsByUniversity} />
          </ChartPanel>
          <ChartPanel title="Applications by intake">
            <BarChart items={view.applicationsByIntake} />
          </ChartPanel>
          <ChartPanel title="Applications by status">
            <DonutChart items={view.applicationsByStatus} />
          </ChartPanel>
          <ChartPanel
            description="Offer statuses, rejected statuses and all other current application statuses."
            title="Offers versus rejections"
          >
            <DonutChart items={applicationOutcomes} />
          </ChartPanel>
          <ChartPanel title="Documents by status">
            <BarChart items={view.documentsByStatus} />
          </ChartPanel>
        </div>
      </section>

      <section aria-labelledby="employee-performance-heading" className="reports-section">
        <header className="reports-section-heading">
          <div>
            <p className="reports-eyebrow">TEAM ACTIVITY</p>
            <h2 id="employee-performance-heading">Employee performance</h2>
          </div>
          <span>Activity counts only; not a ranking or quality assessment</span>
        </header>
        <section className="reports-performance-panel">
          <div className="reports-performance-explainer">
            <strong>How to read these metrics</strong>
            <p>
              Students, leads and applications are assigned records dated in the selected range.
              Completed tasks use their completion date; pending and overdue tasks use due dates.
              Follow-up activity counts logged lead contacts and task follow-ups by interaction date.
            </p>
          </div>
          {view.employeeMetrics.length ? (
            <div className="reports-table-scroll">
              <table className="reports-table">
                <thead>
                  <tr>
                    <th scope="col">EMPLOYEE</th>
                    <th scope="col">STUDENTS</th>
                    <th scope="col">LEADS</th>
                    <th scope="col">APPLICATIONS</th>
                    <th scope="col">TASKS COMPLETED</th>
                    <th scope="col">PENDING TASKS</th>
                    <th scope="col">OVERDUE TASKS</th>
                    <th scope="col">FOLLOW-UP ACTIVITY</th>
                  </tr>
                </thead>
                <tbody>
                  {view.employeeMetrics.map((metric) => (
                    <tr key={metric.employee.id}>
                      <td>
                        <strong>{metric.employee.fullName}</strong>
                        <small>{metric.employee.department} · {metric.employee.status}</small>
                      </td>
                      <td>{metric.studentsAssigned}</td>
                      <td>{metric.leadsHandled}</td>
                      <td>{metric.applicationsManaged}</td>
                      <td>{metric.tasksCompleted}</td>
                      <td>{metric.pendingTasks}</td>
                      <td>
                        <span className={metric.overdueTasks ? 'reports-overdue-count' : ''}>
                          {metric.overdueTasks}
                        </span>
                      </td>
                      <td>{metric.followUpActivity}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="reports-chart-empty">No employee records match this report search.</p>
          )}
        </section>
      </section>

      <footer className="reports-footer">
        <span>
          Source: browser localStorage when available; otherwise the app&apos;s fictional sample data.
        </span>
        <span>
          Exported values match the selected date range and report search. Reports are not a live database.
        </span>
      </footer>
    </div>
  )
}

export default ReportsAnalytics
