import { useEffect, useRef, useState, type FormEvent } from 'react'
import { apiClient, type DocumentApiRecord } from '../../api/apiClient'
import { useAuth } from '../../auth/AuthContext'
import { ArchiveActionButton, FavoriteToggleButton } from '../../components/WorkspaceBar'
import { formatAssignedLabel } from '../../components/ui/ownershipLabel'
import {
  formatBadgeLabel,
  getStatusToneClass as statusTone,
} from '../../components/ui/statusTone'
import { useWorkspaceSettings } from '../../settings/WorkspaceSettingsContext'
import type { SearchPage } from '../global-search/types'
import { formatFileSize, getInitials } from './studentPresentation'
import type { Student } from './types'

type StudentProfileProps = {
  student: Student
  initialTab?: ProfileTab
  isLoadingDetail?: boolean
  detailError?: string
  onBack: () => void
  onEdit?: () => void
  onArchived?: () => void
  onDocumentsChanged?: () => void
  onOpenRecord?: (page: SearchPage, id: string) => void
}

type ProfileTab =
  | 'personal'
  | 'academic'
  | 'prefs'
  | 'docs'
  | 'apps'
  | 'activity'
  | 'mgmt'

const DEFAULT_DOCUMENT_CATEGORIES = [
  'Passport',
  'Academic Transcripts',
  'Degree / Certificate',
  'IELTS / English Test',
  'CV / Resume',
  'Statement of Purpose',
  'Reference Letter',
  'Financial Documents',
  'Offer Letter',
  'Visa Documents',
  'Other',
]

const DOC_STATUSES = [
  { value: 'UPLOADED', label: 'Uploaded' },
  { value: 'UNDER_REVIEW', label: 'Under Review' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'EXPIRED', label: 'Expired' },
]

const PREVIEWABLE_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
])

function StudentProfile({
  student,
  initialTab,
  isLoadingDetail = false,
  detailError,
  onBack,
  onEdit,
  onArchived,
  onDocumentsChanged,
  onOpenRecord,
}: StudentProfileProps) {
  const { state } = useAuth()
  const {
    formatDate,
    formatDateTime,
    getActiveOptions,
    getActiveStudentFields,
  } = useWorkspaceSettings()

  const perms = state.user?.permissions ?? []
  const currentUserId = state.user?.id ?? ''
  const isAdmin = state.user?.roles.some((r) => r.key === 'admin') ?? false
  const canViewDocs = isAdmin || perms.includes('documents.view')
  const canUploadDocs = isAdmin || perms.includes('documents.upload')
  const canReviewDocs = isAdmin || perms.includes('documents.review')
  const canDeleteDocs = isAdmin || perms.includes('documents.delete')

  const configuredCategories = getActiveOptions('DOCUMENT_CATEGORIES')
  const categories =
    configuredCategories.length > 0 ? configuredCategories : DEFAULT_DOCUMENT_CATEGORIES

  const [activeTab, setActiveTab] = useState<ProfileTab>(
    initialTab && (initialTab !== 'docs' || canViewDocs) ? initialTab : 'personal',
  )
  const [docError, setDocError] = useState('')
  const [docNotice, setDocNotice] = useState('')
  const [showUploadModal, setShowUploadModal] = useState(false)
  const [uploadCategory, setUploadCategory] = useState(categories[0] ?? 'Passport')
  const [uploadAppId, setUploadAppId] = useState('')
  const [uploadNotes, setUploadNotes] = useState('')
  const [uploadFile, setUploadFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)

  const [selectedDoc, setSelectedDoc] = useState<DocumentApiRecord | null>(null)
  const [loadingDocDetail, setLoadingDocDetail] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewMimeType, setPreviewMimeType] = useState<string>('')
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState('')
  const previewUrlRef = useRef<string | null>(null)
  const docRequestSeqRef = useRef(0)
  const [reviewStatus, setReviewStatus] = useState('UNDER_REVIEW')
  const [reviewNote, setReviewNote] = useState('')
  const [savingReview, setSavingReview] = useState(false)
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<{ id: string; name: string } | null>(null)
  const [deletingDocId, setDeletingDocId] = useState<string | null>(null)

  function clearPreview() {
    docRequestSeqRef.current += 1
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current)
      previewUrlRef.current = null
    }
    setPreviewUrl(null)
    setPreviewMimeType('')
    setPreviewError('')
    setPreviewLoading(false)
  }

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current)
        previewUrlRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    if (!student.backendId) return
    void apiClient
      .recordRecentView({
        entityType: 'Student',
        entityId: student.backendId,
        label: student.fullName,
      })
      .catch(() => undefined)
  }, [student.backendId, student.fullName])

  const customFieldDefs = getActiveStudentFields()
  const customEntries = customFieldDefs
    .map((field) => ({
      field,
      value: student.customFields[field.key],
    }))
    .filter(({ value }) => value !== undefined && value !== null && value !== '')

  async function handleDownloadDocument(docId: string, fallbackName?: string) {
    setDocError('')
    try {
      const { blob, filename } = await apiClient.downloadDocument(docId, fallbackName)
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = filename
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Could not download document.')
    }
  }

  async function handleOpenDocDetails(docId: string, fallbackName?: string) {
    setDocError('')
    setDocNotice('')
    setConfirmDeleteDoc(null)
    clearPreview()
    const requestSeq = docRequestSeqRef.current
    setLoadingDocDetail(true)
    try {
      const detail = await apiClient.getDocument(docId)
      if (docRequestSeqRef.current !== requestSeq) return
      setSelectedDoc(detail)
      setReviewStatus(detail.status)
      setReviewNote('')
      const normalizedDetailMime = (detail.mimeType || '')
        .split(';')[0]
        .trim()
        .toLowerCase()
      if (PREVIEWABLE_MIME_TYPES.has(normalizedDetailMime)) {
        setPreviewLoading(true)
        try {
          const { blob, contentType } = await apiClient.previewDocument(
            docId,
            fallbackName ?? detail.originalName,
          )
          if (docRequestSeqRef.current !== requestSeq) return
          const normalizedMime = (contentType || normalizedDetailMime)
            .split(';')[0]
            .trim()
            .toLowerCase()
          const safeBlob =
            PREVIEWABLE_MIME_TYPES.has(normalizedMime) &&
            blob.type.toLowerCase() !== normalizedMime
              ? new Blob([blob], { type: normalizedMime })
              : blob
          const objectUrl = URL.createObjectURL(safeBlob)
          previewUrlRef.current = objectUrl
          setPreviewUrl(objectUrl)
          setPreviewMimeType(normalizedMime)
        } catch (previewErr) {
          if (docRequestSeqRef.current !== requestSeq) return
          setPreviewError(
            previewErr instanceof Error
              ? previewErr.message
              : 'Could not load document preview.',
          )
        } finally {
          if (docRequestSeqRef.current === requestSeq) {
            setPreviewLoading(false)
          }
        }
      }
    } catch (err) {
      if (docRequestSeqRef.current !== requestSeq) return
      setDocError(err instanceof Error ? err.message : 'Could not load document details.')
    } finally {
      if (docRequestSeqRef.current === requestSeq) {
        setLoadingDocDetail(false)
      }
    }
  }

  async function handleUploadDocument(event: FormEvent) {
    event.preventDefault()
    if (!uploadFile || !student.backendId) return
    setUploading(true)
    setDocError('')
    setDocNotice('')
    try {
      const formData = new FormData()
      formData.append('studentId', student.backendId)
      if (uploadAppId) formData.append('applicationId', uploadAppId)
      formData.append('category', uploadCategory)
      if (uploadNotes.trim()) formData.append('description', uploadNotes.trim())
      formData.append('file', uploadFile)
      await apiClient.uploadDocument(formData)
      setShowUploadModal(false)
      setUploadFile(null)
      setUploadAppId('')
      setUploadNotes('')
      setDocNotice('Document uploaded securely.')
      onDocumentsChanged?.()
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Could not upload document.')
    } finally {
      setUploading(false)
    }
  }

  async function handleSaveReview(event: FormEvent) {
    event.preventDefault()
    if (!selectedDoc) return
    setSavingReview(true)
    setDocError('')
    setDocNotice('')
    try {
      const updated = await apiClient.updateDocument(selectedDoc.id, {
        ...(canReviewDocs ? { status: reviewStatus } : {}),
        ...(reviewNote.trim() ? { note: reviewNote.trim() } : {}),
      })
      setSelectedDoc(updated)
      setReviewNote('')
      setDocNotice('Document review saved.')
      onDocumentsChanged?.()
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Could not save document review.')
    } finally {
      setSavingReview(false)
    }
  }

  async function handleDeleteDocument(docId: string) {
    setDeletingDocId(docId)
    setDocError('')
    setDocNotice('')
    try {
      const result = await apiClient.deleteDocument(docId)
      clearPreview()
      setSelectedDoc(null)
      setConfirmDeleteDoc(null)
      setDocNotice(
        result.fileCleanupWarning
          ? 'Document moved to Trash, though the stored file reported a cleanup warning.'
          : 'Document moved to Trash. You can restore it from Settings → Trash.',
      )
      onDocumentsChanged?.()
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Could not delete document.')
    } finally {
      setDeletingDocId(null)
    }
  }

  const tabs: { id: ProfileTab; label: string }[] = [
    { id: 'personal', label: 'Personal' },
    { id: 'academic', label: 'Academic' },
    { id: 'prefs', label: 'Study preferences' },
    ...(canViewDocs
      ? [{ id: 'docs' as const, label: `Documents (${student.documents.length})` }]
      : []),
    { id: 'apps', label: `Applications (${student.applications.length})` },
    { id: 'activity', label: 'Activity' },
    { id: 'mgmt', label: 'Management' },
  ]

  return (
    <section aria-labelledby="student-profile-title" className="student-profile">
      <button className="student-back-button" onClick={onBack} type="button">
        <span aria-hidden="true">←</span> All students
      </button>

      <header className="student-profile-heading">
        <div className="student-profile-identity">
          <span className="student-profile-avatar">{getInitials(student.fullName)}</span>
          <div>
            <p className="student-eyebrow">STUDENT PROFILE</p>
            <h1 id="student-profile-title">{student.fullName}</h1>
            <span className="student-profile-id">
              {student.id} · Registered {formatDate(student.registrationDate)}
            </span>
          </div>
        </div>
        <div className="student-profile-actions">
          {student.backendId && (
            <FavoriteToggleButton
              entityId={student.backendId}
              entityType="Student"
              label={student.fullName}
            />
          )}
          {onEdit && (
            <button className="student-secondary-button" onClick={onEdit} type="button">
              Edit profile
            </button>
          )}
          {onArchived && student.backendId && (
            <ArchiveActionButton
              entityId={student.backendId}
              entityType="student"
              label={student.fullName}
              onArchived={onArchived}
            />
          )}
          <span className={`pel-tone-badge ${statusTone(student.status)}`}>
            {student.status}
          </span>
        </div>
      </header>

      <div className="pel-profile-summary-bar">
        <span>
          Assigned to{' '}
          <strong>
            {formatAssignedLabel(
              student.assignedEmployeeId,
              student.assignedEmployee,
              currentUserId,
            )}
          </strong>
        </span>
        <span>
          {student.applications.length} application
          {student.applications.length === 1 ? '' : 's'}
        </span>
        {canViewDocs && (
          <span>
            {student.documents.length} document
            {student.documents.length === 1 ? '' : 's'}
          </span>
        )}
        {student.originatingLeadId && onOpenRecord && (
          <button
            className="pel-link-btn"
            onClick={() => onOpenRecord('Enquiries', student.originatingLeadId!)}
            style={{ padding: 0 }}
            type="button"
          >
            View originating enquiry →
          </button>
        )}
      </div>

      {detailError && (
        <div className="pel-inline-alert is-error" role="alert">
          {detailError}
        </div>
      )}
      {docError && (
        <div className="pel-inline-alert is-error" role="alert">
          {docError}
        </div>
      )}
      {docNotice && (
        <div className="pel-inline-alert is-success" role="status">
          {docNotice}
        </div>
      )}

      {isLoadingDetail && (
        <div className="student-request-state" role="status">
          Loading related applications, documents, and activity…
        </div>
      )}

      <div className="pel-profile-tabs" role="tablist" aria-label="Student profile sections">
        {tabs.map((tab) => (
          <button
            aria-selected={activeTab === tab.id}
            className={activeTab === tab.id ? 'is-active' : ''}
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            role="tab"
            type="button"
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'personal' && (
        <div className="student-profile-grid">
          <section className="student-profile-card">
            <div className="student-card-heading">
              <h2>Personal information</h2>
              <span>CONTACT &amp; DETAILS</span>
            </div>
            <dl className="student-detail-grid">
              <div><dt>Email address</dt><dd>{student.email}</dd></div>
              <div><dt>Phone number</dt><dd>{student.phone}</dd></div>
              <div><dt>Date of birth</dt><dd>{formatDate(student.dateOfBirth)}</dd></div>
              <div><dt>City</dt><dd>{student.city}</dd></div>
            </dl>
          </section>

          <section className="student-profile-card">
            <div className="student-card-heading">
              <h2>Notes</h2>
              <span>ADVISOR CONTEXT</span>
            </div>
            <p className={`student-profile-note${student.notes ? '' : ' student-profile-note-empty'}`}>
              {student.notes || 'No notes have been added to this student profile.'}
            </p>
          </section>

          {customFieldDefs.length > 0 && (
            <section className="student-profile-card student-profile-applications">
              <div className="student-card-heading">
                <h2>Additional information</h2>
                <span>{customEntries.length} FILLED</span>
              </div>
              {customEntries.length === 0 ? (
                <div className="student-profile-empty">
                  No custom field values have been recorded for this student yet.
                </div>
              ) : (
                <dl className="student-detail-grid">
                  {customEntries.map(({ field, value }) => (
                    <div key={field.key}>
                      <dt>{field.label}</dt>
                      <dd>
                        {Array.isArray(value)
                          ? value.join(', ')
                          : typeof value === 'boolean'
                            ? value
                              ? 'Yes'
                              : 'No'
                            : field.fieldType === 'DATE' && typeof value === 'string'
                              ? formatDate(value)
                              : String(value)}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>
          )}
        </div>
      )}

      {activeTab === 'academic' && (
        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Academic background</h2>
            <span>EDUCATION</span>
          </div>
          <dl className="student-detail-grid">
            <div><dt>Education level</dt><dd>{student.educationLevel || '—'}</dd></div>
            <div><dt>Academic result</dt><dd>{student.academicScore || '—'}</dd></div>
            <div className="student-detail-wide">
              <dt>Previous qualification</dt>
              <dd>{student.previousQualification || '—'}</dd>
            </div>
          </dl>
        </section>
      )}

      {activeTab === 'prefs' && (
        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Study preferences</h2>
            <span>INTENDED STUDY</span>
          </div>
          <dl className="student-detail-grid">
            <div><dt>Destination</dt><dd>{student.intendedDestination || '—'}</dd></div>
            <div><dt>Intended degree</dt><dd>{student.intendedDegree || '—'}</dd></div>
            <div className="student-detail-wide">
              <dt>Preferred subject</dt><dd>{student.preferredSubject || '—'}</dd>
            </div>
          </dl>
        </section>
      )}

      {activeTab === 'docs' && canViewDocs && (
        <section className="student-profile-card">
          <div className="student-card-heading" style={{ alignItems: 'center' }}>
            <div>
              <h2>Documents</h2>
              <span>{student.documents.length} FILE{student.documents.length === 1 ? '' : 'S'}</span>
            </div>
            {canUploadDocs && student.backendId && (
              <button
                className="pel-primary-action"
                onClick={() => {
                  setDocError('')
                  setDocNotice('')
                  if (!categories.includes(uploadCategory) && categories.length > 0) {
                    setUploadCategory(categories[0])
                  }
                  setShowUploadModal(true)
                }}
                type="button"
              >
                + Upload document
              </button>
            )}
          </div>
          {loadingDocDetail && (
            <div className="student-request-state" role="status">
              Loading document details…
            </div>
          )}
          {canDeleteDocs && confirmDeleteDoc && !selectedDoc && (
            <div
              className="pel-inline-alert is-error"
              role="alert"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}
            >
              <span>
                Move <strong>{confirmDeleteDoc.name}</strong> to Trash? You can restore it from Settings → Trash.
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  className="pel-secondary-action"
                  disabled={deletingDocId === confirmDeleteDoc.id}
                  onClick={() => setConfirmDeleteDoc(null)}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  className="pel-danger-action"
                  disabled={deletingDocId === confirmDeleteDoc.id}
                  onClick={() => void handleDeleteDocument(confirmDeleteDoc.id)}
                  type="button"
                >
                  {deletingDocId === confirmDeleteDoc.id ? 'Moving…' : 'Move to Trash'}
                </button>
              </div>
            </div>
          )}
          {student.documents.length === 0 ? (
            <div className="student-profile-empty">
              <p>No documents have been uploaded for this student yet.</p>
              {canUploadDocs && student.backendId && (
                <button
                  className="pel-secondary-action"
                  onClick={() => setShowUploadModal(true)}
                  style={{ marginTop: 12 }}
                  type="button"
                >
                  + Upload first document
                </button>
              )}
            </div>
          ) : (
            <div className="pel-table-wrap">
              <table className="pel-data-table">
                <thead>
                  <tr>
                    <th>File</th>
                    <th>Category</th>
                    <th>Size</th>
                    <th>Status</th>
                    <th>Uploaded</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {student.documents.map((doc) => (
                    <tr key={doc.id}>
                      <td><strong>{doc.originalName}</strong></td>
                      <td>{doc.category}</td>
                      <td>{formatFileSize(doc.sizeBytes)}</td>
                      <td>
                        <span className={`pel-tone-badge ${statusTone(doc.status)}`}>
                          {formatBadgeLabel(doc.status)}
                        </span>
                      </td>
                      <td>{formatDate(doc.createdAt)}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <button
                          className="pel-link-btn"
                          onClick={() => void handleOpenDocDetails(doc.id, doc.originalName)}
                          type="button"
                        >
                          View
                        </button>
                        <button
                          className="pel-link-btn"
                          onClick={() => void handleDownloadDocument(doc.id, doc.originalName)}
                          type="button"
                        >
                          Download
                        </button>
                        {canDeleteDocs && (
                          <button
                            className="pel-link-btn"
                            disabled={deletingDocId === doc.id}
                            onClick={() => {
                              setDocError('')
                              setDocNotice('')
                              setConfirmDeleteDoc({ id: doc.id, name: doc.originalName })
                            }}
                            style={{ color: 'var(--bad)' }}
                            type="button"
                          >
                            Delete
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeTab === 'apps' && (
        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Applications</h2>
            <span>{student.applications.length} RECORDS</span>
          </div>
          {student.applications.length === 0 ? (
            <div className="student-profile-empty">
              No applications have been created for this student yet.
            </div>
          ) : (
            <div className="pel-table-wrap">
              <table className="pel-data-table">
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>University &amp; Program</th>
                    <th>Intake</th>
                    <th>Status</th>
                    <th>Visa</th>
                    <th>Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {student.applications.map((app) => (
                    <tr key={app.id ?? app.reference}>
                      <td>
                        {app.id && onOpenRecord ? (
                          <button
                            className="pel-link-btn"
                            onClick={() => onOpenRecord('Applications', app.id!)}
                            style={{ padding: 0 }}
                            type="button"
                          >
                            <code>{app.reference}</code>
                          </button>
                        ) : (
                          <code>{app.reference}</code>
                        )}
                      </td>
                      <td>
                        <strong>{app.institution}</strong>
                        <small>{app.program}{app.country ? ` · ${app.country}` : ''}</small>
                      </td>
                      <td>{app.intake || '—'}</td>
                      <td>
                        <span className={`pel-tone-badge ${statusTone(app.status)}`}>
                          {app.status}
                        </span>
                      </td>
                      <td>
                        {app.visaStatus ? (
                          <span className={`pel-tone-badge ${statusTone(app.visaStatus)}`}>
                            {app.visaStatus.replaceAll('_', ' ')}
                          </span>
                        ) : '—'}
                      </td>
                      <td>{formatDate(app.updatedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeTab === 'activity' && (
        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Activity history</h2>
            <span>{student.activity.length} UPDATES</span>
          </div>
          {student.activity.length ? (
            <ol className="student-activity-timeline">
              {student.activity.map((activity) => {
                const targetPage: SearchPage | null =
                  activity.entityType === 'Application'
                    ? 'Applications'
                    : activity.entityType === 'Task'
                      ? 'My Tasks'
                      : activity.entityType === 'Lead'
                        ? 'Enquiries'
                        : null
                const label =
                  activity.entityType === 'Lead'
                    ? 'Enquiry'
                    : activity.entityType === 'FollowUp'
                      ? 'Follow-up'
                      : activity.entityType || 'Student'
                return (
                  <li key={activity.id}>
                    <span className="student-timeline-dot" />
                    <div>
                      <p>
                        <strong>{activity.actor}</strong> {activity.description}{' '}
                        {targetPage && activity.entityId && onOpenRecord ? (
                          <button
                            className="pel-link-btn"
                            onClick={() => onOpenRecord(targetPage, activity.entityId!)}
                            style={{ padding: 0, fontSize: 12 }}
                            type="button"
                          >
                            Open {label} →
                          </button>
                        ) : activity.entityType && activity.entityType !== 'Student' ? (
                          <span className="pel-muted-note" style={{ fontSize: 12 }}>
                            ({label})
                          </span>
                        ) : null}
                      </p>
                      <time>{formatDateTime(activity.occurredAt)}</time>
                    </div>
                  </li>
                )
              })}
            </ol>
          ) : (
            <p className="student-profile-note student-profile-note-empty">
              No activity recorded for this student yet.
            </p>
          )}
        </section>
      )}

      {activeTab === 'mgmt' && (
        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Management</h2>
            <span>OWNERSHIP &amp; STATUS</span>
          </div>
          <div className="student-assignee">
            <span className="student-assignee-avatar">
              {student.assignedEmployee ? getInitials(student.assignedEmployee) : '—'}
            </span>
            <div>
              <strong>
                {formatAssignedLabel(
                  student.assignedEmployeeId,
                  student.assignedEmployee,
                  currentUserId,
                )}
              </strong>
              <small>
                {student.assignedEmployeeId &&
                currentUserId &&
                student.assignedEmployeeId === currentUserId
                  ? student.assignedEmployee || 'Assigned employee'
                  : 'Assigned employee'}
              </small>
            </div>
          </div>
          <dl className="student-detail-grid">
            <div>
              <dt>Student status</dt>
              <dd>
                <span className={`pel-tone-badge ${statusTone(student.status)}`}>
                  {student.status}
                </span>
              </dd>
            </div>
            <div>
              <dt>Registration date</dt>
              <dd>{formatDate(student.registrationDate)}</dd>
            </div>
          </dl>
        </section>
      )}

      {showUploadModal && (
        <div
          aria-label={`Upload document for ${student.fullName}`}
          aria-modal="true"
          className="pel-modal-backdrop"
          role="dialog"
        >
          <form className="pel-modal-panel" onSubmit={(e) => void handleUploadDocument(e)}>
            <div className="pel-modal-header">
              <div>
                <p className="pel-panel-eyebrow">STUDENT DOCUMENTS</p>
                <h2>Upload document</h2>
                <p>{student.fullName} ({student.id})</p>
              </div>
              <button
                aria-label="Close upload dialog"
                className="pel-icon-button"
                onClick={() => setShowUploadModal(false)}
                type="button"
              >
                ×
              </button>
            </div>
            <div className="pel-form-grid">
              <label className="pel-field pel-field-full">
                <span>Category *</span>
                <select
                  onChange={(e) => setUploadCategory(e.target.value)}
                  value={uploadCategory}
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </label>
              {student.applications.length > 0 && (
                <label className="pel-field pel-field-full">
                  <span>Application (optional)</span>
                  <select
                    onChange={(e) => setUploadAppId(e.target.value)}
                    value={uploadAppId}
                  >
                    <option value="">General student document</option>
                    {student.applications.map((app) => (
                      <option key={app.id ?? app.reference} value={app.id ?? ''}>
                        {app.reference} — {app.institution}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="pel-field pel-field-full">
                <span>Choose file *</span>
                <input
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.txt"
                  onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                  required
                  type="file"
                />
              </label>
              <label className="pel-field pel-field-full">
                <span>Notes</span>
                <textarea
                  onChange={(e) => setUploadNotes(e.target.value)}
                  placeholder="Optional context about this document"
                  rows={2}
                  value={uploadNotes}
                />
              </label>
            </div>
            <div className="pel-modal-actions">
              <button
                className="pel-secondary-action"
                disabled={uploading}
                onClick={() => setShowUploadModal(false)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="pel-primary-action"
                disabled={uploading || !uploadFile}
                type="submit"
              >
                {uploading ? 'Uploading…' : 'Upload file'}
              </button>
            </div>
          </form>
        </div>
      )}

      {selectedDoc && (
        <div
          aria-label={selectedDoc.originalName}
          aria-modal="true"
          className="pel-modal-backdrop"
          role="dialog"
        >
          <div className="pel-modal-panel pel-modal-lg">
            <div className="pel-modal-header">
              <div>
                <p className="pel-panel-eyebrow">{selectedDoc.category}</p>
                <h2>{selectedDoc.originalName}</h2>
                <p>
                  {formatFileSize(selectedDoc.sizeBytes)} · {selectedDoc.mimeType}
                  {selectedDoc.application
                    ? ` · ${selectedDoc.application.reference}`
                    : ''}
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className={`pel-tone-badge ${statusTone(selectedDoc.status)}`}>
                  {formatBadgeLabel(selectedDoc.status)}
                </span>
                <button
                  aria-label="Close document details"
                  className="pel-icon-button"
                  onClick={() => {
                    clearPreview()
                    setSelectedDoc(null)
                    setConfirmDeleteDoc(null)
                  }}
                  type="button"
                >
                  ×
                </button>
              </div>
            </div>

            {docError && (
              <div className="pel-inline-alert is-error" role="alert" style={{ marginBottom: 12 }}>
                {docError}
              </div>
            )}

            {selectedDoc.description && (
              <p className="pel-note-box">{selectedDoc.description}</p>
            )}

            {previewLoading && (
              <div className="student-request-state" role="status" style={{ marginBottom: 12 }}>
                Loading preview…
              </div>
            )}
            {previewError && (
              <div className="pel-inline-alert is-error" role="alert" style={{ marginBottom: 12 }}>
                {previewError}
              </div>
            )}
            {previewUrl && !previewLoading && (
              <div
                style={{
                  marginBottom: 16,
                  border: '1px solid var(--line)',
                  borderRadius: 8,
                  overflow: 'hidden',
                  background: '#f8fafc',
                  textAlign: 'center',
                }}
              >
                {previewMimeType.startsWith('image/') ? (
                  <img
                    alt={selectedDoc.originalName}
                    src={previewUrl}
                    style={{ maxWidth: '100%', maxHeight: 480, objectFit: 'contain', display: 'block', margin: '0 auto' }}
                  />
                ) : previewMimeType === 'application/pdf' ? (
                  <iframe
                    src={previewUrl}
                    style={{ width: '100%', height: 500, border: 0, display: 'block' }}
                    title={selectedDoc.originalName}
                  />
                ) : null}
              </div>
            )}

            <div className="pel-modal-actions" style={{ justifyContent: 'flex-start' }}>
              <button
                className="pel-primary-action"
                onClick={() => void handleDownloadDocument(selectedDoc.id, selectedDoc.originalName)}
                type="button"
              >
                Download file
              </button>
              {canDeleteDocs && confirmDeleteDoc?.id !== selectedDoc.id && (
                <button
                  className="pel-danger-action"
                  onClick={() => setConfirmDeleteDoc({ id: selectedDoc.id, name: selectedDoc.originalName })}
                  type="button"
                >
                  Move to Trash
                </button>
              )}
            </div>

            {canDeleteDocs && confirmDeleteDoc?.id === selectedDoc.id && (
              <div className="pel-inline-alert is-error" role="alert" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <span>
                  Move <strong>{selectedDoc.originalName}</strong> to Trash? You can restore it from Settings → Trash.
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="pel-secondary-action"
                    disabled={deletingDocId === selectedDoc.id}
                    onClick={() => setConfirmDeleteDoc(null)}
                    type="button"
                  >
                    Cancel
                  </button>
                  <button
                    className="pel-danger-action"
                    disabled={deletingDocId === selectedDoc.id}
                    onClick={() => void handleDeleteDocument(selectedDoc.id)}
                    type="button"
                  >
                    {deletingDocId === selectedDoc.id ? 'Moving…' : 'Move to Trash'}
                  </button>
                </div>
              </div>
            )}

            {(canReviewDocs || canUploadDocs) && (
              <form className="pel-inline-form" onSubmit={(e) => void handleSaveReview(e)}>
                <h3>Review &amp; notes</h3>
                {canReviewDocs && (
                  <label className="pel-field">
                    <span>Status</span>
                    <select
                      onChange={(e) => setReviewStatus(e.target.value)}
                      value={reviewStatus}
                    >
                      {DOC_STATUSES.map((s) => (
                        <option key={s.value} value={s.value}>{s.label}</option>
                      ))}
                    </select>
                  </label>
                )}
                <textarea
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Add a note about this document…"
                  rows={2}
                  value={reviewNote}
                />
                <button className="pel-secondary-action" disabled={savingReview} type="submit">
                  {savingReview ? 'Saving…' : 'Save review'}
                </button>
              </form>
            )}

            <div className="pel-history-list">
              <h3>Review notes</h3>
              {selectedDoc.reviewNotes.length === 0 ? (
                <p className="pel-muted-note">No review notes yet.</p>
              ) : (
                <ul>
                  {selectedDoc.reviewNotes.map((n) => (
                    <li key={n.id}>
                      <strong>
                        {n.createdBy ? `${n.createdBy.firstName} ${n.createdBy.lastName}` : 'System'}
                      </strong>
                      <p>{n.note}</p>
                      <small>{formatDateTime(n.createdAt)}</small>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="pel-history-list">
              <h3>Status history</h3>
              {selectedDoc.statusHistory.length === 0 ? (
                <p className="pel-muted-note">No status changes recorded yet.</p>
              ) : (
                <ul>
                  {selectedDoc.statusHistory.map((h) => (
                    <li key={h.id}>
                      <strong>{h.status.replaceAll('_', ' ')}</strong>
                      {h.note && <p>{h.note}</p>}
                      <small>
                        {h.changedBy ? `${h.changedBy.firstName} ${h.changedBy.lastName} · ` : ''}
                        {formatDateTime(h.changedAt)}
                      </small>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

export default StudentProfile
