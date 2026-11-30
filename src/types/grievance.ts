export type DataSource = 'demo' | 'real';

export const UNVERIFIED_WARD = 'Unverified';

export const DEMO_WARDS = [
  'Ward 1 — Harbor District',
  'Ward 2 — East Commercial',
  'Ward 3 — Midtown',
  'Sector 4 — North Basin',
  'Ward 5 — Westside',
  'Ward 7 — Southside',
] as const;

export type Department =
  | 'Water & Sanitation'
  | 'Power & Streetlights'
  | 'Roads & Infrastructure'
  | 'Public Transit & Mobility'
  | 'Healthcare & Clinics'
  | 'Billing & Municipal Tax';

export const DEPARTMENTS: Department[] = [
  'Water & Sanitation',
  'Power & Streetlights',
  'Roads & Infrastructure',
  'Public Transit & Mobility',
  'Healthcare & Clinics',
  'Billing & Municipal Tax',
];

export type ComplaintStatus = 'Pending' | 'In Progress' | 'Resolved';

export const COMPLAINT_STATUSES: ComplaintStatus[] = ['Pending', 'In Progress', 'Resolved'];

export type PriorityLevel = 'Low' | 'Medium' | 'High' | 'Critical';

export type SentimentLevel = 'Calm' | 'Concerned' | 'Frustrated' | 'Urgent';

export type PreventiveActionStatus = 'Proposed' | 'Approved' | 'Implemented';

export interface SimilarComplaintMatch {
  id: string;
  similarityPercent: number;
  reason: string;
  isLikelyDuplicate: boolean;
}

export interface RootCauseSummary {
  title: string;
  explanation: string;
  confidenceNote: string;
  supportingEvidence: string[];
}

export interface PreventiveSolution {
  title: string;
  timeframe: string;
  actionType: string;
  description: string;
  expectedImpact: string;
}

export interface AIAnalysisResult {
  department: Department;
  subCategory: string;
  priority: PriorityLevel;
  sentiment: SentimentLevel;
  slaHours: number;
  summary: string;
  keywords: string[];
  similarComplaints: SimilarComplaintMatch[];
  rootCause: RootCauseSummary;
  preventiveSolutions: PreventiveSolution[];
  isDemoAnalysis: boolean;
  modelUsed: string;
  analyzedAt: string;
  aiDisclaimer: string;
}

export interface TimelineEvent {
  id: string;
  timestamp: string;
  status: ComplaintStatus | 'Registered' | 'AI Analyzed';
  actor: string;
  note: string;
}

export interface ReporterInfo {
  fullName: string;
  email: string;
  phone: string;
  consentToAnonymizedAnalysis: boolean;
}

export interface Complaint {
  id: string;
  dataSource: DataSource;
  title: string;
  description: string;
  location: string;
  ward: string;
  incidentDate: string;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
  department: Department;
  userSelectedDepartment?: boolean;
  subCategory: string;
  priority: PriorityLevel;
  status: ComplaintStatus;
  slaHours: number;
  reporter: ReporterInfo;
  resolutionNotes?: string;
  linkedClusterId?: string;
  duplicateOfId?: string;
  aiAnalysis?: AIAnalysisResult;
  timeline: TimelineEvent[];
}

export interface ClusterEvidenceItem {
  complaintId: string;
  observation: string;
}

export interface ClusterPreventiveStep {
  id: string;
  step: string;
  category: string;
  owner: string;
  timeline: string;
  expectedReduction: string;
  adoptionStatus: PreventiveActionStatus;
}

export interface RootCauseCluster {
  id: string;
  dataSource: DataSource;
  title: string;
  department: Department;
  affectedLocation: string;
  complaintIds: string[];
  recurrencePattern: string;
  severity: 'Medium' | 'High' | 'Critical';
  rootCause: string;
  supportingEvidence: ClusterEvidenceItem[];
  preventivePlan: ClusterPreventiveStep[];
  isDemoAnalysis: boolean;
  modelUsed: string;
  generatedAt: string;
  aiDisclaimer: string;
}

export interface AccessibilitySettings {
  highContrast: boolean;
  largeText: boolean;
  reduceMotion: boolean;
}

export type AppView =
  | 'dashboard'
  | 'register'
  | 'track'
  | 'root-cause'
  | 'reports'
  | 'quality';
