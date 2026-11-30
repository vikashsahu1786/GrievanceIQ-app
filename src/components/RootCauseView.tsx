import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  GitCompareArrows,
  Loader2,
  Sparkles,
} from 'lucide-react';
import {
  Complaint,
  DEPARTMENTS,
  DataSource,
  Department,
  PreventiveActionStatus,
  RootCauseCluster,
} from '../types/grievance';
import { findAllDuplicatePairs } from '../utils/similarity';
import { synthesizeRootCausesWithAI } from '../services/aiService';
import { AIDemoNotice, DataSourceText, PriorityText, StatusText, WardText } from './StatusIndicator';

interface RootCauseViewProps {
  complaints: Complaint[];
  clusters: RootCauseCluster[];
  onClustersGenerated: (newClusters: RootCauseCluster[], summary: string) => void;
  onUpdateActionStatus: (
    clusterId: string,
    stepId: string,
    status: PreventiveActionStatus
  ) => void;
  onInspectComplaintById: (id: string) => void;
  onLinkDuplicate: (secondaryId: string, primaryId: string) => void;
}

const ADOPTION_OPTIONS: PreventiveActionStatus[] = ['Proposed', 'Approved', 'Implemented'];
type DataScope = 'all' | 'real' | 'demo';

export function RootCauseView({
  complaints,
  clusters,
  onClustersGenerated,
  onUpdateActionStatus,
  onInspectComplaintById,
  onLinkDuplicate,
}: RootCauseViewProps) {
  const [activeTab, setActiveTab] = useState<'clusters' | 'duplicates'>('clusters');
  const [dataScope, setDataScope] = useState<DataScope>('all');
  const [scopeDept, setScopeDept] = useState<'All' | Department>('All');
  const [synthSource, setSynthSource] = useState<DataSource>(() =>
    complaints.some((c) => c.dataSource === 'real') ? 'real' : 'demo'
  );
  const [synthesizing, setSynthesizing] = useState(false);
  const [synthError, setSynthError] = useState<string | null>(null);
  const [latestSummary, setLatestSummary] = useState<{ text: string; dataSource: DataSource } | null>(
    null
  );
  const [minThreshold, setMinThreshold] = useState(48);

  const realComplaintCount = useMemo(
    () => complaints.filter((c) => c.dataSource === 'real').length,
    [complaints]
  );
  const demoComplaintCount = useMemo(
    () => complaints.filter((c) => c.dataSource === 'demo').length,
    [complaints]
  );
  const realClusterCount = useMemo(
    () => clusters.filter((cl) => cl.dataSource === 'real').length,
    [clusters]
  );
  const demoClusterCount = useMemo(
    () => clusters.filter((cl) => cl.dataSource === 'demo').length,
    [clusters]
  );

  const scopedComplaintsForView = useMemo(() => {
    return complaints.filter((c) => {
      if (dataScope !== 'all' && c.dataSource !== dataScope) return false;
      if (scopeDept !== 'All' && c.department !== scopeDept) return false;
      return true;
    });
  }, [complaints, dataScope, scopeDept]);

  const visibleClusters = useMemo(() => {
    return clusters.filter((cl) => {
      if (dataScope !== 'all' && cl.dataSource !== dataScope) return false;
      if (scopeDept !== 'All' && cl.department !== scopeDept) return false;
      return true;
    });
  }, [clusters, dataScope, scopeDept]);

  const duplicatePairs = useMemo(() => {
    // findAllDuplicatePairs strictly matches Real-with-Real and Demo-with-Demo only
    return findAllDuplicatePairs(scopedComplaintsForView, minThreshold);
  }, [scopedComplaintsForView, minThreshold]);

  const handleRunSynthesis = async () => {
    const scopedForSynth = complaints.filter((c) => {
      if (c.dataSource !== synthSource) return false;
      if (scopeDept !== 'All' && c.department !== scopeDept) return false;
      return true;
    });

    if (scopedForSynth.length === 0) {
      setSynthError(
        `No ${
          synthSource === 'real' ? 'Real Complaints' : 'Demo Data complaints'
        } exist in the selected department to analyze.`
      );
      return;
    }

    setSynthesizing(true);
    setSynthError(null);
    try {
      const response = await synthesizeRootCausesWithAI({
        department: scopeDept,
        dataSource: synthSource,
        complaints: scopedForSynth,
      });
      setLatestSummary({ text: response.executiveSummary, dataSource: synthSource });
      onClustersGenerated(response.clusters, response.executiveSummary);
    } catch (err) {
      setSynthError(err instanceof Error ? err.message : 'Unable to synthesize root causes.');
    } finally {
      setSynthesizing(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0B1F3A] tracking-tight">
            Recurring Patterns, Duplicates &amp; Root Cause Lab
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Real Complaints and Demo Data are analyzed strictly in separate partitions so demo
            patterns never contaminate real citizen records.
          </p>
        </div>

        {/* Interactive View Switcher */}
        <div
          role="tablist"
          aria-label="Intelligence views"
          className="inline-flex items-center p-1 bg-slate-200/70 rounded-md self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'clusters'}
            onClick={() => setActiveTab('clusters')}
            className={`px-3.5 py-2 text-xs font-medium rounded transition-colors whitespace-nowrap min-h-[36px] ${
              activeTab === 'clusters'
                ? 'bg-white text-[#0B1F3A] shadow-xs'
                : 'text-slate-600 hover:text-[#0B1F3A]'
            }`}
          >
            Root Causes &amp; Prevention ({visibleClusters.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'duplicates'}
            onClick={() => setActiveTab('duplicates')}
            className={`px-3.5 py-2 text-xs font-medium rounded transition-colors whitespace-nowrap min-h-[36px] ${
              activeTab === 'duplicates'
                ? 'bg-white text-[#0B1F3A] shadow-xs'
                : 'text-slate-600 hover:text-[#0B1F3A]'
            }`}
          >
            Similar &amp; Duplicate Detector ({duplicatePairs.length})
          </button>
        </div>
      </div>

      {/* Data Partition & Controls Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
            <div className="flex items-center gap-2">
              <DataSourceText source="real" variant="analysis" />
              <span className="font-mono tabular-nums font-bold text-[#0B1F3A]">
                {realClusterCount}
              </span>
              <span className="text-slate-500">({realComplaintCount} real complaints)</span>
            </div>
            <span className="hidden sm:inline text-slate-300" aria-hidden="true">
              |
            </span>
            <div className="flex items-center gap-2">
              <DataSourceText source="demo" variant="analysis" />
              <span className="font-mono tabular-nums font-bold text-[#0B1F3A]">
                {demoClusterCount}
              </span>
              <span className="text-slate-500">({demoComplaintCount} demo complaints)</span>
            </div>
          </div>

          <div
            role="group"
            aria-label="Filter root causes by data source"
            className="inline-flex items-center p-1 bg-slate-100 rounded-md self-start"
          >
            {(
              [
                { id: 'all', label: `All (${clusters.length})` },
                { id: 'real', label: `Real Data (${realClusterCount})` },
                { id: 'demo', label: `Demo Data (${demoClusterCount})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDataScope(opt.id)}
                aria-pressed={dataScope === opt.id}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap min-h-[32px] ${
                  dataScope === opt.id
                    ? 'bg-white text-[#0B1F3A] shadow-xs'
                    : 'text-slate-600 hover:text-[#0B1F3A]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="rc-dept-scope" className="text-xs font-semibold text-[#0B1F3A]">
              Department Scope:
            </label>
            <select
              id="rc-dept-scope"
              value={scopeDept}
              onChange={(e) => setScopeDept(e.target.value as 'All' | Department)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white text-[#0B1F3A] min-h-[40px]"
            >
              <option value="All">All Departments ({scopedComplaintsForView.length} in view)</option>
              {DEPARTMENTS.map((dept) => {
                const count = complaints.filter(
                  (c) =>
                    c.department === dept && (dataScope === 'all' || c.dataSource === dataScope)
                ).length;
                return (
                  <option key={dept} value={dept}>
                    {dept} ({count})
                  </option>
                );
              })}
            </select>
          </div>

          {activeTab === 'clusters' ? (
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <label htmlFor="rc-synth-source" className="text-xs font-medium text-slate-600">
                  Synthesize:
                </label>
                <select
                  id="rc-synth-source"
                  value={synthSource}
                  onChange={(e) => setSynthSource(e.target.value as DataSource)}
                  className="px-2.5 py-2 text-xs font-medium border border-slate-300 rounded-md bg-white text-[#0B1F3A] min-h-[40px]"
                >
                  <option value="real">Real Complaints Only ({realComplaintCount})</option>
                  <option value="demo">Demo Data Only ({demoComplaintCount})</option>
                </select>
              </div>
              <button
                type="button"
                onClick={handleRunSynthesis}
                disabled={synthesizing}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#163A66] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap min-h-[42px]"
              >
                {synthesizing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    Running Live AI Pattern Synthesis...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    Run Live AI Root-Cause Synthesis
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <label
                htmlFor="similarity-slider"
                className="text-xs font-medium text-slate-600 whitespace-nowrap"
              >
                Similarity Threshold:{' '}
                <span className="font-mono tabular-nums font-semibold text-[#0B1F3A]">
                  {minThreshold}%
                </span>
              </label>
              <input
                id="similarity-slider"
                type="range"
                min={35}
                max={80}
                step={5}
                value={minThreshold}
                onChange={(e) => setMinThreshold(Number(e.target.value))}
                className="w-36 accent-[#0B1F3A]"
              />
            </div>
          )}
        </div>
      </div>

      {synthError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{synthError}</span>
        </div>
      ) : null}

      {latestSummary && activeTab === 'clusters' ? (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <AIDemoNotice modelUsed="gemini-4-hydrogen" dataSource={latestSummary.dataSource} />
          <p className="text-sm text-[#0B1F3A] leading-relaxed">
            <strong>Executive Pattern Synthesis:</strong> {latestSummary.text}
          </p>
        </div>
      ) : null}

      {/* Tab 1: Root Cause Clusters & Preventive Plans */}
      {activeTab === 'clusters' ? (
        visibleClusters.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg p-12 text-center space-y-2">
            <p className="text-base font-semibold text-[#0B1F3A]">
              No recurring root-cause clusters recorded for this filter yet.
            </p>
            <p className="text-sm text-slate-600">
              {dataScope === 'real'
                ? 'Demo root-cause clusters are kept separate. Select "Real Complaints Only" above and run Live AI Root-Cause Synthesis once real complaints accumulate.'
                : 'Click "Run Live AI Root-Cause Synthesis" above to analyze anonymized complaints with Gemini.'}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {visibleClusters.map((cluster) => (
              <article
                key={cluster.id}
                className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200"
              >
                {/* Cluster Header */}
                <div className="p-6 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-[#0B1F3A]">{cluster.id}</span>
                      <span aria-hidden="true">·</span>
                      <DataSourceText source={cluster.dataSource} variant="analysis" />
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-[#0B1F3A]">{cluster.department}</span>
                      <span aria-hidden="true">·</span>
                      <span>{cluster.affectedLocation}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <PriorityText priority={cluster.severity} />
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums font-semibold text-[#0B1F3A]">
                        {cluster.complaintIds.length} linked complaints
                      </span>
                    </div>
                  </div>

                  <h2 className="text-lg font-semibold text-[#0B1F3A]">{cluster.title}</h2>
                  <p className="text-xs text-slate-600">
                    <strong className="text-[#0B1F3A]">Recurrence Pattern:</strong>{' '}
                    {cluster.recurrencePattern}
                  </p>

                  <AIDemoNotice
                    disclaimer={cluster.aiDisclaimer}
                    modelUsed={cluster.modelUsed}
                    timestamp={cluster.generatedAt}
                    dataSource={cluster.dataSource}
                  />
                </div>

                {/* Root Cause & Supporting Evidence */}
                <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-5 space-y-2">
                    <h3 className="text-xs font-semibold text-slate-500">
                      Identified Systemic Root Cause
                    </h3>
                    <p className="text-sm text-slate-800 leading-relaxed">{cluster.rootCause}</p>
                  </div>

                  <div className="lg:col-span-7 space-y-2.5">
                    <h3 className="text-xs font-semibold text-slate-500">
                      Supporting Evidence from Citizen Records
                    </h3>
                    <ul className="space-y-2">
                      {cluster.supportingEvidence.map((ev, idx) => {
                        const exists = complaints.some((c) => c.id === ev.complaintId);
                        return (
                          <li
                            key={`${cluster.id}-ev-${idx}`}
                            className="p-3 bg-[#F8FAFC] border border-slate-200 rounded-md text-xs text-slate-700 flex flex-col sm:flex-row sm:items-baseline gap-1.5"
                          >
                            {exists ? (
                              <button
                                type="button"
                                onClick={() => onInspectComplaintById(ev.complaintId)}
                                className="font-mono font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0"
                              >
                                {ev.complaintId}
                              </button>
                            ) : (
                              <span className="font-mono font-semibold text-[#0B1F3A] whitespace-nowrap shrink-0">
                                {ev.complaintId}
                              </span>
                            )}
                            <span>{ev.observation}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>

                {/* Preventive Solutions Action Table */}
                <div className="p-6 space-y-3">
                  <h3 className="text-xs font-semibold text-slate-500">
                    AI-Generated Preventive Solutions (Stop Repeated Complaints)
                  </h3>
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                    {cluster.preventivePlan.map((plan) => (
                      <div
                        key={plan.id}
                        className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <p className="text-sm font-medium text-[#0B1F3A]">{plan.step}</p>
                          <p className="text-xs text-slate-500">
                            {plan.category} · Owner: {plan.owner} · Timeline: {plan.timeline} ·{' '}
                            <span className="text-emerald-700 font-medium">
                              {plan.expectedReduction}
                            </span>
                          </p>
                        </div>

                        <div
                          role="group"
                          aria-label={`Adoption status for preventive step`}
                          className="inline-flex items-center p-1 bg-slate-100 rounded-md shrink-0 self-start"
                        >
                          {ADOPTION_OPTIONS.map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => onUpdateActionStatus(cluster.id, plan.id, opt)}
                              aria-pressed={plan.adoptionStatus === opt}
                              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                                plan.adoptionStatus === opt
                                  ? 'bg-[#0B1F3A] text-white'
                                  : 'text-slate-600 hover:text-[#0B1F3A]'
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )
      ) : (
        /* Tab 2: Similar & Duplicate Complaint Detector */
        <section aria-label="Detected similar and duplicate complaint pairs" className="space-y-4">
          <p className="text-xs text-slate-500">
            Duplicate matching is strictly isolated by data source: Real Complaints are only
            compared with other Real Complaints, and Demo Data is only compared with Demo Data.
          </p>
          {duplicatePairs.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg p-12 text-center space-y-2">
              <p className="text-base font-semibold text-[#0B1F3A]">
                No similar complaint pairs found at {minThreshold}% threshold.
              </p>
              <p className="text-sm text-slate-600">
                Lower the similarity threshold slider above or adjust the data source filter to
                inspect broader related complaints.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {duplicatePairs.map((pair) => {
                const alreadyLinked =
                  pair.secondary.duplicateOfId === pair.primary.id ||
                  pair.primary.duplicateOfId === pair.secondary.id;

                return (
                  <div
                    key={pair.pairId}
                    className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <GitCompareArrows
                          className="w-4 h-4 text-[#0B1F3A] shrink-0"
                          aria-hidden="true"
                        />
                        <DataSourceText source={pair.primary.dataSource} />
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums font-bold text-[#0B1F3A]">
                          {pair.similarityPercent}% Similarity
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            pair.isLikelyDuplicate
                              ? 'font-semibold text-amber-700'
                              : 'text-slate-600'
                          }
                        >
                          {pair.isLikelyDuplicate ? 'Likely Duplicate' : 'Related Pattern'}
                        </span>
                        {pair.sameWard ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Same Verified Ward</span>
                          </>
                        ) : null}
                        {pair.sharedKeywords.length > 0 ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Shared terms: {pair.sharedKeywords.join(', ')}</span>
                          </>
                        ) : null}
                      </div>

                      {alreadyLinked ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          Linked Duplicate Pair
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onLinkDuplicate(pair.secondary.id, pair.primary.id)}
                          className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#0B1F3A] hover:bg-[#163A66] rounded-md whitespace-nowrap min-h-[36px]"
                        >
                          Link {pair.secondary.id} as Duplicate
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
                      {[pair.primary, pair.secondary].map((item, idx) => (
                        <div
                          key={item.id}
                          className="p-4 bg-[#F8FAFC] border border-slate-200 rounded-md space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => onInspectComplaintById(item.id)}
                              className="font-mono font-semibold text-[#1D4ED8] hover:underline"
                            >
                              {item.id} ({idx === 0 ? 'Primary' : 'Comparable'})
                            </button>
                            <StatusText status={item.status} />
                          </div>
                          <p className="text-sm font-semibold text-[#0B1F3A]">{item.title}</p>
                          <p className="text-xs text-slate-600 line-clamp-2">{item.description}</p>
                          <p className="text-[11px] text-slate-500">
                            {item.department} · {item.location} · Ward:{' '}
                            <WardText ward={item.ward} /> · {item.createdAt.slice(0, 10)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
