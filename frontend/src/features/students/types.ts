
export type StudentStatus =
  | 'New enquiry'
  | 'In progress'
  | 'Offer received'
  | 'Visa approved'
  | 'On hold'

export type StudentApplication = {
  reference: string
  institution: string
  program: string
  status: string
  updatedAt: string
}

export type StudentActivity = {
  id: string
  actor: string
  description: string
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
  assignedEmployee: string
  registrationDate: string
  status: StudentStatus
  notes: string
  applications: StudentApplication[]
  activity: StudentActivity[]
}

export type StudentFormValues = Omit<
  Student,
  'id' | 'backendId' | 'registrationDate' | 'status' | 'applications' | 'activity'
> & {
  status?: StudentStatus
}
