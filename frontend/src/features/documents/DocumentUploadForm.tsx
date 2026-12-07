import { useState, type ChangeEvent, type FormEvent } from 'react'
import type { ApplicationRecord } from '../applications/types'
import type { Student } from '../students/types'
import {
  getDocumentCategories,
  isDocumentCategory,
  validateDocumentFile,
} from './documentData'
import { getAssignableEmployeeNames } from '../employees/employeeData'
import type { DocumentCategory, DocumentFormValues } from './types'

type DocumentUploadFormProps = {
  students: Student[]
  applications: ApplicationRecord[]
  initialStudentId?: string
  onCancel: () => void
  onSave: (values: DocumentFormValues) => void
}

function getExpectedMimeType(fileName: string) {
  const extension = fileName.split('.').pop()?.toLowerCase()
  if (extension === 'pdf') return 'application/pdf'
  if (extension === 'png') return 'image/png'
  return 'image/jpeg'
}

function DocumentUploadForm({
  students,
  applications,
  initialStudentId = '',
  onCancel,
  onSave,
}: DocumentUploadFormProps) {
  const [studentId, setStudentId] = useState(initialStudentId)
  const [category, setCategory] = useState<DocumentCategory>('Passport')
  const [applicationId, setApplicationId] = useState('')
  const [uploadedBy, setUploadedBy] = useState(
    () => getAssignableEmployeeNames()[0] ?? '',
  )
  const [description, setDescription] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState('')
  const [isReadingFile, setIsReadingFile] = useState(false)
  const documentCategories = getDocumentCategories()
  const employeeOptions = getAssignableEmployeeNames(uploadedBy)

  const selectedStudent = students.find((student) => student.id === studentId)
  const matchingApplications = applications.filter(
    (application) => application.studentId === studentId,
  )

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null
    setFileError('')
    if (!file) {
      setSelectedFile(null)
      return
    }

    const error = validateDocumentFile(file.name, file.type, file.size)
    if (error) {
      setSelectedFile(null)
      event.target.value = ''
      setFileError(error)
      return
    }
    setSelectedFile(file)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedStudent || !selectedFile) {
      setFileError('Select an existing student and a supported file.')
      return
    }

    const fileErrorMessage = validateDocumentFile(
      selectedFile.name,
      selectedFile.type,
      selectedFile.size,
    )
    if (fileErrorMessage) {
      setFileError(fileErrorMessage)
      return
    }

    setFileError('')
    setIsReadingFile(true)
    const reader = new FileReader()
    reader.onerror = () => {
      setFileError('The selected file could not be read. Choose it again and retry.')
      setIsReadingFile(false)
    }
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setFileError('The selected file could not be read as a demo attachment.')
        setIsReadingFile(false)
        return
      }

      const payload = reader.result.slice(reader.result.indexOf(',') + 1)
      const fileType = selectedFile.type || getExpectedMimeType(selectedFile.name)
      const values: DocumentFormValues = {
        studentId,
        category,
        applicationId,
        uploadedBy,
        description: description.trim(),
        fileName: selectedFile.name,
        fileType,
        fileSizeBytes: selectedFile.size,
        fileDataUrl: `data:${fileType};base64,${payload}`,
      }
      onSave(values)
      setIsReadingFile(false)
    }
    reader.readAsDataURL(selectedFile)
  }

  return (
    <div
      className="student-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isReadingFile) onCancel()
      }}
    >
      <section
        aria-labelledby="document-upload-title"
        aria-modal="true"
        className="student-form-dialog document-upload-dialog"
        role="dialog"
      >
        <header className="student-form-header">
          <div>
            <p className="student-eyebrow">DOCUMENT MANAGEMENT</p>
            <h2 id="document-upload-title">Upload a document</h2>
            <p>Attach a small demo file to an existing student record.</p>
          </div>
          <button
            aria-label="Close document form"
            className="student-form-close"
            disabled={isReadingFile}
            onClick={onCancel}
            type="button"
          >
            ×
          </button>
        </header>

        <form className="student-form" onSubmit={handleSubmit}>
          <fieldset>
            <legend>Student &amp; document</legend>
            <div className="student-form-grid">
              <label className="form-field form-field-wide">
                <span>Student <b>*</b></span>
                <select
                  autoComplete="off"
                  name="studentId"
                  onChange={(event) => {
                    setStudentId(event.target.value)
                    setApplicationId('')
                  }}
                  required
                  value={studentId}
                >
                  <option disabled value="">Select a student</option>
                  {students.map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.fullName} · {student.id}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span>Document category <b>*</b></span>
                <select
                  name="category"
                  onChange={(event) => {
                    if (isDocumentCategory(event.target.value)) {
                      setCategory(event.target.value)
                    }
                  }}
                  required
                  value={category}
                >
                  {documentCategories.map((documentCategory) => (
                    <option key={documentCategory}>{documentCategory}</option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span>Related application <small>Optional</small></span>
                <select
                  name="applicationId"
                  onChange={(event) => setApplicationId(event.target.value)}
                  value={applicationId}
                >
                  <option value="">Not linked to an application</option>
                  {matchingApplications.map((application) => (
                    <option key={application.id} value={application.id}>
                      {application.id} · {application.university}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span>Uploaded by <b>*</b></span>
                <select
                  name="uploadedBy"
                  onChange={(event) => setUploadedBy(event.target.value)}
                  required
                  value={uploadedBy}
                >
                  {employeeOptions.map((uploader) => (
                    <option key={uploader}>{uploader}</option>
                  ))}
                </select>
              </label>
            </div>
          </fieldset>

          <fieldset>
            <legend>File &amp; description</legend>
            <div className="student-form-grid">
              <label className="form-field form-field-wide">
                <span>Choose file <b>*</b></span>
                <input
                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  aria-describedby="document-file-help"
                  name="documentFile"
                  onChange={handleFileChange}
                  required
                  type="file"
                />
                <small className="document-file-help" id="document-file-help">
                  PDF, JPG, JPEG or PNG · Maximum 1 MiB. Demo files are kept in this browser only.
                </small>
              </label>
              {selectedFile && (
                <div className="document-selected-file" role="status">
                  <strong>{selectedFile.name}</strong>
                  <span>{(selectedFile.size / 1024).toFixed(0)} KB selected</span>
                </div>
              )}
              {fileError && (
                <p className="document-upload-error" role="alert">{fileError}</p>
              )}
              <label className="form-field form-field-wide">
                <span>Description <small>Optional</small></span>
                <textarea
                  name="description"
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Add context for the reviewer..."
                  rows={3}
                  value={description}
                />
              </label>
            </div>
          </fieldset>

          <div className="document-security-warning" role="note">
            Do not upload genuine passports, identity documents, financial records or other sensitive
            files. This demonstration uses browser localStorage, which is not secure document storage.
          </div>

          <div className="student-form-actions">
            <span>Upload date is recorded when the file is saved.</span>
            <div>
              <button
                className="student-secondary-button"
                disabled={isReadingFile}
                onClick={onCancel}
                type="button"
              >
                Cancel
              </button>
              <button
                className="student-primary-button"
                disabled={isReadingFile}
                type="submit"
              >
                {isReadingFile ? 'Reading file…' : 'Save document'}
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  )
}

export default DocumentUploadForm
