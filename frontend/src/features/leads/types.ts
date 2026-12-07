export type LeadStatus = string

export type LeadSource = string

export type LeadContact = {
  id: string
  employee: string
  contactedAt: string
  note: string
  followUpDate: string
}

export type LeadConversion = {
  studentId: string
  convertedAt: string
  convertedBy: string
}

export type Lead = {
  id: string
  fullName: string
  phone: string
  email: string
  city: string
  intendedDestination: string
  intendedDegree: string
  preferredSubject: string
  currentEducation: string
  academicScore: string
  englishProficiency: string
  source: LeadSource
  assignedEmployee: string
  enquiryDate: string
  status: LeadStatus
  notes: string
  followUpDate: string
  contactHistory: LeadContact[]
  conversion?: LeadConversion
}

export type LeadFormValues = Omit<
  Lead,
  'id' | 'enquiryDate' | 'status' | 'followUpDate' | 'contactHistory' | 'conversion'
>

export type FollowUpFormValues = {
  note: string
  followUpDate: string
}
