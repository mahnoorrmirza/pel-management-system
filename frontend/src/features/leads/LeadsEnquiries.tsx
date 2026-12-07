import { useEffect, useMemo, useState } from 'react'
import FollowUpForm from './FollowUpForm'
import LeadForm from './LeadForm'
import LeadProfile from './LeadProfile'
import LeadTable from './LeadTable'
import {
  createLeadId,
  getLeadSources,
  getLeadStatuses,
  getLocalDate,
  isFollowUpOverdue,
  isLeadRecord,
  LEAD_STORAGE_KEY,
  sampleLeads,
} from './leadData'
import type {
  FollowUpFormValues,
  Lead,
  LeadFormValues,
  LeadStatus,
} from './types'
import StudentRegistrationForm from '../students/StudentRegistrationForm'
import {
  createStudentId,
  isStudentRecord,
  sampleStudents,
  STUDENT_STORAGE_KEY,
} from '../students/studentData'
import type { Student, StudentFormValues } from '../students/types'
import { getEmployeeNames } from '../employees/employeeData'
import { dispatchDemoDataUpdated, getSystemSettings } from '../settings/systemSettingsData'
import './LeadsEnquiries.css'

type LeadsEnquiriesProps = {
  searchQuery: string
  onSearchQueryChange: (value: string) => void
  onNewLeadCountChange: (count: number) => void
  recordToOpen?: { id: string; token: number } | null
}

type LeadLoadResult = {
  leads: Lead[]
  error: string | null
}

type SortOrder = 'newest' | 'oldest'

const demoEmployee = 'Amina Rahman'

function loadDemoLeads(): LeadLoadResult {
  try {
    const stored = window.localStorage.getItem(LEAD_STORAGE_KEY)
    if (stored === null) {
      window.localStorage.setItem(LEAD_STORAGE_KEY, JSON.stringify(sampleLeads))
      return { leads: sampleLeads, error: null }
    }

    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed) || !parsed.every(isLeadRecord)) {
      return {
        leads: sampleLeads,
        error: 'Saved demo leads could not be read. Showing the included sample records instead.',
      }
    }

    return { leads: parsed, error: null }
  } catch (error) {
    return {
      leads: sampleLeads,
      error:
        error instanceof SyntaxError
          ? 'Saved demo leads contain invalid JSON. Showing the included sample records instead.'
          : 'Browser storage is unavailable. Lead changes will only last for this page session.',
    }
  }
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Unknown browser storage error.'
}

function getStudentRecords() {
  const stored = window.localStorage.getItem(STUDENT_STORAGE_KEY)
  if (stored === null) return sampleStudents

  const parsed: unknown = JSON.parse(stored)
  if (!Array.isArray(parsed) || !parsed.every(isStudentRecord)) {
    throw new Error('Saved student records are invalid. No conversion was made.')
  }
  return parsed as Student[]
}

function toStudentFormValues(lead: Lead): StudentFormValues {
  return {
    fullName: lead.fullName,
    email: lead.email,
    phone: lead.phone,
    dateOfBirth: '',
    city: lead.city,
    educationLevel: lead.currentEducation,
    previousQualification: lead.currentEducation,
    academicScore: lead.academicScore,
    intendedDestination: lead.intendedDestination,
    intendedDegree: lead.intendedDegree,
    preferredSubject: lead.preferredSubject,
    assignedEmployee: lead.assignedEmployee,
    notes: lead.notes,
    status: 'In progress',
  }
}

function normalizePhone(phone: string) {
  return phone.replace(/\D/g, '')
}

function LeadsEnquiries({
  searchQuery,
  onSearchQueryChange,
  onNewLeadCountChange,
  recordToOpen,
}: LeadsEnquiriesProps) {
  const [loaded] = useState(loadDemoLeads)
  const [leads, setLeads] = useState(loaded.leads)
  const [storageError, setStorageError] = useState(loaded.error)
  const [destinationFilter, setDestinationFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [sourceFilter, setSourceFilter] = useState('')
  const [employeeFilter, setEmployeeFilter] = useState('')
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest')
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(
    recordToOpen?.id ?? null,
  )
  const [isLeadFormOpen, setIsLeadFormOpen] = useState(false)
  const [editingLeadId, setEditingLeadId] = useState<string | null>(null)
  const [followUpLeadId, setFollowUpLeadId] = useState<string | null>(null)
  const [convertingLeadId, setConvertingLeadId] = useState<string | null>(null)
  const [confirmation, setConfirmation] = useState('')
  const { countries } = getSystemSettings().configuration
  const leadStatuses = getLeadStatuses()
  const leadSources = getLeadSources()

  useEffect(() => {
    onNewLeadCountChange(leads.filter((lead) => lead.status === 'New').length)
  }, [leads, onNewLeadCountChange])

  const filteredLeads = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    const filtered = leads.filter((lead) => {
      const matchesSearch =
        !query ||
        lead.fullName.toLowerCase().includes(query) ||
        lead.phone.toLowerCase().includes(query) ||
        lead.id.toLowerCase().includes(query)
      const matchesDestination =
        !destinationFilter || lead.intendedDestination === destinationFilter
      const matchesStatus = !statusFilter || lead.status === statusFilter
      const matchesSource = !sourceFilter || lead.source === sourceFilter
      const matchesEmployee =
        !employeeFilter || lead.assignedEmployee === employeeFilter

      return (
        matchesSearch &&
        matchesDestination &&
        matchesStatus &&
        matchesSource &&
        matchesEmployee
      )
    })

    return filtered.sort((first, second) =>
      sortOrder === 'newest'
        ? second.enquiryDate.localeCompare(first.enquiryDate)
        : first.enquiryDate.localeCompare(second.enquiryDate),
    )
  }, [
    destinationFilter,
    employeeFilter,
    leads,
    searchQuery,
    sortOrder,
    sourceFilter,
    statusFilter,
  ])

  const selectedLead = leads.find((lead) => lead.id === selectedLeadId)
  const followUpLead = leads.find((lead) => lead.id === followUpLeadId)
  const convertingLead = leads.find((lead) => lead.id === convertingLeadId)
  const overdueCount = leads.filter((lead) => isFollowUpOverdue(lead)).length
  const employeeOptions = getEmployeeNames()

  function persistLeads(updatedLeads: Lead[]) {
    setLeads(updatedLeads)
    try {
      window.localStorage.setItem(LEAD_STORAGE_KEY, JSON.stringify(updatedLeads))
      dispatchDemoDataUpdated()
      setStorageError(null)
    } catch (error) {
      setStorageError(
        `Changes are active for this session, but browser storage could not save them: ${getErrorMessage(error)}`,
      )
    }
  }

  function handleCreateLead(values: LeadFormValues) {
    const lead: Lead = {
      ...values,
      id: createLeadId(leads),
      enquiryDate: getLocalDate(),
      status: 'New',
      followUpDate: '',
      contactHistory: [],
    }
    persistLeads([lead, ...leads])
    setIsLeadFormOpen(false)
    setConfirmation(`${lead.id} added successfully.`)
  }

  function handleEditLead(values: LeadFormValues) {
    if (!editingLeadId) return
    const updatedLeads = leads.map((lead) =>
      lead.id === editingLeadId
        ? { ...lead, ...values }
        : lead,
    )
    persistLeads(updatedLeads)
    setEditingLeadId(null)
    setIsLeadFormOpen(false)
    setConfirmation(`${editingLeadId} updated successfully.`)
  }

  function handleDeleteLead(lead: Lead) {
    if (
      !window.confirm(
        `Delete ${lead.fullName} (${lead.id})? This will not delete any converted student or student conversion history.`,
      )
    ) return
    persistLeads(leads.filter((record) => record.id !== lead.id))
    setSelectedLeadId(null)
    setConfirmation(`${lead.id} was deleted.`)
  }

  function updateLead(leadId: string, update: (lead: Lead) => Lead) {
    persistLeads(leads.map((lead) => (lead.id === leadId ? update(lead) : lead)))
  }

  function handleStatusChange(leadId: string, status: LeadStatus) {
    const lead = leads.find((record) => record.id === leadId)
    if (!lead || lead.status === 'Converted' || status === 'Converted') return

    const now = new Date().toISOString()
    updateLead(leadId, (current) => ({
      ...current,
      status,
      followUpDate:
        status === 'Not Interested' ? '' : current.followUpDate,
      contactHistory: [
        {
          id: `${Date.now()}-status`,
          employee: demoEmployee,
          contactedAt: now,
          note: `Status changed from ${current.status} to ${status}.`,
          followUpDate: '',
        },
        ...current.contactHistory,
      ],
    }))
    setConfirmation(`${leadId} status updated to ${status}.`)
  }

  function handleLogFollowUp(values: FollowUpFormValues) {
    if (!followUpLead) return

    const now = new Date().toISOString()
    updateLead(followUpLead.id, (current) => ({
      ...current,
      status: values.followUpDate
        ? 'Follow-up Required'
        : current.status === 'Follow-up Required'
          ? 'Contacted'
          : current.status === 'New'
            ? 'Contacted'
            : current.status,
      followUpDate: values.followUpDate,
      contactHistory: [
        {
          id: `${Date.now()}-contact`,
          employee: demoEmployee,
          contactedAt: now,
          note: values.note.trim(),
          followUpDate: values.followUpDate,
        },
        ...current.contactHistory,
      ],
    }))
    setFollowUpLeadId(null)
    setConfirmation(`Contact history updated for ${followUpLead.fullName}.`)
  }

  function handleConvertStudent(values: StudentFormValues) {
    if (!convertingLead || convertingLead.conversion) return

    let studentRecords: Student[]
    try {
      studentRecords = getStudentRecords()
    } catch (error) {
      setStorageError(getErrorMessage(error))
      return
    }

    const normalizedEmail = values.email.trim().toLowerCase()
    const normalizedPhone = normalizePhone(values.phone)
    const existingStudent = studentRecords.find((student) => {
      const emailMatches =
        normalizedEmail !== '' &&
        student.email.trim().toLowerCase() === normalizedEmail
      const studentPhone = normalizePhone(student.phone)
      const phoneMatches =
        normalizedPhone.length >= 8 && studentPhone === normalizedPhone
      return emailMatches || phoneMatches
    })

    let studentId: string
    if (existingStudent) {
      const shouldLink = window.confirm(
        `A matching student record already exists (${existingStudent.id}). Link this lead to that record instead of creating a duplicate?`,
      )
      if (!shouldLink) return
      studentId = existingStudent.id
      try {
        const updatedStudents = studentRecords.map((student) =>
          student.id === existingStudent.id
            ? {
                ...student,
                originatingLeadId:
                  student.originatingLeadId ?? convertingLead.id,
                activity: [
                  {
                    id: `${convertingLead.id}-linked-conversion`,
                    actor: demoEmployee,
                    description: `Linked to converted lead ${convertingLead.id}.`,
                    occurredAt: new Date().toISOString(),
                  },
                  ...student.activity,
                ],
              }
            : student,
        )
        window.localStorage.setItem(
          STUDENT_STORAGE_KEY,
          JSON.stringify(updatedStudents),
        )
        dispatchDemoDataUpdated()
      } catch (error) {
        setStorageError(
          `The existing student could not be linked, so the lead was not converted: ${getErrorMessage(error)}`,
        )
        return
      }
    } else {
      const student: Student = {
        ...values,
        originatingLeadId: convertingLead.id,
        id: createStudentId(studentRecords),
        registrationDate: getLocalDate(),
        status: 'In progress',
        applications: [],
        activity: [
          {
            id: `${convertingLead.id}-lead-conversion`,
            actor: demoEmployee,
            description: `Converted from lead ${convertingLead.id}.`,
            occurredAt: new Date().toISOString(),
          },
        ],
      }
      try {
        window.localStorage.setItem(
          STUDENT_STORAGE_KEY,
          JSON.stringify([student, ...studentRecords]),
        )
        dispatchDemoDataUpdated()
      } catch (error) {
        setStorageError(
          `The student record could not be saved, so the lead was not converted: ${getErrorMessage(error)}`,
        )
        return
      }
      studentId = student.id
    }

    const convertedAt = new Date().toISOString()
    updateLead(convertingLead.id, (current) => ({
      ...current,
      status: 'Converted',
      followUpDate: '',
      conversion: {
        studentId,
        convertedAt,
        convertedBy: demoEmployee,
      },
      contactHistory: [
        {
          id: `${convertingLead.id}-conversion`,
          employee: demoEmployee,
          contactedAt: convertedAt,
          note: `Lead converted to student record ${studentId}.`,
          followUpDate: '',
        },
        ...current.contactHistory,
      ],
    }))
    setConvertingLeadId(null)
    setConfirmation(
      existingStudent
        ? `${convertingLead.id} linked to existing student ${studentId}; no duplicate was created.`
        : `${convertingLead.id} converted to student ${studentId}.`,
    )
  }

  const activeFilters = Boolean(
    searchQuery ||
      destinationFilter ||
      statusFilter ||
      sourceFilter ||
      employeeFilter,
  )

  return (
    <div className="student-page leads-page">
      <div className="student-demo-notice">
        <span className="student-demo-dot" />
        <span>
          <strong>Frontend demo data</strong>
          <span className="student-notice-divider">·</span>
          Lead and dashboard counts use fictional records saved in this browser.
        </span>
      </div>

      {storageError && (
        <div className="student-storage-message" role="alert">
          {storageError}
        </div>
      )}
      {confirmation && (
        <div className="student-confirmation" role="status">
          {confirmation}
          <button
            aria-label="Dismiss confirmation"
            onClick={() => setConfirmation('')}
            type="button"
          >
            ×
          </button>
        </div>
      )}

      {selectedLead ? (
        <LeadProfile
          lead={selectedLead}
          onBack={() => setSelectedLeadId(null)}
          onChangeStatus={(status) => handleStatusChange(selectedLead.id, status)}
          onConvert={() => setConvertingLeadId(selectedLead.id)}
          onLogFollowUp={() => setFollowUpLeadId(selectedLead.id)}
          onEdit={() => {
            setEditingLeadId(selectedLead.id)
            setIsLeadFormOpen(true)
          }}
          onDelete={() => handleDeleteLead(selectedLead)}
        />
      ) : (
        <>
          <header className="student-page-heading">
            <div>
              <p className="student-eyebrow">PIPELINE &amp; ENQUIRIES</p>
              <h1>Leads &amp; Enquiries</h1>
              <p>Capture enquiries, keep follow-ups on track and convert prospects.</p>
            </div>
            <button
              className="student-primary-button"
              onClick={() => {
                setConfirmation('')
                setEditingLeadId(null)
                setIsLeadFormOpen(true)
              }}
              type="button"
            >
              <span aria-hidden="true">+</span>
              Add lead
            </button>
          </header>

          <div className="student-summary-row lead-summary-row">
            <div className="student-summary-card">
              <span className="summary-label">Total leads</span>
              <strong>{leads.length}</strong>
              <span className="summary-caption">Fictional demo records</span>
            </div>
            <div className="student-summary-card">
              <span className="summary-label">New leads</span>
              <strong>{leads.filter((lead) => lead.status === 'New').length}</strong>
              <span className="summary-caption">Awaiting first contact</span>
            </div>
            <div className="student-summary-card">
              <span className="summary-label">Follow-ups required</span>
              <strong>{leads.filter((lead) => lead.status === 'Follow-up Required').length}</strong>
              <span className="summary-caption">Reminder needed</span>
            </div>
            <div className={`student-summary-card${overdueCount ? ' lead-overdue-summary' : ''}`}>
              <span className="summary-label">Overdue follow-ups</span>
              <strong>{overdueCount}</strong>
              <span className="summary-caption">Past due and still open</span>
            </div>
          </div>

          <section aria-label="Lead records" className="student-list-panel">
            <div className="student-list-heading">
              <div>
                <h2>Lead pipeline</h2>
                <p>
                  {filteredLeads.length === leads.length
                    ? `${leads.length} lead records`
                    : `${filteredLeads.length} of ${leads.length} lead records`}
                </p>
              </div>
              <span className="student-list-caption">
                {overdueCount
                  ? `${overdueCount} overdue follow-up${overdueCount === 1 ? '' : 's'}`
                  : 'Select a lead to view history and actions'}
              </span>
            </div>

            <div className="student-filter-row lead-filter-row">
              <label>
                <span>Destination</span>
                <select
                  aria-label="Filter leads by destination"
                  onChange={(event) => setDestinationFilter(event.target.value)}
                  value={destinationFilter}
                >
                  <option value="">All destinations</option>
                  {[...new Set([...countries, ...leads.map((lead) => lead.intendedDestination)])]
                    .sort()
                    .map((destination) => <option key={destination}>{destination}</option>)}
                </select>
              </label>
              <label>
                <span>Status</span>
                <select
                  aria-label="Filter leads by status"
                  onChange={(event) => setStatusFilter(event.target.value)}
                  value={statusFilter}
                >
                  <option value="">All statuses</option>
                  {leadStatuses.map((status) => <option key={status}>{status}</option>)}
                </select>
              </label>
              <label>
                <span>Lead source</span>
                <select
                  aria-label="Filter leads by source"
                  onChange={(event) => setSourceFilter(event.target.value)}
                  value={sourceFilter}
                >
                  <option value="">All sources</option>
                  {leadSources.map((source) => <option key={source}>{source}</option>)}
                </select>
              </label>
              <label>
                <span>Assigned employee</span>
                <select
                  aria-label="Filter leads by assigned employee"
                  onChange={(event) => setEmployeeFilter(event.target.value)}
                  value={employeeFilter}
                >
                  <option value="">All employees</option>
                  {employeeOptions.map((employee) => <option key={employee}>{employee}</option>)}
                </select>
              </label>
              <label className="student-sort-filter">
                <span>Sort by enquiry date</span>
                <select
                  aria-label="Sort leads by enquiry date"
                  onChange={(event) => {
                    if (event.target.value === 'newest' || event.target.value === 'oldest') {
                      setSortOrder(event.target.value)
                    }
                  }}
                  value={sortOrder}
                >
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                </select>
              </label>
              {activeFilters && (
                <button
                  className="student-clear-filters"
                  onClick={() => {
                    setDestinationFilter('')
                    setStatusFilter('')
                    setSourceFilter('')
                    setEmployeeFilter('')
                    onSearchQueryChange('')
                  }}
                  type="button"
                >
                  Clear filters
                </button>
              )}
            </div>

            <LeadTable
              leads={filteredLeads}
              onChangeStatus={handleStatusChange}
              onSelectLead={setSelectedLeadId}
            />
            <div className="student-table-footnote">
              Demo leads <span>·</span> Dates are shown in local time
            </div>
          </section>
        </>
      )}

      {isLeadFormOpen && (
        <LeadForm
          initialValues={
            editingLeadId
              ? (() => {
                  const lead = leads.find((record) => record.id === editingLeadId)
                  if (!lead) return undefined
                  return {
                    fullName: lead.fullName,
                    phone: lead.phone,
                    email: lead.email,
                    city: lead.city,
                    intendedDestination: lead.intendedDestination,
                    intendedDegree: lead.intendedDegree,
                    preferredSubject: lead.preferredSubject,
                    currentEducation: lead.currentEducation,
                    academicScore: lead.academicScore,
                    englishProficiency: lead.englishProficiency,
                    source: lead.source,
                    assignedEmployee: lead.assignedEmployee,
                    notes: lead.notes,
                  }
                })()
              : undefined
          }
          isEditing={editingLeadId !== null}
          onCancel={() => {
            setEditingLeadId(null)
            setIsLeadFormOpen(false)
          }}
          onSave={editingLeadId ? handleEditLead : handleCreateLead}
        />
      )}
      {followUpLead && (
        <FollowUpForm
          leadName={followUpLead.fullName}
          onCancel={() => setFollowUpLeadId(null)}
          onSave={handleLogFollowUp}
        />
      )}
      {convertingLead && (
        <StudentRegistrationForm
          initialValues={toStudentFormValues(convertingLead)}
          onCancel={() => setConvertingLeadId(null)}
          onSave={handleConvertStudent}
        />
      )}

      <footer className="student-page-footer">
        <span>Pak Euro Links Management System</span>
        <span>Internal use only <span>·</span> Demo environment</span>
      </footer>
    </div>
  )
}

export default LeadsEnquiries
