import { useEffect, useState } from 'react'
import {
  apiClient,
  type EmployeeDirectoryProfileRecord,
  type EmployeeDirectoryRecord,
} from '../../api/apiClient'
import { UiButton, UiModal } from '../../components/ui/Ui'
import { getStatusBadgeClass } from '../../components/ui/statusTone'
import './Employees.css'

type EmployeeProfileModalProps = {
  employeeId: string
  initialEmployee?: EmployeeDirectoryRecord | null
  isSelf?: boolean
  onClose: () => void
  onSelectEmployee: (employeeId: string) => void
  onEdit?: () => void
}

function getInitials(firstName: string, lastName: string): string {
  const first = firstName.trim().charAt(0)
  const last = lastName.trim().charAt(0)
  return `${first}${last}`.toUpperCase() || '—'
}

function formatJoiningDate(value: string | null): string {
  if (!value) return '—'
  const datePart = value.slice(0, 10)
  const parsed = new Date(`${datePart}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return '—'
  return parsed.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export default function EmployeeProfileModal({
  employeeId,
  initialEmployee = null,
  isSelf = false,
  onClose,
  onSelectEmployee,
  onEdit,
}: EmployeeProfileModalProps) {
  const [result, setResult] = useState<{
    employeeId: string
    profile: EmployeeDirectoryProfileRecord | null
    error: string
  } | null>(null)

  useEffect(() => {
    let active = true

    apiClient
      .getEmployeeDirectoryProfile(employeeId)
      .then((data) => {
        if (!active) return
        setResult({ employeeId, profile: data, error: '' })
      })
      .catch((err) => {
        if (!active) return
        setResult({
          employeeId,
          profile: null,
          error:
            err instanceof Error
              ? err.message
              : 'Could not load this employee profile.',
        })
      })

    return () => {
      active = false
    }
  }, [employeeId])

  const currentResult = result?.employeeId === employeeId ? result : null
  const profile = currentResult?.profile ?? null
  const loading = currentResult === null
  const error = currentResult?.error ?? ''

  const display =
    profile ??
    (initialEmployee && initialEmployee.id === employeeId ? initialEmployee : null)
  const fullName = display
    ? `${display.firstName} ${display.lastName}`.trim()
    : 'Employee profile'
  const roleNames = display?.roles.map((r) => r.name).join(', ') || 'No role assigned'
  const directReports = profile?.directReports ?? []

  return (
    <UiModal
      ariaLabel={display ? `${fullName} profile` : 'Employee profile'}
      className="employee-profile-modal"
      onClose={onClose}
      size="lg"
    >
      <div className="pel-modal-header">
        <div>
          <p className="pel-panel-eyebrow">TEAM DIRECTORY</p>
          <h2>{fullName}</h2>
        </div>
        <button
          aria-label="Close profile"
          className="pel-icon-button"
          onClick={onClose}
          type="button"
        >
          ×
        </button>
      </div>

      {error && (
        <div className="pel-inline-alert is-error" role="alert">
          {error}
        </div>
      )}

      {!display && loading ? (
        <div className="pel-empty-state">
          <strong>Loading profile…</strong>
        </div>
      ) : display ? (
        <>
          <div className="employee-profile-hero">
            <div className="employee-profile-avatar-lg">
              {display.profilePhotoDataUrl ? (
                <img
                  alt={`${fullName}`}
                  src={display.profilePhotoDataUrl}
                />
              ) : (
                <span>{getInitials(display.firstName, display.lastName)}</span>
              )}
            </div>
            <div className="employee-profile-hero-info">
              <div className="employee-profile-name-row">
                <h3>{fullName}</h3>
                {isSelf && <span className="employee-self-tag">You</span>}
                <span className={getStatusBadgeClass(display.status)}>
                  {display.status}
                </span>
              </div>
              <p className="employee-profile-subtitle">
                {[display.jobTitle, display.department].filter(Boolean).join(' · ') ||
                  roleNames}
              </p>
            </div>
          </div>

          <dl className="employee-profile-details-grid">
            <div>
              <dt>Work email</dt>
              <dd>
                <a href={`mailto:${display.email}`}>{display.email}</a>
              </dd>
            </div>
            <div>
              <dt>Phone number</dt>
              <dd>
                {display.phone ? (
                  <a href={`tel:${display.phone}`}>{display.phone}</a>
                ) : (
                  '—'
                )}
              </dd>
            </div>
            <div>
              <dt>Designation</dt>
              <dd>{display.jobTitle || '—'}</dd>
            </div>
            <div>
              <dt>Department</dt>
              <dd>{display.department || '—'}</dd>
            </div>
            <div>
              <dt>Role(s)</dt>
              <dd>{roleNames}</dd>
            </div>
            <div>
              <dt>Joining date</dt>
              <dd>{formatJoiningDate(display.joiningDate)}</dd>
            </div>
            <div>
              <dt>Reporting manager</dt>
              <dd>
                {display.manager ? (
                  <button
                    className="pel-link-btn employee-profile-inline-link"
                    onClick={() => onSelectEmployee(display.manager!.id)}
                    type="button"
                  >
                    {display.manager.firstName} {display.manager.lastName}
                    {display.manager.jobTitle ? ` · ${display.manager.jobTitle}` : ''}
                  </button>
                ) : (
                  '—'
                )}
              </dd>
            </div>
            <div>
              <dt>Account status</dt>
              <dd>{display.status === 'ACTIVE' ? 'Active' : display.status}</dd>
            </div>
          </dl>

          <section className="employee-profile-reports-section">
            <h4>
              Direct reports
              {profile ? ` (${directReports.length})` : ''}
            </h4>
            {loading && !profile ? (
              <p className="pel-muted-note">Loading direct reports…</p>
            ) : directReports.length === 0 ? (
              <p className="pel-muted-note">No direct reports assigned.</p>
            ) : (
              <ul className="employee-direct-reports-list">
                {directReports.map((report) => {
                  const reportName = `${report.firstName} ${report.lastName}`.trim()
                  return (
                    <li key={report.id}>
                      <button
                        className="employee-direct-report-btn"
                        onClick={() => onSelectEmployee(report.id)}
                        type="button"
                      >
                        <span className="employee-row-avatar employee-row-avatar-sm">
                          {getInitials(report.firstName, report.lastName)}
                        </span>
                        <span>
                          <strong>{reportName}</strong>
                          <small>
                            {[report.jobTitle, report.department]
                              .filter(Boolean)
                              .join(' · ') || 'Team member'}
                          </small>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          {!onEdit && (
            <p className="employee-profile-footnote">
              This profile is read-only. Contact an administrator to request updates to employee information.
            </p>
          )}
        </>
      ) : null}

      <div className="pel-modal-actions">
        {onEdit && display && (
          <UiButton onClick={onEdit} type="button" variant="primary">
            Edit profile
          </UiButton>
        )}
        <UiButton onClick={onClose} type="button" variant="secondary">
          Close
        </UiButton>
      </div>
    </UiModal>
  )
}
