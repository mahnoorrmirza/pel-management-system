export type DashboardMetric =
  | { status: 'available'; value: number }
  | { status: 'not_connected' | 'not_authorized'; value: null }

export type DashboardActivity = {
  id: string
  person: string
  action: string
  subject: string
  occurredAt: string
  tone: 'blue' | 'green'
}

export type DashboardSummary = {
  metrics: {
    totalStudents: DashboardMetric
    activeApplications: DashboardMetric
    newEnquiries: DashboardMetric
    visaApproved: DashboardMetric
  }
  applicationOverview: {
    status: 'not_connected'
  }
  recentActivity: {
    status: 'available' | 'not_authorized'
    activities: DashboardActivity[]
  }
}

export type Statistic = {
  label: string
  value: string
  note: string
  icon: 'students' | 'applications' | 'enquiries' | 'visa'
  availability: 'available' | 'not-connected' | 'no-access'
}
