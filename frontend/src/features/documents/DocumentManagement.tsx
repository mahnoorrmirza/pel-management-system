import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import {
  apiClient,
  type ApplicationApiRecord,
  type DocumentApiRecord,
  type StudentApiRecord,
} from '../../api/apiClient'
import { useAuth } from '../../auth/AuthContext'
import {
  formatBadgeLabel,
  getStatusBadgeClass,
} from '../../components/ui/statusTone'
import { useWorkspaceSettings } from '../../settings/WorkspaceSettingsContext'
import './Documents.css'

type DocumentManagementProps = {
  searchQuery?: string
  onSearchQueryChange?: (value: string) => void
  recordToOpen?: { page: string; id: string; token: number } | null
}

const DEFAULT_CATEGORIES = [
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

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export default function DocumentManagement({
  searchQuery = '',
  recordToOpen,
}: DocumentManagementProps) {
  const { state } = useAuth()
  const { getActiveOptions, formatDateTime } = useWorkspaceSettings()
  const perms = state.user?.permissions ?? []
  const isAdmin = state.user?.roles.some((r) => r.key === 'admin') ?? false
  const canUpload = isAdmin || perms.includes('documents.upload')
  const canReview = isAdmin || perms.includes('documents.review')
  const canDelete = isAdmin || perms.includes('documents.delete')

  const configuredCategories = getActiveOptions('DOCUMENT_CATEGORIES')
  const categories = configuredCategories.length > 0 ? configuredCategories : DEFAULT_CATEGORIES

  const [documents, setDocuments] = useState<DocumentApiRecord[]>([])
  const [students, setStudents] = useState<StudentApiRecord[]>([])
  const [studentApps, setStudentApps] = useState<ApplicationApiRecord[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [localSearch, setLocalSearch] = useState(searchQuery)
  const [categoryFilter, setCategoryFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [showUpload, setShowUpload] = useState(false)
  const [uploadStudentId, setUploadStudentId] = useState('')
  const [uploadAppId, setUploadAppId] = useState('')
  const [uploadCategory, setUploadCategory] = useState('Passport')
  const [uploadDescription, setUploadDescription] = useState('')
  const [uploadFile, setUploadFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)

  const [selected, setSelected] = useState<DocumentApiRecord | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewMimeType, setPreviewMimeType] = useState('')
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState('')
  const previewUrlRef = useRef<string | null>(null)
  const detailRequestSeqRef = useRef(0)
  const [reviewStatus, setReviewStatus] = useState('UNDER_REVIEW')
  const [reviewNote, setReviewNote] = useState('')
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; name: string } | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const clearPreview = useCallback(() => {
    detailRequestSeqRef.current += 1
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current)
      previewUrlRef.current = null
    }
    setPreviewUrl(null)
    setPreviewMimeType('')
    setPreviewError('')
    setPreviewLoading(false)
  }, [])

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current)
        previewUrlRef.current = null
      }
    }
  }, [])

  const [prevSearchQuery, setPrevSearchQuery] = useState(searchQuery)
  if (searchQuery !== prevSearchQuery) {
    setPrevSearchQuery(searchQuery)
    setLocalSearch(searchQuery)
  }

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await apiClient.listDocuments({
        page,
        pageSize: 20,
        search: localSearch.trim() || undefined,
        category: categoryFilter || undefined,
        status: statusFilter || undefined,
      })
      setDocuments(res.data)
      setTotal(res.pagination.total)
      setTotalPages(Math.max(1, res.pagination.totalPages))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Give it another try.')
    } finally {
      setLoading(false)
    }
  }, [page, localSearch, categoryFilter, statusFilter])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const openDocumentDetails = useCallback(
    async (docId: string, fallbackName?: string) => {
      setError('')
      setNotice('')
      setConfirmDelete(null)
      clearPreview()
      const requestSeq = detailRequestSeqRef.current
      setLoadingDetail(true)
      try {
        const detail = await apiClient.getDocument(docId)
        if (detailRequestSeqRef.current !== requestSeq) return
        setSelected(detail)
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
            if (detailRequestSeqRef.current !== requestSeq) return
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
            if (detailRequestSeqRef.current !== requestSeq) return
            setPreviewError(
              previewErr instanceof Error
                ? previewErr.message
                : 'Could not load document preview.',
            )
          } finally {
            if (detailRequestSeqRef.current === requestSeq) {
              setPreviewLoading(false)
            }
          }
        }
      } catch (err) {
        if (detailRequestSeqRef.current !== requestSeq) return
        setError(err instanceof Error ? err.message : 'Could not load document details.')
      } finally {
        if (detailRequestSeqRef.current === requestSeq) {
          setLoadingDetail(false)
        }
      }
    },
    [clearPreview],
  )

  useEffect(() => {
    if (!recordToOpen?.id) return
    const timer = window.setTimeout(() => {
      void openDocumentDetails(recordToOpen.id)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [openDocumentDetails, recordToOpen?.id, recordToOpen?.token])

  async function openUploadModal() {
    setShowUpload(true)
    if (!categories.includes(uploadCategory) && categories.length > 0) {
      setUploadCategory(categories[0])
    }
    if (students.length === 0) {
      try {
        const res = await apiClient.listStudents({
          page: 1,
          pageSize: 100,
          sortBy: 'fullName',
          sortOrder: 'asc',
        })
        setStudents(res.data)
      } catch {
        // leave picker empty
      }
    }
  }

  useEffect(() => {
    let active = true
    void Promise.resolve().then(async () => {
      if (!uploadStudentId) {
        if (!active) return
        setStudentApps([])
        setUploadAppId('')
        return
      }
      try {
        const res = await apiClient.listApplications({ studentId: uploadStudentId, page: 1, pageSize: 50 })
        if (active) setStudentApps(res.data)
      } catch {
        if (active) setStudentApps([])
      }
    })
    return () => {
      active = false
    }
  }, [uploadStudentId])

  async function handleUpload(event: FormEvent) {
    event.preventDefault()
    if (!uploadFile || !uploadStudentId) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const formData = new FormData()
      formData.append('studentId', uploadStudentId)
      if (uploadAppId) formData.append('applicationId', uploadAppId)
      formData.append('category', uploadCategory)
      if (uploadDescription.trim()) formData.append('description', uploadDescription.trim())
      formData.append('file', uploadFile)
      await apiClient.uploadDocument(formData)
      setShowUpload(false)
      setUploadFile(null)
      setUploadDescription('')
      setNotice('Document uploaded securely.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload document.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDownload(doc: DocumentApiRecord) {
    setError('')
    try {
      const { blob, filename } = await apiClient.downloadDocument(doc.id, doc.originalName)
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = filename
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not download file.')
    }
  }

  async function handleReview(event: FormEvent) {
    event.preventDefault()
    if (!selected) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const updated = await apiClient.updateDocument(selected.id, {
        ...(canReview ? { status: reviewStatus } : {}),
        ...(reviewNote.trim() ? { note: reviewNote.trim() } : {}),
      })
      setSelected(updated)
      setReviewNote('')
      setNotice('Changes saved.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update document.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(docId: string) {
    setDeletingId(docId)
    setError('')
    setNotice('')
    try {
      const result = await apiClient.deleteDocument(docId)
      clearPreview()
      setSelected(null)
      setConfirmDelete(null)
      if (result.fileCleanupWarning) {
        setNotice('Document moved to Trash, though the stored file reported a cleanup warning. Please ask your administrator to check server storage logs.')
      } else {
        setNotice('Document moved to Trash. You can restore it from Settings → Trash.')
      }
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete document.')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="pel-module-shell">
      <header className="leads-header">
        <div>
          <p className="pel-panel-eyebrow">STUDENT FILES</p>
          <h1>Documents</h1>
          <p>Upload, review, and download real files linked to student and application records.</p>
        </div>
        <div className="leads-header-actions">
          <button className="pel-secondary-action" onClick={() => void load()} type="button">Refresh</button>
          {canUpload && (
            <button className="pel-primary-action" onClick={() => void openUploadModal()} type="button">
              + Upload file
            </button>
          )}
        </div>
      </header>

      {error && <div className="pel-inline-alert is-error" role="alert">{error}</div>}
      {notice && <div className="pel-inline-alert is-success" role="status">{notice}</div>}

      <section className="pel-filter-bar">
        <input
          aria-label="Search documents"
          onChange={(e) => {
            setPage(1)
            setLocalSearch(e.target.value)
          }}
          placeholder="Search filename, category, student..."
          type="search"
          value={localSearch}
        />
        <select
          aria-label="Filter by category"
          onChange={(e) => {
            setPage(1)
            setCategoryFilter(e.target.value)
          }}
          value={categoryFilter}
        >
          <option value="">All categories</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select
          aria-label="Filter by status"
          onChange={(e) => {
            setPage(1)
            setStatusFilter(e.target.value)
          }}
          value={statusFilter}
        >
          <option value="">All statuses</option>
          {DOC_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </section>

      <section className="pel-table-card">
        {loadingDetail && (
          <div className="pel-inline-alert" role="status" style={{ marginBottom: 12 }}>
            Loading document details…
          </div>
        )}
        {canDelete && confirmDelete && !selected && (
          <div
            className="pel-inline-alert is-error"
            role="alert"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}
          >
            <span>
              Move <strong>{confirmDelete.name}</strong> to Trash? You can restore it from Settings → Trash.
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className="pel-secondary-action"
                disabled={deletingId === confirmDelete.id}
                onClick={() => setConfirmDelete(null)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="pel-danger-action"
                disabled={deletingId === confirmDelete.id}
                onClick={() => void handleDelete(confirmDelete.id)}
                type="button"
              >
                {deletingId === confirmDelete.id ? 'Moving…' : 'Move to Trash'}
              </button>
            </div>
          </div>
        )}
        {loading ? (
          <div className="pel-empty-state"><strong>Loading documents…</strong></div>
        ) : documents.length === 0 ? (
          <div className="pel-empty-state">
            <strong>Nothing here yet.</strong>
            <p>Upload a student document (PDF, image, Word, Excel, or text up to 10 MB).</p>
          </div>
        ) : (
          <>
            <div className="pel-table-wrap">
              <table className="pel-data-table">
                <thead>
                  <tr>
                    <th>File</th>
                    <th>Student</th>
                    <th>Category</th>
                    <th>Size</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {documents.map((doc) => (
                    <tr key={doc.id}>
                      <td>
                        <strong>{doc.originalName}</strong>
                        <small>{doc.application ? doc.application.reference : 'General student file'}</small>
                      </td>
                      <td>
                        <strong>{doc.student.fullName}</strong>
                        <small>{doc.student.reference}</small>
                      </td>
                      <td>{doc.category}</td>
                      <td>{formatBytes(doc.sizeBytes)}</td>
                      <td><span className={getStatusBadgeClass(doc.status)}>{formatBadgeLabel(doc.status)}</span></td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <button
                          className="pel-link-btn"
                          onClick={() => void openDocumentDetails(doc.id, doc.originalName)}
                          type="button"
                        >
                          View
                        </button>
                        <button className="pel-link-btn" onClick={() => void handleDownload(doc)} type="button">Download</button>
                        {canDelete && (
                          <button
                            className="pel-link-btn"
                            disabled={deletingId === doc.id}
                            onClick={() => {
                              setError('')
                              setNotice('')
                              setConfirmDelete({ id: doc.id, name: doc.originalName })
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
            <footer className="pel-pagination">
              <span>{total} document{total === 1 ? '' : 's'}</span>
              <div>
                <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} type="button">Previous</button>
                <span>Page {page} of {totalPages}</span>
                <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} type="button">Next</button>
              </div>
            </footer>
          </>
        )}
      </section>

      {showUpload && (
        <div className="pel-modal-backdrop" role="dialog" aria-modal="true" aria-label="Upload document">
          <form className="pel-modal-panel" onSubmit={handleUpload}>
            <div className="pel-modal-header">
              <h2>Upload document</h2>
              <button className="pel-icon-button" onClick={() => setShowUpload(false)} type="button">×</button>
            </div>
            <div className="pel-form-grid">
              <label className="pel-field pel-field-full">
                <span>Student *</span>
                <select required value={uploadStudentId} onChange={(e) => setUploadStudentId(e.target.value)}>
                  <option value="">Select a student…</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>{s.fullName} ({s.reference})</option>
                  ))}
                </select>
              </label>
              <label className="pel-field pel-field-full">
                <span>Application (optional)</span>
                <select value={uploadAppId} onChange={(e) => setUploadAppId(e.target.value)}>
                  <option value="">General student document</option>
                  {studentApps.map((app) => (
                    <option key={app.id} value={app.id}>{app.reference} — {app.university}</option>
                  ))}
                </select>
              </label>
              <label className="pel-field pel-field-full">
                <span>Category *</span>
                <select value={uploadCategory} onChange={(e) => setUploadCategory(e.target.value)}>
                  {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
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
                <textarea rows={2} value={uploadDescription} onChange={(e) => setUploadDescription(e.target.value)} />
              </label>
            </div>
            <div className="pel-modal-actions">
              <button className="pel-secondary-action" onClick={() => setShowUpload(false)} type="button">Cancel</button>
              <button className="pel-primary-action" disabled={saving || !uploadFile} type="submit">
                {saving ? 'Uploading…' : 'Upload file'}
              </button>
            </div>
          </form>
        </div>
      )}

      {selected && (
        <div className="pel-modal-backdrop" role="dialog" aria-modal="true" aria-label={selected.originalName}>
          <div className="pel-modal-panel pel-modal-lg">
            <div className="pel-modal-header">
              <div>
                <p className="pel-panel-eyebrow">{selected.category}</p>
                <h2>{selected.originalName}</h2>
                <p>{selected.student.fullName} · {formatBytes(selected.sizeBytes)} · {selected.mimeType}</p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className={getStatusBadgeClass(selected.status)}>{formatBadgeLabel(selected.status)}</span>
                <button
                  aria-label="Close document details"
                  className="pel-icon-button"
                  onClick={() => {
                    clearPreview()
                    setSelected(null)
                    setConfirmDelete(null)
                  }}
                  type="button"
                >
                  ×
                </button>
              </div>
            </div>
            {error && (
              <div className="pel-inline-alert is-error" role="alert" style={{ marginBottom: 12 }}>
                {error}
              </div>
            )}
            {selected.description && <p className="pel-note-box">{selected.description}</p>}
            {previewLoading && (
              <div className="pel-inline-alert" role="status" style={{ marginBottom: 12 }}>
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
                    alt={selected.originalName}
                    src={previewUrl}
                    style={{ maxWidth: '100%', maxHeight: 480, objectFit: 'contain', display: 'block', margin: '0 auto' }}
                  />
                ) : previewMimeType === 'application/pdf' ? (
                  <iframe
                    src={previewUrl}
                    style={{ width: '100%', height: 500, border: 0, display: 'block' }}
                    title={selected.originalName}
                  />
                ) : null}
              </div>
            )}
            <div className="pel-modal-actions" style={{ justifyContent: 'flex-start' }}>
              <button className="pel-primary-action" onClick={() => void handleDownload(selected)} type="button">
                Download file
              </button>
              {canDelete && confirmDelete?.id !== selected.id && (
                <button
                  className="pel-danger-action"
                  onClick={() => setConfirmDelete({ id: selected.id, name: selected.originalName })}
                  type="button"
                >
                  Move to Trash
                </button>
              )}
            </div>
            {canDelete && confirmDelete?.id === selected.id && (
              <div className="pel-inline-alert is-error" role="alert" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
                <span>
                  Move <strong>{selected.originalName}</strong> to Trash? You can restore it from Settings → Trash.
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="pel-secondary-action"
                    disabled={deletingId === selected.id}
                    onClick={() => setConfirmDelete(null)}
                    type="button"
                  >
                    Cancel
                  </button>
                  <button
                    className="pel-danger-action"
                    disabled={deletingId === selected.id}
                    onClick={() => void handleDelete(selected.id)}
                    type="button"
                  >
                    {deletingId === selected.id ? 'Moving…' : 'Move to Trash'}
                  </button>
                </div>
              </div>
            )}
            {(canReview || canUpload) && (
              <form className="pel-inline-form" onSubmit={handleReview}>
                <h3>Review &amp; notes</h3>
                {canReview && (
                  <label className="pel-field">
                    <span>Status</span>
                    <select value={reviewStatus} onChange={(e) => setReviewStatus(e.target.value)}>
                      {DOC_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                    </select>
                  </label>
                )}
                <textarea
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Add review note..."
                  rows={2}
                  value={reviewNote}
                />
                <button className="pel-secondary-action" disabled={saving} type="submit">Save review</button>
              </form>
            )}
            <div className="pel-history-list">
              <h3>Review notes</h3>
              {selected.reviewNotes.length === 0 ? (
                <p className="pel-muted-note">No review notes yet.</p>
              ) : (
                <ul>
                  {selected.reviewNotes.map((n) => (
                    <li key={n.id}>
                      <strong>{n.createdBy ? `${n.createdBy.firstName} ${n.createdBy.lastName}` : 'System'}</strong>
                      <p>{n.note}</p>
                      <small>{formatDateTime(n.createdAt)}</small>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="pel-history-list">
              <h3>Status history</h3>
              {selected.statusHistory.length === 0 ? (
                <p className="pel-muted-note">No status changes recorded yet.</p>
              ) : (
                <ul>
                  {selected.statusHistory.map((h) => (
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
    </div>
  )
}
