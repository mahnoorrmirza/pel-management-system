export type StudentStatus =
  | 'New enquiry'
  | 'In progress'
  | 'Offer received'
  | 'Visa approved'
  | 'On hold'

export type StudentApplication = {
  id?: string
  reference: string
  institution: string
  program: string
  country?: string
  intake?: string
  status: string
  visaStatus?: string
  updatedAt: string
}

export type StudentDocument = {
  id: string
  category: string
  originalName: string
  mimeType: string
  sizeBytes: number
  status: string
  applicationId?: string | null
  createdAt: string
}

export type StudentTask = {
  id: string
  title: string
  category: string
  priority: string
  status: string
  dueAt: string
}

export type StudentActivity = {
  id: string
  actor: string
  description: string
  entityType?: string | null
  entityId?: string | null
  occurredAt: string
}

export type Student = {
  id: string
  backendId?: string
  originatingLeadId?: string
  fullName: string
  email: string
  phone: string
  dateOfBirth: string
  city: string
  educationLevel: string
  previousQualification: string
  academicScore: string
  intendedDestination: string
  intendedDegree: string
  preferredSubject: string
  assignedEmployeeId: string | null
  assignedEmployee: string
  registrationDate: string
  status: StudentStatus
  notes: string
  customFields: Record<string, unknown>
  applications: StudentApplication[]
  documents: StudentDocument[]
  tasks: StudentTask[]
  activity: StudentActivity[]
}

export type StudentFormValues = Omit<
  Student,
  | 'id'
  | 'backendId'
  | 'registrationDate'
  | 'status'
  | 'applications'
  | 'documents'
  | 'tasks'
  | 'activity'
> & {
  reference?: string
  status?: StudentStatus
}
