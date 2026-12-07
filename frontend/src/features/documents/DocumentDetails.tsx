import { useState, type FormEvent } from 'react'
import { getInitials } from '../students/studentData'
import type { ApplicationRecord } from '../applications/types'
import type { Student } from '../students/types'
import { documentStatuses, getDocumentDate } from './documentData'
import { formatSystemDateTime } from '../settings/systemSettingsData'
import type { DocumentStatus, StudentDocument } from './types'

type DocumentDetailsProps = {
  document: StudentDocument
  student?: Student
  application?: ApplicationRecord
  onBack: () => void
  onOpenStudentProfile: () => void
  onChangeStatus: (status: DocumentStatus) => void
  onAddReviewNote: (note: string) => void
  onDelete: () => void
}

function formatDocumentDateTime(value: string) {
  return formatSystemDateTime(value)
}

function DocumentDetails({
  document,
  student,
  application,
  onBack,
  onOpenStudentProfile,
  onChangeStatus,
  onAddReviewNote,
  onDelete,
}: DocumentDetailsProps) {
  const [reviewNote, setReviewNote] = useState('')

  function handleAddReviewNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const note = reviewNote.trim()
    if (!note) return
    onAddReviewNote(note)
    setReviewNote('')
  }

  return (
    <section aria-labelledby="document-details-title" className="document-details">
      <button className="student-back-button" onClick={onBack} type="button">
        <span aria-hidden="true">←</span> Back to documents
      </button>

      <header className="student-profile-heading document-details-heading">
        <div className="student-profile-identity">
          <span className="student-profile-avatar document-profile-avatar">
            {getInitials(document.studentName)}
          </span>
          <div>
            <p className="student-eyebrow">DOCUMENT RECORD</p>
            <h1 id="document-details-title">{document.fileName}</h1>
            <span className="student-profile-id">{document.id}</span>
          </div>
        </div>
        <div className="document-details-actions">
          <label>
            <span className="sr-only">Document status</span>
            <select
              aria-label={`Document status for ${document.fileName}`}
              className={`document-status-select document-status-${document.status.toLowerCase().replaceAll(' ', '-')}`}
              onChange={(event) => {
                const status = documentStatuses.find(
                  (candidate) => candidate === event.target.value,
                )
                if (status) onChangeStatus(status)
              }}
              value={document.status}
            >
              {documentStatuses.map((status) => (
                <option key={status}>{status}</option>
              ))}
            </select>
          </label>
          <button
            className="student-delete-button"
            onClick={onDelete}
            type="button"
          >
            Delete document
          </button>
        </div>
      </header>

      <div className="document-detail-grid">
        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Student information</h2>
            <span>STUDENT RECORD</span>
          </div>
          <dl className="student-detail-grid">
            <div>
              <dt>Full name</dt>
              <dd>
                <button
                  className="student-name-link document-profile-student-link"
                  onClick={onOpenStudentProfile}
                  type="button"
                >
                  {student?.fullName ?? document.studentName}
                </button>
              </dd>
            </div>
            <div><dt>Student ID</dt><dd>{document.studentId}</dd></div>
            <div><dt>Email address</dt><dd>{student?.email ?? '—'}</dd></div>
            <div><dt>Country / destination</dt><dd>{student?.intendedDestination ?? '—'}</dd></div>
          </dl>
        </section>

        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Document information</h2>
            <span>FILE DETAILS</span>
          </div>
          <dl className="student-detail-grid">
            <div><dt>Category</dt><dd>{document.category}</dd></div>
            <div><dt>File type</dt><dd>{document.fileType || 'Unknown'}</dd></div>
            <div><dt>File size</dt><dd>{document.fileDataUrl ? `${(document.fileSizeBytes / 1024).toFixed(0)} KB` : 'Metadata-only demo record'}</dd></div>
            <div><dt>Upload date</dt><dd>{getDocumentDate(document.uploadedAt)}</dd></div>
            <div><dt>Uploaded by</dt><dd>{document.uploadedBy}</dd></div>
            <div><dt>Document status</dt><dd>{document.status}</dd></div>
          </dl>
          <div className="document-file-actions">
            {document.fileDataUrl ? (
              <>
                <a
                  className="student-secondary-button"
                  href={document.fileDataUrl}
                  rel="noreferrer"
                  target="_blank"
                >
                  View file
                </a>
                <a
                  className="document-download-link"
                  download={document.fileName}
                  href={document.fileDataUrl}
                >
                  Download file
                </a>
              </>
            ) : (
              <span className="document-sample-file-note">
                No binary file is attached to this fictional sample record.
              </span>
            )}
          </div>
        </section>

        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Related application</h2>
            <span>APPLICATION LINK</span>
          </div>
          {application ? (
            <dl className="student-detail-grid">
              <div><dt>Application ID</dt><dd>{application.id}</dd></div>
              <div><dt>University</dt><dd>{application.university}</dd></div>
              <div><dt>Program</dt><dd>{application.program}</dd></div>
              <div><dt>Intake</dt><dd>{application.intake}</dd></div>
            </dl>
          ) : (
            <p className="student-profile-note student-profile-note-empty">
              This document is not linked to an application.
            </p>
          )}
        </section>

        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Description</h2>
            <span>DOCUMENT CONTEXT</span>
          </div>
          <p className={`student-profile-note${document.description ? '' : ' student-profile-note-empty'}`}>
            {document.description || 'No description has been added.'}
          </p>
        </section>

        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Status history</h2>
            <span>{document.statusHistory.length} CHANGES</span>
          </div>
          {document.statusHistory.length ? (
            <ol className="student-activity-timeline">
              {document.statusHistory.map((entry) => (
                <li key={entry.id}>
                  <span className="student-timeline-dot" />
                  <div>
                    <p><strong>{entry.status}</strong> · {entry.note}</p>
                    <time>
                      {formatDocumentDateTime(entry.changedAt)} · {entry.changedBy}
                    </time>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="student-profile-note student-profile-note-empty">
              No status changes have been recorded.
            </p>
          )}
        </section>

        <section className="student-profile-card">
          <div className="student-card-heading">
            <h2>Review notes</h2>
            <span>{document.reviewNotes.length} NOTES</span>
          </div>
          <form className="document-review-form" onSubmit={handleAddReviewNote}>
            <label className="form-field">
              <span>Add a review note</span>
              <textarea
                aria-label="Review note"
                onChange={(event) => setReviewNote(event.target.value)}
                placeholder="Record the review outcome or required correction..."
                required
                rows={3}
                value={reviewNote}
              />
            </label>
            <button className="student-secondary-button" type="submit">
              Save review note
            </button>
          </form>
          {document.reviewNotes.length ? (
            <ol className="student-activity-timeline document-review-timeline">
              {document.reviewNotes.map((entry) => (
                <li key={entry.id}>
                  <span className="student-timeline-dot" />
                  <div>
                    <p><strong>{entry.createdBy}</strong> {entry.note}</p>
                    <time>{formatDocumentDateTime(entry.createdAt)}</time>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="student-profile-note student-profile-note-empty">
              No review notes have been added.
            </p>
          )}
        </section>
      </div>
    </section>
  )
}

export default DocumentDetails
