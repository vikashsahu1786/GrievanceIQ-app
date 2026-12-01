import { Complaint, RootCauseCluster } from '../types/grievance';

export type SlaHealthState = 'Met' | 'Resolved Late' | 'On Track' | 'At Risk' | 'Breached';

export interface SlaEvaluation {
  state: SlaHealthState;
  elapsedHours: number;
  remainingHours: number;
  percentElapsed: number;
  label: string;
}

export interface GovernanceMetrics {
  slaComplianceRate: number;
  breachedActiveCount: number;
  atRiskActiveCount: number;
  repeatComplaintRate: number;
  preventiveImplementedCount: number;
  preventiveTotalCount: number;
}

/**
 * Evaluates SLA status deterministically from createdAt, slaHours, status, and resolvedAt.
 */
export function evaluateComplaintSla(
  complaint: Pick<Complaint, 'createdAt' | 'updatedAt' | 'resolvedAt' | 'slaHours' | 'status'>,
  referenceNowMs: number = Date.now()
): SlaEvaluation {
  const safeSlaHours = Math.max(1, Number(complaint.slaHours) || 48);
  const createdMs = new Date(complaint.createdAt).getTime();

  if (Number.isNaN(createdMs)) {
    return {
      state: complaint.status === 'Resolved' ? 'Met' : 'On Track',
      elapsedHours: 0,
      remainingHours: safeSlaHours,
      percentElapsed: 0,
      label: complaint.status === 'Resolved' ? 'SLA Met' : `${safeSlaHours}h SLA`,
    };
  }

  if (complaint.status === 'Resolved') {
    const resolvedMs = new Date(complaint.resolvedAt || complaint.updatedAt).getTime();
    const endMs = Number.isNaN(resolvedMs) ? createdMs : Math.max(createdMs, resolvedMs);
    const elapsedHours = Math.round(((endMs - createdMs) / 3600000) * 10) / 10;
    const withinSla = elapsedHours <= safeSlaHours;
    return {
      state: withinSla ? 'Met' : 'Resolved Late',
      elapsedHours,
      remainingHours: Math.max(0, Math.round((safeSlaHours - elapsedHours) * 10) / 10),
      percentElapsed: Math.min(200, Math.round((elapsedHours / safeSlaHours) * 100)),
      label: withinSla ? `Met (${elapsedHours}h)` : `Resolved +${Math.round(elapsedHours - safeSlaHours)}h late`,
    };
  }

  const elapsedHours = Math.max(0, Math.round(((referenceNowMs - createdMs) / 3600000) * 10) / 10);
  const remainingHours = Math.round((safeSlaHours - elapsedHours) * 10) / 10;
  const percentElapsed = Math.round((elapsedHours / safeSlaHours) * 100);

  if (remainingHours < 0) {
    const overdue = Math.ceil(Math.abs(remainingHours));
    return {
      state: 'Breached',
      elapsedHours,
      remainingHours,
      percentElapsed: Math.min(999, percentElapsed),
      label: `Overdue ${overdue}h`,
    };
  }

  if (percentElapsed >= 75) {
    return {
      state: 'At Risk',
      elapsedHours,
      remainingHours,
      percentElapsed,
      label: `${Math.max(1, Math.round(remainingHours))}h left`,
    };
  }

  return {
    state: 'On Track',
    elapsedHours,
    remainingHours,
    percentElapsed,
    label: `${Math.round(remainingHours)}h left`,
  };
}

export function computeGovernanceMetrics(
  complaints: Complaint[],
  clusters: RootCauseCluster[],
  referenceNowMs: number = Date.now()
): GovernanceMetrics {
  const total = complaints.length;
  let slaCompliant = 0;
  let breachedActiveCount = 0;
  let atRiskActiveCount = 0;
  let repeatCount = 0;

  for (const c of complaints) {
    const evalSla = evaluateComplaintSla(c, referenceNowMs);
    if (evalSla.state === 'Met' || evalSla.state === 'On Track' || evalSla.state === 'At Risk') {
      slaCompliant += 1;
    }
    if (evalSla.state === 'Breached') {
      breachedActiveCount += 1;
    } else if (evalSla.state === 'At Risk') {
      atRiskActiveCount += 1;
    }
    if (c.duplicateOfId || c.linkedClusterId) {
      repeatCount += 1;
    }
  }

  let preventiveImplementedCount = 0;
  let preventiveTotalCount = 0;
  for (const cl of clusters) {
    for (const step of cl.preventivePlan) {
      preventiveTotalCount += 1;
      if (step.adoptionStatus === 'Implemented') {
        preventiveImplementedCount += 1;
      }
    }
  }

  return {
    slaComplianceRate: total > 0 ? Math.round((slaCompliant / total) * 100) : 100,
    breachedActiveCount,
    atRiskActiveCount,
    repeatComplaintRate: total > 0 ? Math.round((repeatCount / total) * 100) : 0,
    preventiveImplementedCount,
    preventiveTotalCount,
  };
}
