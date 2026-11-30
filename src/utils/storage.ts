import {
  AccessibilitySettings,
  Complaint,
  DEMO_WARDS,
  RootCauseCluster,
  UNVERIFIED_WARD,
} from '../types/grievance';
import { SEED_COMPLAINTS, SEED_ROOT_CAUSE_CLUSTERS } from '../data/seedData';
import { maskEmail, maskName, maskPhone, sanitizeCsvCell } from './privacy';

const LEGACY_COMPLAINTS_KEY = 'grievanceiq_complaints_v1';
const LEGACY_CLUSTERS_KEY = 'grievanceiq_clusters_v1';

const REAL_COMPLAINTS_KEY = 'grievanceiq_real_complaints_v1';
const DEMO_COMPLAINTS_KEY = 'grievanceiq_demo_complaints_v1';
const REAL_CLUSTERS_KEY = 'grievanceiq_real_clusters_v1';
const DEMO_CLUSTERS_KEY = 'grievanceiq_demo_clusters_v1';
const A11Y_KEY = 'grievanceiq_a11y_v1';

const SEED_COMPLAINT_IDS = new Set(SEED_COMPLAINTS.map((c) => c.id));
const SEED_CLUSTER_IDS = new Set(SEED_ROOT_CAUSE_CLUSTERS.map((c) => c.id));
const DEMO_WARD_SET = new Set<string>(DEMO_WARDS);

export function isUnverifiedWard(ward?: string): boolean {
  const cleaned = (ward ?? '').trim().toLowerCase();
  return cleaned === '' || cleaned === 'unverified' || cleaned === 'unknown';
}

function locationMentionsDemoWard(location: string, demoWard: string): boolean {
  const loc = location.toLowerCase();
  const parts = demoWard
    .toLowerCase()
    .split(/[—\-/]+/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 4);
  return parts.some((part) => loc.includes(part));
}

/**
 * Protects real user-submitted complaints from accidental demo ward auto-mapping
 * or cross-contamination with demo clusters/duplicates while preserving exact
 * tracking ID, status, department, and user-entered location verbatim.
 */
export function normalizeRealComplaint(record: Complaint): Complaint {
  const exactLocation = (record.location ?? '').trim();
  let safeWard = (record.ward ?? '').trim();

  if (!safeWard || safeWard.toLowerCase() === 'unknown') {
    safeWard = UNVERIFIED_WARD;
  } else if (DEMO_WARD_SET.has(safeWard) && !locationMentionsDemoWard(exactLocation, safeWard)) {
    // Prevent real locations (e.g., "Kokta Bypass, Bhopal") from being mapped into demo wards like "Sector 4 — North Basin"
    safeWard = UNVERIFIED_WARD;
  }

  const safeLinkedClusterId =
    record.linkedClusterId && SEED_CLUSTER_IDS.has(record.linkedClusterId)
      ? undefined
      : record.linkedClusterId;

  const safeDuplicateOfId =
    record.duplicateOfId && SEED_COMPLAINT_IDS.has(record.duplicateOfId)
      ? undefined
      : record.duplicateOfId;

  return {
    ...record,
    dataSource: 'real',
    location: exactLocation,
    ward: safeWard,
    linkedClusterId: safeLinkedClusterId,
    duplicateOfId: safeDuplicateOfId,
  };
}

function normalizeDemoComplaint(record: Complaint): Complaint {
  return {
    ...record,
    dataSource: 'demo',
  };
}

function safeReadArray<T>(key: string): T[] | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : null;
  } catch {
    return null;
  }
}

function persistPartitionedComplaints(real: Complaint[], demo: Complaint[]): void {
  try {
    localStorage.setItem(REAL_COMPLAINTS_KEY, JSON.stringify(real));
    localStorage.setItem(DEMO_COMPLAINTS_KEY, JSON.stringify(demo));
  } catch {
    // Ignore storage quota issues safely
  }
}

function persistPartitionedClusters(real: RootCauseCluster[], demo: RootCauseCluster[]): void {
  try {
    localStorage.setItem(REAL_CLUSTERS_KEY, JSON.stringify(real));
    localStorage.setItem(DEMO_CLUSTERS_KEY, JSON.stringify(demo));
  } catch {
    // Ignore storage quota issues safely
  }
}

export function loadComplaints(): Complaint[] {
  const existingReal = safeReadArray<Complaint>(REAL_COMPLAINTS_KEY);
  const existingDemo = safeReadArray<Complaint>(DEMO_COMPLAINTS_KEY);

  if (existingReal !== null || existingDemo !== null) {
    const normalizedReal = (existingReal ?? []).map(normalizeRealComplaint);
    const normalizedDemo =
      existingDemo && existingDemo.length > 0
        ? existingDemo.map(normalizeDemoComplaint)
        : SEED_COMPLAINTS;
    persistPartitionedComplaints(normalizedReal, normalizedDemo);
    return [...normalizedReal, ...normalizedDemo];
  }

  // Non-destructive one-time migration from legacy single-key storage
  const legacy = safeReadArray<Complaint>(LEGACY_COMPLAINTS_KEY);
  if (legacy && legacy.length > 0) {
    const realList: Complaint[] = [];
    const demoList: Complaint[] = [];

    for (const item of legacy) {
      const isSeedDemo =
        item.dataSource === 'demo' ||
        (item.dataSource !== 'real' && SEED_COMPLAINT_IDS.has(item.id));
      if (isSeedDemo) {
        demoList.push(normalizeDemoComplaint(item));
      } else {
        realList.push(normalizeRealComplaint(item));
      }
    }

    const finalDemo = demoList.length > 0 ? demoList : SEED_COMPLAINTS;
    persistPartitionedComplaints(realList, finalDemo);
    return [...realList, ...finalDemo];
  }

  persistPartitionedComplaints([], SEED_COMPLAINTS);
  return [...SEED_COMPLAINTS];
}

export function saveComplaints(complaints: Complaint[]): void {
  const realList = complaints
    .filter((c) => c.dataSource === 'real')
    .map(normalizeRealComplaint);
  const demoList = complaints
    .filter((c) => c.dataSource !== 'real')
    .map(normalizeDemoComplaint);
  persistPartitionedComplaints(realList, demoList);
}

export function loadClusters(): RootCauseCluster[] {
  const existingReal = safeReadArray<RootCauseCluster>(REAL_CLUSTERS_KEY);
  const existingDemo = safeReadArray<RootCauseCluster>(DEMO_CLUSTERS_KEY);

  if (existingReal !== null || existingDemo !== null) {
    const normalizedReal = (existingReal ?? []).map((cl) => ({ ...cl, dataSource: 'real' as const }));
    const normalizedDemo =
      existingDemo && existingDemo.length > 0
        ? existingDemo.map((cl) => ({ ...cl, dataSource: 'demo' as const }))
        : SEED_ROOT_CAUSE_CLUSTERS;
    persistPartitionedClusters(normalizedReal, normalizedDemo);
    return [...normalizedReal, ...normalizedDemo];
  }

  // Non-destructive migration from legacy clusters key
  const legacy = safeReadArray<RootCauseCluster>(LEGACY_CLUSTERS_KEY);
  if (legacy && legacy.length > 0) {
    const realClusters: RootCauseCluster[] = [];
    const demoClusters: RootCauseCluster[] = [];

    for (const cl of legacy) {
      const isSeedDemo =
        cl.dataSource === 'demo' ||
        (cl.dataSource !== 'real' && SEED_CLUSTER_IDS.has(cl.id));
      if (isSeedDemo) {
        demoClusters.push({ ...cl, dataSource: 'demo' });
      } else {
        realClusters.push({ ...cl, dataSource: 'real' });
      }
    }

    const finalDemo = demoClusters.length > 0 ? demoClusters : SEED_ROOT_CAUSE_CLUSTERS;
    persistPartitionedClusters(realClusters, finalDemo);
    return [...realClusters, ...finalDemo];
  }

  persistPartitionedClusters([], SEED_ROOT_CAUSE_CLUSTERS);
  return [...SEED_ROOT_CAUSE_CLUSTERS];
}

export function saveClusters(clusters: RootCauseCluster[]): void {
  const realClusters = clusters
    .filter((cl) => cl.dataSource === 'real')
    .map((cl) => ({ ...cl, dataSource: 'real' as const }));
  const demoClusters = clusters
    .filter((cl) => cl.dataSource !== 'real')
    .map((cl) => ({ ...cl, dataSource: 'demo' as const }));
  persistPartitionedClusters(realClusters, demoClusters);
}

export function loadAccessibilitySettings(): AccessibilitySettings {
  try {
    const raw = localStorage.getItem(A11Y_KEY);
    if (!raw) {
      return { highContrast: false, largeText: false, reduceMotion: false };
    }
    const parsed = JSON.parse(raw);
    return {
      highContrast: Boolean(parsed.highContrast),
      largeText: Boolean(parsed.largeText),
      reduceMotion: Boolean(parsed.reduceMotion),
    };
  } catch {
    return { highContrast: false, largeText: false, reduceMotion: false };
  }
}

export function saveAccessibilitySettings(settings: AccessibilitySettings): void {
  try {
    localStorage.setItem(A11Y_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota issues safely
  }
}

/**
 * Resets ONLY Demo Data while keeping all Real User Complaints and Real Clusters untouched.
 */
export function resetAllDemoData(): { complaints: Complaint[]; clusters: RootCauseCluster[] } {
  const preservedRealComplaints = (safeReadArray<Complaint>(REAL_COMPLAINTS_KEY) ?? []).map(
    normalizeRealComplaint
  );
  const preservedRealClusters = (safeReadArray<RootCauseCluster>(REAL_CLUSTERS_KEY) ?? []).map(
    (cl) => ({ ...cl, dataSource: 'real' as const })
  );

  persistPartitionedComplaints(preservedRealComplaints, SEED_COMPLAINTS);
  persistPartitionedClusters(preservedRealClusters, SEED_ROOT_CAUSE_CLUSTERS);

  return {
    complaints: [...preservedRealComplaints, ...SEED_COMPLAINTS],
    clusters: [...preservedRealClusters, ...SEED_ROOT_CAUSE_CLUSTERS],
  };
}

export function generateTrackingId(existingComplaints: Complaint[]): string {
  const existingIds = new Set(existingComplaints.map((c) => c.id));
  const year = new Date().getFullYear();
  let seq = existingComplaints.length + 1001;
  let candidate = `GIQ-${year}-${seq}`;
  while (existingIds.has(candidate)) {
    seq += 1;
    candidate = `GIQ-${year}-${seq}`;
  }
  return candidate;
}

export function buildAnonymizedComplaintsCsv(complaints: Complaint[]): string {
  const headers = [
    'Tracking ID',
    'Data Source',
    'Created Date',
    'Department',
    'Sub-Category',
    'Priority',
    'Status',
    'Ward',
    'Location',
    'Title',
    'Linked Cluster',
    'Duplicate Of',
    'Reporter (Masked)',
    'Contact Email (Masked)',
    'Contact Phone (Masked)',
  ];

  const rows = complaints.map((c) => [
    c.id,
    c.dataSource === 'real' ? 'Real Complaint' : 'Demo Data',
    c.createdAt.slice(0, 10),
    c.department,
    c.subCategory,
    c.priority,
    c.status,
    c.ward || UNVERIFIED_WARD,
    c.location,
    c.title,
    c.linkedClusterId ?? '',
    c.duplicateOfId ?? '',
    maskName(c.reporter.fullName),
    maskEmail(c.reporter.email),
    maskPhone(c.reporter.phone),
  ]);

  return [headers, ...rows].map((row) => row.map(sanitizeCsvCell).join(',')).join('\n');
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
