import { getInitials } from '../students/studentData'
import type { ApplicationRecord } from '../applications/types'
import type { Student } from '../students/types'
import DocumentTable from './DocumentTable'
import { requiredCategoriesForStudent } from './documentData'
import type { DocumentStatus, StudentDocument } from './types'

type StudentDocumentProfileProps = {
  student: Student
  documents: StudentDocument[]
  applicationsById: Map<string, ApplicationRecord>
  onBack: () => void
  onUpload: () => void
  onSelectDocument: (id: string) => void
  onChangeStatus: (id: string, status: DocumentStatus) => void
}

const acceptedStatuses: DocumentStatus[] = [
  'Uploaded',
  'Under Review',
  'Approved',
]

function StudentDocumentProfile({
  student,
  documents,
  applicationsById,
  onBack,
  onUpload,
  onSelectDocument,
  onChangeStatus,
}: StudentDocumentProfileProps) {
  const requiredCategories = requiredCategoriesForStudent(student)
  const checklist = requiredCategories.map((category) => {
    const matching = documents
      .filter((document) => document.category === category)
      .sort((first, second) => second.uploadedAt.localeCompare(first.uploadedAt))
    const accepted = matching.find((document) =>
      acceptedStatuses.includes(document.status),
    )
    const latest = matching[0]

    return {
      category,
      hasRecord: Boolean(latest),
      satisfied: Boolean(accepted),
      status: accepted?.status ?? latest?.status,
    }
  })
  const missingCount = checklist.filter((item) => !item.satisfied).length

  return (
    <section
      aria-labelledby="student-document-profile-title"
      className="student-document-profile"
    >
      <button className="student-back-button" onClick={onBack} type="button">
        <span aria-hidden="true">←</span> Back to documents
      </button>

      <header className="student-profile-heading">
        <div className="student-profile-identity">
          <span className="student-profile-avatar document-profile-avatar">
            {getInitials(student.fullName)}
          </span>
          <div>
            <p className="student-eyebrow">STUDENT DOCUMENT PROFILE</p>
            <h1 id="student-document-profile-title">{student.fullName}</h1>
            <span className="student-profile-id">{student.id}</span>
          </div>
        </div>
        <button className="student-primary-button" onClick={onUpload} type="button">
          <span aria-hidden="true">+</span>
          Upload document
        </button>
      </header>

      <div className="student-summary-row document-profile-summary">
        <div className="student-summary-card">
          <span className="summary-label">Documents on file</span>
          <strong>{documents.length}</strong>
          <span className="summary-caption">Fictional demo records</span>
        </div>
        <div className="student-summary-card">
          <span className="summary-label">Required checklist</span>
          <strong>{checklist.length - missingCount}/{checklist.length}</strong>
          <span className="summary-caption">Received, reviewing or approved</span>
        </div>
        <div className={`student-summary-card${missingCount ? ' document-missing-summary' : ''}`}>
          <span className="summary-label">Missing / pending</span>
          <strong>{missingCount}</strong>
          <span className="summary-caption">Needs attention for this demo checklist</span>
        </div>
      </div>

      <section aria-label="Required documents" className="student-profile-card document-checklist-card">
        <div className="student-card-heading">
          <h2>Required document checklist</h2>
          <span>DEMO GUIDANCE</span>
        </div>
        <p className="document-checklist-note">
          This illustrative checklist is based on the student&apos;s intended degree. Confirm
          requirements for each country and university before using it operationally.
        </p>
        <ul className="document-checklist">
          {checklist.map((item) => (
            <li
              className={item.satisfied ? 'document-checklist-complete' : 'document-checklist-pending'}
              key={item.category}
            >
              <span aria-hidden="true">{item.satisfied ? '✓' : '!'}</span>
              <strong>{item.category}</strong>
              <small>
                {item.satisfied
                  ? item.status
                  : item.hasRecord
                    ? `${item.status} · needs attention`
                    : 'Not on file'}
              </small>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Student documents" className="student-list-panel document-profile-list">
        <div className="student-list-heading">
          <div>
            <h2>Uploaded documents</h2>
            <p>{documents.length} document records</p>
          </div>
          <span className="student-list-caption">{student.intendedDestination} · {student.intendedDegree}</span>
        </div>
        <DocumentTable
          applicationsById={applicationsById}
          documents={documents}
          onChangeStatus={onChangeStatus}
          onSelectDocument={onSelectDocument}
        />
      </section>
    </section>
  )
}

export default StudentDocumentProfile
