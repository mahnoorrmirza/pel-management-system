export type Role = 'admin' | 'manager' | 'employee';
export type Scope = 'all' | 'team' | 'assigned' | 'created' | 'none';
export type ListKey = 'countries' | 'universities' | 'programs' | 'studyLevels' | 'leadSources' | 'enquiryStatuses' | 'studentStatuses' | 'applicationStatuses' | 'intakes' | 'docCategories' | 'taskTypes';
export type Module = 'enquiries' | 'students' | 'applications' | 'tasks';
export interface Option { id: string; label: string; active: boolean; parent?: string }
export interface User { id: string; name: string; email: string; role: Role; teamId: string; managerId: string; active: boolean }
export interface Team { id: string; name: string }
export interface Enquiry { id: string; name: string; phone: string; email: string; source: string; destination: string; level: string; program: string; assigneeId: string; createdBy: string; status: string; followUp: string; notes: string; studentId?: string; createdAt: string }
export interface Edu { level: string; institution: string; grade: string; year: string }
export interface Doc { id: string; name: string; category: string; added: string }
export interface Student { id: string; name: string; phone: string; email: string; address: string; dob: string; nationality: string; education: Edu[]; countries: string[]; level: string; program: string; intakes: string[]; docs: Doc[]; custom: Record<string, any>; assigneeId: string; createdBy: string; status: string; registeredAt: string; enquiryId?: string }
export interface Application { id: string; studentId: string; country: string; university: string; program: string; intake: string; deadline: string; submitted: string; status: string; offer: string; visa: string; notes: string; createdBy: string }
export interface Task { id: string; title: string; desc: string; type: string; assigneeId: string; due: string; priority: 'high' | 'medium' | 'low'; done: boolean; link?: { kind: 'enquiry' | 'student' | 'application'; id: string }; createdBy: string; generatedFrom?: { kind: 'enquiry-follow-up'; id: string } }
export interface Activity { id: string; at: string; by: string; text: string; kind: 'note' | 'event'; studentId?: string; enquiryId?: string; applicationId?: string }
export type FieldType = 'text' | 'long' | 'number' | 'date' | 'dropdown' | 'multi' | 'checkbox';
export interface Field { id: string; label: string; type: FieldType; help: string; required: boolean; active: boolean; options: string[] }
export interface RolePerm { scopes: Record<Module, Scope>; actions: { create: boolean; edit: boolean; assign: boolean; manageSettings: boolean; manageTeam: boolean; viewTeam: boolean } }
export interface DB { lists: Record<ListKey, Option[]>; users: User[]; teams: Team[]; enquiries: Enquiry[]; students: Student[]; applications: Application[]; tasks: Task[]; activity: Activity[]; fields: Field[]; perms: Record<Role, RolePerm> }
