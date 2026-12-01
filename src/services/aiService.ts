import { AIAnalysisResult, Complaint, Department, RootCauseCluster } from '../types/grievance';
import { redactPII } from '../utils/privacy';

export interface HealthResponse {
  ok: boolean;
  service: string;
  aiConfigured: boolean;
  model: string;
  timestamp: string;
}

export interface RootCauseSynthesisResponse {
  executiveSummary: string;
  scope: string;
  clusters: RootCauseCluster[];
  isDemoAnalysis: boolean;
  modelUsed: string;
  generatedAt: string;
  aiDisclaimer: string;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 30_000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Request timed out while waiting for the server. Please retry.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function checkApiHealth(): Promise<HealthResponse> {
  const res = await fetchWithTimeout('/api/health', {}, 10_000);
  if (!res.ok) {
    throw new Error(`Health check failed with status ${res.status}`);
  }
  return res.json();
}

export async function analyzeComplaintWithAI(payload: {
  title: string;
  description: string;
  location: string;
  incidentDate: string;
  userDepartment?: string;
  dataSource?: 'real' | 'demo';
  existingComplaints: Complaint[];
}): Promise<AIAnalysisResult> {
  const sanitizedExisting = payload.existingComplaints.slice(0, 30).map((c) => ({
    id: c.id,
    title: redactPII(c.title),
    description: redactPII(c.description),
    department: c.department,
    location: `${c.location} (${c.ward})`,
    status: c.status,
    createdAt: c.createdAt,
  }));

  const response = await fetchWithTimeout('/api/ai/analyze-complaint', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: redactPII(payload.title),
      description: redactPII(payload.description),
      location: redactPII(payload.location),
      incidentDate: payload.incidentDate,
      userDepartment: payload.userDepartment || '',
      dataSource: payload.dataSource ?? 'real',
      existingComplaints: sanitizedExisting,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `AI analysis failed (HTTP ${response.status})`);
  }

  return data as AIAnalysisResult;
}

export async function synthesizeRootCausesWithAI(payload: {
  department: Department | 'All';
  dataSource: 'real' | 'demo';
  complaints: Complaint[];
}): Promise<RootCauseSynthesisResponse> {
  const sanitizedComplaints = payload.complaints.slice(0, 40).map((c) => ({
    id: c.id,
    title: redactPII(c.title),
    description: redactPII(c.description),
    department: c.department,
    subCategory: c.subCategory,
    location: `${c.location}${c.ward ? ` (Ward: ${c.ward})` : ' (Ward: Unverified)'}`,
    status: c.status,
    priority: c.priority,
    createdAt: c.createdAt,
  }));

  const response = await fetchWithTimeout('/api/ai/root-cause-synthesis', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      department: payload.department,
      dataSource: payload.dataSource,
      complaints: sanitizedComplaints,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Root cause synthesis failed (HTTP ${response.status})`);
  }

  const normalizedClusters: RootCauseCluster[] = (data.clusters ?? []).map(
    (cluster: Record<string, unknown>, idx: number) => ({
      id: `RC-${payload.dataSource === 'real' ? 'REAL' : 'DEMO'}-${Date.now().toString().slice(-4)}-${idx + 1}`,
      dataSource: payload.dataSource,
      title: String(cluster.title ?? 'Identified Recurring Pattern'),
      department: cluster.department as Department,
      affectedLocation: String(cluster.affectedLocation ?? 'Unverified Ward'),
      complaintIds: Array.isArray(cluster.complaintIds) ? cluster.complaintIds.map(String) : [],
      recurrencePattern: String(cluster.recurrencePattern ?? 'Recurring incident cluster'),
      severity: (['Medium', 'High', 'Critical'].includes(String(cluster.severity))
        ? cluster.severity
        : 'High') as 'Medium' | 'High' | 'Critical',
      rootCause: String(cluster.rootCause ?? ''),
      supportingEvidence: Array.isArray(cluster.supportingEvidence)
        ? cluster.supportingEvidence.map((ev: Record<string, unknown>) => ({
            complaintId: String(ev.complaintId ?? ''),
            observation: String(ev.observation ?? ''),
          }))
        : [],
      preventivePlan: Array.isArray(cluster.preventivePlan)
        ? cluster.preventivePlan.map((step: Record<string, unknown>, sIdx: number) => ({
            id: `STEP-${idx}-${sIdx}-${Date.now()}`,
            step: String(step.step ?? ''),
            category: String(step.category ?? 'Process'),
            owner: String(step.owner ?? String(cluster.department ?? 'Operations')),
            timeline: String(step.timeline ?? '30 days'),
            expectedReduction: String(step.expectedReduction ?? 'Estimated 40-60% fewer repeat complaints'),
            adoptionStatus: 'Proposed',
          }))
        : [],
      isDemoAnalysis: payload.dataSource === 'demo',
      modelUsed: String(data.modelUsed ?? 'gemini-4-hydrogen'),
      generatedAt: String(data.generatedAt ?? new Date().toISOString()),
      aiDisclaimer: String(
        data.aiDisclaimer ??
          'AI-Generated Demo Analysis — Advisory output produced by Gemini for human review; verify against field operations records.'
      ),
    })
  );

  return {
    executiveSummary: String(data.executiveSummary ?? ''),
    scope: String(data.scope ?? payload.department),
    clusters: normalizedClusters,
    isDemoAnalysis: payload.dataSource === 'demo',
    modelUsed: String(data.modelUsed ?? 'gemini-4-hydrogen'),
    generatedAt: String(data.generatedAt ?? new Date().toISOString()),
    aiDisclaimer: String(data.aiDisclaimer ?? ''),
  };
}
