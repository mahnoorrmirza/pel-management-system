import { getInitials } from '../students/studentData'
import {
  documentStatuses,
  getDocumentDate,
} from './documentData'
import type { ApplicationRecord } from '../applications/types'
import type { StudentDocument, DocumentStatus } from './types'

type DocumentTableProps = {
  documents: StudentDocument[]
  applicationsById: Map<string, ApplicationRecord>
  onSelectDocument: (id: string) => void
  onSelectStudent?: (id: string) => void
  onChangeStatus: (id: string, status: DocumentStatus) => void
}

function DocumentTable({
  documents,
  applicationsById,
  onSelectDocument,
  onSelectStudent,
  onChangeStatus,
}: DocumentTableProps) {
  if (documents.length === 0) {
    return (
      <div className="student-empty-state">
        <span className="student-empty-icon" aria-hidden="true">⌕</span>
        <strong>No documents match these filters</strong>
        <p>Try a different search or clear one of the selected filters.</p>
      </div>
    )
  }

  return (
    <div className="document-table-scroll">
      <table className="document-table">
        <thead>
          <tr>
            <th scope="col">DOCUMENT</th>
            <th scope="col">STUDENT</th>
            <th scope="col">RELATED APPLICATION</th>
            <th scope="col">UPLOADED</th>
            <th scope="col">UPLOADED BY</th>
            <th scope="col">STATUS</th>
            <th scope="col"><span className="sr-only">Open document</span></th>
          </tr>
        </thead>
        <tbody>
          {documents.map((document) => {
            const application = applicationsById.get(document.applicationId)

            return (
              <tr key={document.id}>
                <td>
                  <div className="document-file-cell">
                    <span className="document-file-icon" aria-hidden="true">
                      {document.fileType === 'application/pdf' ? 'PDF' : 'IMG'}
                    </span>
                    <span>
                      <button
                        className="student-name-link document-name-link"
                        onClick={() => onSelectDocument(document.id)}
                        type="button"
                      >
                        {document.fileName}
                      </button>
                      <small>{document.category}</small>
                    </span>
                  </div>
                </td>
                <td>
                  <div className="student-table-person">
                    <span className="student-row-avatar">
                      {getInitials(document.studentName)}
                    </span>
                    <span>
                      {onSelectStudent ? (
                        <button
                          className="student-name-link"
                          onClick={() => onSelectStudent(document.studentId)}
                          type="button"
                        >
                          {document.studentName}
                        </button>
                      ) : (
                        <strong className="document-student-name">
                          {document.studentName}
                        </strong>
                      )}
                      <small>{document.studentId}</small>
                    </span>
                  </div>
                </td>
                <td>
                  {application ? (
                    <span className="document-application-cell">
                      <strong>{application.id}</strong>
                      <small>{application.university}</small>
                    </span>
                  ) : (
                    <span className="document-unlinked">Not linked</span>
                  )}
                </td>
                <td>{getDocumentDate(document.uploadedAt)}</td>
                <td>{document.uploadedBy}</td>
                <td>
                  <label className="sr-only" htmlFor={`document-status-${document.id}`}>
                    Change status for {document.fileName}
                  </label>
                  <select
                    className={`document-status-select document-status-${document.status.toLowerCase().replaceAll(' ', '-')}`}
                    id={`document-status-${document.id}`}
                    onChange={(event) => {
                      const status = documentStatuses.find(
                        (candidate) => candidate === event.target.value,
                      )
                      if (status) onChangeStatus(document.id, status)
                    }}
                    value={document.status}
                  >
                    {documentStatuses.map((status) => (
                      <option key={status}>{status}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <button
                    aria-label={`View details for ${document.fileName}`}
                    className="student-row-open"
                    onClick={() => onSelectDocument(document.id)}
                    type="button"
                  >
                    →
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export default DocumentTable
