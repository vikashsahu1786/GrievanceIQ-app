import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Circle, Search, ShieldCheck } from 'lucide-react';
import { Complaint, RootCauseCluster } from '../types/grievance';
import { maskEmail, maskName, maskPhone } from '../utils/privacy';
import {
  AIDemoNotice,
  DataSourceText,
  PriorityText,
  StatusText,
  WardText,
} from './StatusIndicator';

interface TrackComplaintViewProps {
  complaints: Complaint[];
  clusters: RootCauseCluster[];
  initialTrackingId?: string;
}

const STEPS = ['Registered', 'AI Categorized', 'In Progress', 'Resolved'] as const;

function getStepIndex(complaint: Complaint): number {
  if (complaint.status === 'Resolved') return 3;
  if (complaint.status === 'In Progress') return 2;
  if (complaint.aiAnalysis || complaint.linkedClusterId) return 1;
  return 0;
}

export function TrackComplaintView({
  complaints,
  clusters,
  initialTrackingId,
}: TrackComplaintViewProps) {
  const realComplaints = useMemo(
    () => complaints.filter((c) => c.dataSource === 'real'),
    [complaints]
  );
  const demoComplaints = useMemo(
    () => complaints.filter((c) => c.dataSource === 'demo'),
    [complaints]
  );

  const defaultId =
    initialTrackingId || realComplaints[0]?.id || demoComplaints[0]?.id || 'GIQ-2026-1001';

  const [queryId, setQueryId] = useState(defaultId);
  const [searchedId, setSearchedId] = useState(defaultId);

  useEffect(() => {
    if (initialTrackingId) {
      setQueryId(initialTrackingId);
      setSearchedId(initialTrackingId);
    }
  }, [initialTrackingId]);

  const foundComplaint = complaints.find(
    (c) => c.id.toLowerCase() === searchedId.trim().toLowerCase()
  );

  const linkedCluster = foundComplaint?.linkedClusterId
    ? clusters.find(
        (cl) =>
          cl.id === foundComplaint.linkedClusterId && cl.dataSource === foundComplaint.dataSource
      )
    : undefined;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchedId(queryId.trim());
  };

  const realIds = realComplaints.slice(0, 6).map((c) => c.id);
  const demoSampleIds = demoComplaints.slice(0, 5).map((c) => c.id);

  return (
    <div className="max-w-4xl space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-[#0B1F3A] tracking-tight">
          Track Complaint Status
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Enter your unique GrievanceIQ tracking ID to check current status, exact location,
          departmental updates, and preventive actions.
        </p>
      </div>

      {/* Search Bar */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="track-id-input" className="sr-only">
              Enter Unique Complaint Tracking ID
            </label>
            <input
              id="track-id-input"
              type="text"
              value={queryId}
              onChange={(e) => setQueryId(e.target.value)}
              placeholder="Enter Tracking ID (e.g. GIQ-2026-1019 or GIQ-2026-1001)"
              className="w-full pl-10 pr-4 py-2.5 text-sm font-mono border border-slate-300 rounded-md text-[#0B1F3A] min-h-[44px]"
            />
          </div>
          <button
            type="submit"
            className="px-6 py-2.5 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#163A66] rounded-md transition-colors whitespace-nowrap min-h-[44px]"
          >
            Track Complaint
          </button>
        </div>

        <div className="space-y-2">
          {realIds.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="font-semibold text-[#0B1F3A]">Real Complaints:</span>
              {realIds.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setQueryId(id);
                    setSearchedId(id);
                  }}
                  className={`font-mono px-2 py-1 rounded border transition-colors ${
                    searchedId.toUpperCase() === id.toUpperCase()
                      ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                      : 'bg-[#EFF6FF] text-[#0B1F3A] border-blue-200 hover:bg-blue-100'
                  }`}
                >
                  {id}
                </button>
              ))}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>Demo Sample IDs:</span>
            {demoSampleIds.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setQueryId(id);
                  setSearchedId(id);
                }}
                className={`font-mono px-2 py-1 rounded border transition-colors ${
                  searchedId.toUpperCase() === id.toUpperCase()
                    ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                    : 'bg-[#F8FAFC] text-[#0B1F3A] border-slate-200 hover:bg-slate-100'
                }`}
              >
                {id}
              </button>
            ))}
          </div>
        </div>
      </form>

      {/* Result Card */}
      {!foundComplaint ? (
        <div
          role="status"
          className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-2"
        >
          <p className="text-base font-semibold text-[#0B1F3A]">
            No record found for &ldquo;{searchedId}&rdquo;
          </p>
          <p className="text-sm text-slate-600">
            Verify the tracking ID format (e.g., <span className="font-mono">GIQ-2026-1019</span>)
            or choose one of the IDs above.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          {/* Header Summary */}
          <div className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-mono font-semibold text-[#0B1F3A] text-sm">
                  {foundComplaint.id}
                </span>
                <span aria-hidden="true">·</span>
                <DataSourceText source={foundComplaint.dataSource} />
                <span aria-hidden="true">·</span>
                <span>{foundComplaint.department}</span>
                <span aria-hidden="true">·</span>
                <PriorityText priority={foundComplaint.priority} />
              </div>
              <StatusText status={foundComplaint.status} />
            </div>

            <h2 className="text-lg font-semibold text-[#0B1F3A]">{foundComplaint.title}</h2>
            <p className="text-sm text-slate-700 leading-relaxed">{foundComplaint.description}</p>

            {/* Stepper */}
            <div className="pt-4" aria-label="Complaint progress stages">
              <ol className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {STEPS.map((step, index) => {
                  const activeIndex = getStepIndex(foundComplaint);
                  const completed = index <= activeIndex;
                  return (
                    <li
                      key={step}
                      className={`p-3 rounded-md border text-xs flex items-center gap-2 ${
                        completed
                          ? 'bg-[#F1F5F9] border-[#0B1F3A] text-[#0B1F3A] font-semibold'
                          : 'bg-white border-slate-200 text-slate-400'
                      }`}
                    >
                      {completed ? (
                        <CheckCircle2 className="w-4 h-4 text-[#0B1F3A] shrink-0" aria-hidden="true" />
                      ) : (
                        <Circle className="w-4 h-4 text-slate-300 shrink-0" aria-hidden="true" />
                      )}
                      <span>{step}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>

          {/* Metadata & Protected PII */}
          <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
            <dl className="space-y-2.5">
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Location</dt>
                <dd className="font-medium text-[#0B1F3A] text-right">{foundComplaint.location}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Ward / Zone</dt>
                <dd className="font-medium text-[#0B1F3A] text-right">
                  <WardText ward={foundComplaint.ward} />
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Sub-Category</dt>
                <dd className="font-medium text-[#0B1F3A] text-right">
                  {foundComplaint.subCategory}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">SLA Response Target</dt>
                <dd className="font-mono tabular-nums font-medium text-[#0B1F3A] text-right">
                  {foundComplaint.slaHours} hours
                </dd>
              </div>
            </dl>

            <div className="bg-[#F8FAFC] border border-slate-200 rounded-md p-4 space-y-2">
              <div className="flex items-center gap-2 font-semibold text-[#0B1F3A]">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>Protected Reporter Details</span>
              </div>
              <p className="text-slate-600">
                Name: <strong className="text-[#0B1F3A]">{maskName(foundComplaint.reporter.fullName)}</strong>
              </p>
              <p className="text-slate-600 font-mono">
                Email: {maskEmail(foundComplaint.reporter.email)}
              </p>
              <p className="text-slate-600 font-mono tabular-nums">
                Phone: {maskPhone(foundComplaint.reporter.phone)}
              </p>
            </div>
          </div>

          {/* Departmental Resolution Notes */}
          {foundComplaint.resolutionNotes ? (
            <div className="p-6 space-y-1.5">
              <h3 className="text-sm font-semibold text-[#0B1F3A]">
                Latest Departmental Update
              </h3>
              <p className="text-sm text-slate-700 leading-relaxed">
                {foundComplaint.resolutionNotes}
              </p>
            </div>
          ) : null}

          {/* Systemic Root Cause & Prevention Update (if clustered) */}
          {linkedCluster ? (
            <div className="p-6 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-[#0B1F3A]">
                  Linked Systemic Root-Cause &amp; Prevention Action ({linkedCluster.id})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Your report has been grouped with{' '}
                  <span className="font-mono tabular-nums">{linkedCluster.complaintIds.length}</span>{' '}
                  related submissions to fix the underlying cause permanently.
                </p>
              </div>

              <AIDemoNotice
                disclaimer={linkedCluster.aiDisclaimer}
                modelUsed={linkedCluster.modelUsed}
                timestamp={linkedCluster.generatedAt}
                dataSource={linkedCluster.dataSource}
              />

              <p className="text-sm text-slate-700 leading-relaxed">
                <strong className="text-[#0B1F3A]">Identified Root Cause:</strong>{' '}
                {linkedCluster.rootCause}
              </p>

              <ul className="space-y-2 text-xs text-slate-700">
                {linkedCluster.preventivePlan.map((step) => (
                  <li
                    key={step.id}
                    className="p-3 bg-[#F8FAFC] border border-slate-200 rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <span>{step.step}</span>
                    <span className="font-semibold text-[#0B1F3A] whitespace-nowrap shrink-0">
                      {step.adoptionStatus} · {step.timeline}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* Audit Timeline */}
          <div className="p-6 space-y-3">
            <h3 className="text-sm font-semibold text-[#0B1F3A]">Activity History</h3>
            <ol className="space-y-3">
              {foundComplaint.timeline.map((ev) => (
                <li
                  key={ev.id}
                  className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 text-xs pb-3 border-b border-slate-100 last:border-b-0"
                >
                  <div>
                    <span className="font-semibold text-[#0B1F3A]">{ev.status}</span>
                    <span className="text-slate-500"> · {ev.actor}</span>
                    <p className="text-slate-600 mt-0.5">{ev.note}</p>
                  </div>
                  <time className="font-mono tabular-nums text-slate-400 whitespace-nowrap">
                    {new Date(ev.timestamp).toLocaleString()}
                  </time>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}
