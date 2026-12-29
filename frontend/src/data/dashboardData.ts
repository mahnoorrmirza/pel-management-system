export type DashboardMetric =
  | { status: 'available'; value: number }
  | { status: 'not_connected' | 'not_authorized'; value: null }

export type DashboardStatusSlice = {
  status: string
  count: number
}

export type DashboardDeadlineItem = {
  id: string
  applicationId: string
  applicationReference: string
  studentName: string
  university: string
  program: string
  label: string
  dueDate: string
  status: string
}

export type DashboardTaskDueItem = {
  id: string
  title: string
  category: string
  priority: string
  status: string
  dueAt: string
  isOverdue: boolean
  linkedLabel: string | null
}

export type DashboardActivity = {
  id: string
  person: string
  action: string
  subject: string
  entityType?: string | null
  entityId?: string | null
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
    status: 'available' | 'not_authorized'
    total: number
    breakdown: DashboardStatusSlice[]
  }
  upcomingDeadlines: {
    status: 'available' | 'not_authorized'
    items: DashboardDeadlineItem[]
  }
  tasksDue: {
    status: 'available' | 'not_authorized'
    overdueCount: number
    todayCount: number
    items: DashboardTaskDueItem[]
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
