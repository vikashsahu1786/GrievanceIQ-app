import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  AIAnalysisResult,
  COMPLAINT_STATUSES,
  Complaint,
  ComplaintStatus,
} from '../types/grievance';
import { maskEmail, maskName, maskPhone } from '../utils/privacy';
import { findSimilarComplaints } from '../utils/similarity';
import { analyzeComplaintWithAI } from '../services/aiService';
import {
  AIDemoNotice,
  DataSourceText,
  PriorityText,
  StatusText,
  WardText,
} from './StatusIndicator';

interface ComplaintDetailDrawerProps {
  complaint: Complaint | null;
  allComplaints: Complaint[];
  onClose: () => void;
  onUpdateStatus: (id: string, status: ComplaintStatus, resolutionNotes: string) => void;
  onSaveAIAnalysis: (id: string, analysis: AIAnalysisResult) => void;
  onSelectComplaintById: (id: string) => void;
  onMarkDuplicate: (complaintId: string, duplicateOfId: string) => void;
}

export function ComplaintDetailDrawer({
  complaint,
  allComplaints,
  onClose,
  onUpdateStatus,
  onSaveAIAnalysis,
  onSelectComplaintById,
  onMarkDuplicate,
}: ComplaintDetailDrawerProps) {
  const [statusDraft, setStatusDraft] = useState<ComplaintStatus>('Pending');
  const [notesDraft, setNotesDraft] = useState('');
  const [revealPii, setRevealPii] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    if (complaint) {
      setStatusDraft(complaint.status);
      setNotesDraft(complaint.resolutionNotes ?? '');
      setRevealPii(false);
      setAiError(null);
      setSavedToast(false);
    }
  }, [complaint]);

  useEffect(() => {
    if (!complaint) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [complaint, onClose]);

  if (!complaint) return null;

  const sameSourceComplaints = allComplaints.filter(
    (c) => c.dataSource === complaint.dataSource && c.id !== complaint.id
  );

  const localSimilar = findSimilarComplaints(
    {
      title: complaint.title,
      description: complaint.description,
      location:
        complaint.ward && complaint.ward !== 'Unverified'
          ? `${complaint.location} ${complaint.ward}`
          : complaint.location,
      department: complaint.department,
      excludeId: complaint.id,
      dataSource: complaint.dataSource,
    },
    sameSourceComplaints,
    38
  );

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(complaint.id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // Clipboard fallback not needed
    }
  };

  const handleSaveStatus = () => {
    onUpdateStatus(complaint.id, statusDraft, notesDraft.trim());
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2200);
  };

  const handleRunLiveAnalysis = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const result = await analyzeComplaintWithAI({
        title: complaint.title,
        description: complaint.description,
        location: `${complaint.location} (Ward: ${complaint.ward || 'Unverified'})`,
        incidentDate: complaint.incidentDate,
        userDepartment: complaint.department,
        existingComplaints: sameSourceComplaints,
      });
      onSaveAIAnalysis(complaint.id, result);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to complete AI analysis.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-complaint-title"
    >
      <div
        className="fixed inset-0 bg-[#0B1F3A]/45"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-2xl bg-white h-full overflow-y-auto border-l border-slate-200 flex flex-col">
        {/* Drawer Header */}
        <div className="sticky top-0 z-20 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-semibold text-[#0B1F3A]">{complaint.id}</span>
              <button
                type="button"
                onClick={handleCopyId}
                aria-label={`Copy tracking ID ${complaint.id}`}
                className="inline-flex items-center gap-1 text-slate-500 hover:text-[#0B1F3A] transition-colors"
              >
                {copiedId ? (
                  <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
              <span aria-hidden="true">·</span>
              <DataSourceText source={complaint.dataSource} />
              <span aria-hidden="true">·</span>
              <span>{complaint.department}</span>
              <span aria-hidden="true">·</span>
              <PriorityText priority={complaint.priority} />
            </div>
            <h2
              id="drawer-complaint-title"
              className="text-lg font-semibold text-[#0B1F3A] mt-1 leading-snug"
            >
              {complaint.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close complaint inspector"
            className="p-2 text-slate-500 hover:text-[#0B1F3A] hover:bg-slate-100 rounded-md min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="p-6 space-y-8 flex-1">
          {/* Core Complaint Metadata & Description */}
          <section aria-labelledby="section-complaint-details" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 id="section-complaint-details" className="text-sm font-semibold text-[#0B1F3A]">
                Incident Summary
              </h3>
              <StatusText status={complaint.status} />
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">{complaint.description}</p>
            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-100 text-xs">
              <div>
                <dt className="text-slate-500">Location (Exact)</dt>
                <dd className="font-medium text-[#0B1F3A] mt-0.5">{complaint.location}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Ward / Zone</dt>
                <dd className="font-medium text-[#0B1F3A] mt-0.5">
                  <WardText ward={complaint.ward} />
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Sub-Category</dt>
                <dd className="font-medium text-[#0B1F3A] mt-0.5">{complaint.subCategory}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Incident Date</dt>
                <dd className="font-mono tabular-nums text-[#0B1F3A] mt-0.5">
                  {complaint.incidentDate}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">SLA Target</dt>
                <dd className="font-mono tabular-nums text-[#0B1F3A] mt-0.5">
                  {complaint.slaHours} hours
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Linked Cluster</dt>
                <dd className="font-mono text-[#0B1F3A] mt-0.5">
                  {complaint.linkedClusterId || 'Unclustered'}
                </dd>
              </div>
            </dl>
            {complaint.duplicateOfId ? (
              <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span>
                  Marked as duplicate of{' '}
                  <span className="font-mono font-semibold">{complaint.duplicateOfId}</span>
                </span>
                <button
                  type="button"
                  onClick={() => onSelectComplaintById(complaint.duplicateOfId!)}
                  className="font-medium underline text-[#0B1F3A] hover:text-[#1D4ED8] whitespace-nowrap"
                >
                  Open Primary
                </button>
              </div>
            ) : null}
          </section>

          {/* Status Workflow Management */}
          <section
            aria-labelledby="section-status-workflow"
            className="pt-6 border-t border-slate-200 space-y-4"
          >
            <h3 id="section-status-workflow" className="text-sm font-semibold text-[#0B1F3A]">
              Update Status &amp; Resolution Record
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {COMPLAINT_STATUSES.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusDraft(st)}
                  aria-pressed={statusDraft === st}
                  className={`px-3 py-2.5 text-xs font-medium rounded-md border transition-colors min-h-[40px] whitespace-nowrap ${
                    statusDraft === st
                      ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <div>
              <label
                htmlFor="drawer-resolution-notes"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Department Action / Resolution Notes
              </label>
              <textarea
                id="drawer-resolution-notes"
                rows={3}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="Document field inspection findings, work order number, or preventive measures taken..."
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-[#0B1F3A] placeholder:text-slate-400 focus:border-[#0B1F3A]"
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleSaveStatus}
                className="px-4 py-2 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#163A66] rounded-md transition-colors whitespace-nowrap min-h-[40px]"
              >
                Save Status Update
              </button>
              {savedToast ? (
                <span
                  role="status"
                  aria-live="polite"
                  className="text-xs font-medium text-emerald-700 inline-flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  Status and timeline updated
                </span>
              ) : null}
            </div>
          </section>

          {/* Protected Personal Information */}
          <section
            aria-labelledby="section-reporter-pii"
            className="pt-6 border-t border-slate-200 space-y-3"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#0B1F3A]" aria-hidden="true" />
                <h3 id="section-reporter-pii" className="text-sm font-semibold text-[#0B1F3A]">
                  Reporter Information (PII Protected)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRevealPii((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0B1F3A] bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
              >
                {revealPii ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                    Mask PII
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    Reveal PII
                  </>
                )}
              </button>
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-[#F8FAFC] border border-slate-200 rounded-md p-4 text-xs">
              <div>
                <dt className="text-slate-500">Full Name</dt>
                <dd className="font-medium text-[#0B1F3A] mt-0.5">
                  {revealPii ? complaint.reporter.fullName : maskName(complaint.reporter.fullName)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Email</dt>
                <dd className="font-mono text-[#0B1F3A] mt-0.5 break-all">
                  {revealPii ? complaint.reporter.email : maskEmail(complaint.reporter.email)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Phone</dt>
                <dd className="font-mono tabular-nums text-[#0B1F3A] mt-0.5">
                  {revealPii ? complaint.reporter.phone : maskPhone(complaint.reporter.phone)}
                </dd>
              </div>
            </dl>
          </section>

          {/* AI Analysis Section */}
          <section
            aria-labelledby="section-ai-analysis"
            className="pt-6 border-t border-slate-200 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
                <h3 id="section-ai-analysis" className="text-sm font-semibold text-[#0B1F3A]">
                  AI Root Cause &amp; Prevention Analysis
                </h3>
              </div>
              <button
                type="button"
                onClick={handleRunLiveAnalysis}
                disabled={aiLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0B1F3A] bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-md whitespace-nowrap min-h-[36px]"
              >
                {aiLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    Analyzing with Gemini...
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    {complaint.aiAnalysis ? 'Re-run Live AI Analysis' : 'Run Live AI Analysis'}
                  </>
                )}
              </button>
            </div>

            {aiError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-800"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{aiError}</span>
              </div>
            ) : null}

            {complaint.aiAnalysis ? (
              <div className="space-y-5">
                <AIDemoNotice
                  disclaimer={complaint.aiAnalysis.aiDisclaimer}
                  modelUsed={complaint.aiAnalysis.modelUsed}
                  timestamp={complaint.aiAnalysis.analyzedAt}
                  dataSource={complaint.dataSource}
                />

                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-500">Executive Triage Summary</p>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    {complaint.aiAnalysis.summary}
                  </p>
                  <p className="text-xs text-slate-500 pt-1">
                    Sentiment: <strong className="text-[#0B1F3A]">{complaint.aiAnalysis.sentiment}</strong>
                    {' · '}
                    Keywords: {complaint.aiAnalysis.keywords.join(', ')}
                  </p>
                </div>

                {/* Root Cause with Evidence */}
                <div className="space-y-2 pt-4 border-t border-slate-100">
                  <p className="text-xs font-semibold text-slate-500">
                    Identified Root Cause &amp; Supporting Evidence
                  </p>
                  <p className="text-sm font-semibold text-[#0B1F3A]">
                    {complaint.aiAnalysis.rootCause.title}
                  </p>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    {complaint.aiAnalysis.rootCause.explanation}
                  </p>
                  <ul className="space-y-1.5 pt-1 text-xs text-slate-700 list-disc pl-5">
                    {complaint.aiAnalysis.rootCause.supportingEvidence.map((ev, idx) => (
                      <li key={idx}>{ev}</li>
                    ))}
                  </ul>
                </div>

                {/* Preventive Solutions */}
                <div className="space-y-3 pt-4 border-t border-slate-100">
                  <p className="text-xs font-semibold text-slate-500">
                    AI-Recommended Preventive Solutions
                  </p>
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                    {complaint.aiAnalysis.preventiveSolutions.map((sol, idx) => (
                      <div key={idx} className="p-3.5 space-y-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="text-sm font-semibold text-[#0B1F3A]">{sol.title}</p>
                          <span className="text-xs text-slate-500">
                            {sol.actionType} · {sol.timeframe}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">{sol.description}</p>
                        <p className="text-xs font-medium text-emerald-700">
                          Expected Impact: {sol.expectedImpact}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-[#F8FAFC] border border-slate-200 rounded-md p-4 text-xs text-slate-600">
                No AI analysis cached for this complaint yet. Click{' '}
                <strong className="text-[#0B1F3A]">Run Live AI Analysis</strong> above to
                categorize, detect duplicates, and generate root-cause &amp; preventive insights via
                Gemini (PII is automatically redacted prior to analysis).
              </div>
            )}
          </section>

          {/* Similar / Duplicate Detection Matches */}
          <section
            aria-labelledby="section-similar-matches"
            className="pt-6 border-t border-slate-200 space-y-3"
          >
            <h3 id="section-similar-matches" className="text-sm font-semibold text-[#0B1F3A]">
              Detected Similar &amp; Potential Duplicate Complaints
            </h3>
            {localSimilar.length === 0 ? (
              <p className="text-xs text-slate-500">
                No similar {complaint.dataSource === 'real' ? 'Real Complaints' : 'Demo Data records'}{' '}
                found above the 38% similarity threshold.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                {localSimilar.map((match) => (
                  <div
                    key={match.complaint.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <button
                          type="button"
                          onClick={() => onSelectComplaintById(match.complaint.id)}
                          className="font-mono font-semibold text-[#1D4ED8] hover:underline"
                        >
                          {match.complaint.id}
                        </button>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums font-semibold text-[#0B1F3A]">
                          {match.similarityPercent}% match
                        </span>
                        {match.isLikelyDuplicate ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-amber-700">Likely Duplicate</span>
                          </>
                        ) : null}
                      </div>
                      <p className="text-sm font-medium text-[#0B1F3A] truncate">
                        {match.complaint.title}
                      </p>
                      <p className="text-xs text-slate-500">
                        {match.complaint.ward}
                        {match.sharedKeywords.length > 0
                          ? ` · Shared terms: ${match.sharedKeywords.join(', ')}`
                          : ''}
                      </p>
                    </div>
                    {complaint.duplicateOfId !== match.complaint.id ? (
                      <button
                        type="button"
                        onClick={() => onMarkDuplicate(complaint.id, match.complaint.id)}
                        className="px-3 py-1.5 text-xs font-medium text-[#0B1F3A] bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap shrink-0"
                      >
                        Link as Duplicate
                      </button>
                    ) : (
                      <span className="text-xs font-medium text-emerald-700 whitespace-nowrap shrink-0">
                        Linked Primary
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Audit Timeline */}
          <section
            aria-labelledby="section-audit-timeline"
            className="pt-6 border-t border-slate-200 space-y-3"
          >
            <h3 id="section-audit-timeline" className="text-sm font-semibold text-[#0B1F3A]">
              Status &amp; Audit Timeline
            </h3>
            <ol className="space-y-3">
              {complaint.timeline.map((event) => (
                <li
                  key={event.id}
                  className="flex items-start justify-between gap-4 pb-3 border-b border-slate-100 last:border-b-0 text-xs"
                >
                  <div className="space-y-0.5">
                    <p className="font-semibold text-[#0B1F3A]">
                      {event.status}{' '}
                      <span className="font-normal text-slate-500">by {event.actor}</span>
                    </p>
                    <p className="text-slate-600">{event.note}</p>
                  </div>
                  <time className="font-mono tabular-nums text-slate-400 whitespace-nowrap shrink-0">
                    {new Date(event.timestamp).toLocaleDateString()}
                  </time>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
