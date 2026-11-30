import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Search } from 'lucide-react';
import {
  COMPLAINT_STATUSES,
  Complaint,
  ComplaintStatus,
  DEPARTMENTS,
  Department,
  RootCauseCluster,
} from '../types/grievance';
import { buildAnonymizedComplaintsCsv, downloadCsvFile } from '../utils/storage';
import { DataSourceText, PriorityText, StatusText, WardText } from './StatusIndicator';

interface DashboardViewProps {
  complaints: Complaint[];
  clusters: RootCauseCluster[];
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  onInspectComplaint: (complaint: Complaint) => void;
  onQuickStatusChange: (id: string, status: ComplaintStatus) => void;
  onNavigateRootCause: () => void;
  onNavigateRegister: () => void;
}

type DataScope = 'all' | 'real' | 'demo';

export function DashboardView({
  complaints,
  clusters,
  searchQuery,
  onSearchQueryChange,
  onInspectComplaint,
  onQuickStatusChange,
  onNavigateRootCause,
  onNavigateRegister,
}: DashboardViewProps) {
  const [dataScope, setDataScope] = useState<DataScope>('all');
  const [statusFilter, setStatusFilter] = useState<'All' | ComplaintStatus>('All');
  const [departmentFilter, setDepartmentFilter] = useState<'All' | Department>('All');

  const sourceBreakdown = useMemo(() => {
    const realComplaints = complaints.filter((c) => c.dataSource === 'real');
    const demoComplaints = complaints.filter((c) => c.dataSource === 'demo');
    const realClusters = clusters.filter((cl) => cl.dataSource === 'real');
    const demoClusters = clusters.filter((cl) => cl.dataSource === 'demo');
    return {
      realCount: realComplaints.length,
      demoCount: demoComplaints.length,
      realPending: realComplaints.filter((c) => c.status === 'Pending').length,
      demoPending: demoComplaints.filter((c) => c.status === 'Pending').length,
      realClusterCount: realClusters.length,
      demoClusterCount: demoClusters.length,
    };
  }, [complaints, clusters]);

  const scopedComplaints = useMemo(() => {
    if (dataScope === 'all') return complaints;
    return complaints.filter((c) => c.dataSource === dataScope);
  }, [complaints, dataScope]);

  const scopedClusters = useMemo(() => {
    if (dataScope === 'all') return clusters;
    return clusters.filter((cl) => cl.dataSource === dataScope);
  }, [clusters, dataScope]);

  const stats = useMemo(() => {
    const total = scopedComplaints.length;
    const pending = scopedComplaints.filter((c) => c.status === 'Pending').length;
    const inProgress = scopedComplaints.filter((c) => c.status === 'In Progress').length;
    const resolved = scopedComplaints.filter((c) => c.status === 'Resolved').length;
    const duplicates = scopedComplaints.filter((c) => Boolean(c.duplicateOfId)).length;
    const resolutionRate = total > 0 ? Math.round((resolved / total) * 100) : 0;

    return { total, pending, inProgress, resolved, duplicates, resolutionRate };
  }, [scopedComplaints]);

  const departmentChartData = useMemo(() => {
    return DEPARTMENTS.map((dept) => {
      const subset = scopedComplaints.filter((c) => c.department === dept);
      const shortName = dept.split(' & ')[0];
      return {
        department: shortName,
        fullName: dept,
        Pending: subset.filter((c) => c.status === 'Pending').length,
        'In Progress': subset.filter((c) => c.status === 'In Progress').length,
        Resolved: subset.filter((c) => c.status === 'Resolved').length,
      };
    });
  }, [scopedComplaints]);

  const trendChartData = useMemo(() => {
    const buckets = [
      { label: 'Nov 01–07', start: '2026-11-01', end: '2026-11-07', Intake: 0, Resolved: 0 },
      { label: 'Nov 08–14', start: '2026-11-08', end: '2026-11-14', Intake: 0, Resolved: 0 },
      { label: 'Nov 15–21', start: '2026-11-15', end: '2026-11-21', Intake: 0, Resolved: 0 },
      { label: 'Nov 22–28', start: '2026-11-22', end: '2026-11-28', Intake: 0, Resolved: 0 },
      { label: 'Nov 29+', start: '2026-11-29', end: '2099-12-31', Intake: 0, Resolved: 0 },
    ];

    for (const c of scopedComplaints) {
      const dateStr = c.createdAt.slice(0, 10);
      const bucket =
        buckets.find((b) => dateStr >= b.start && dateStr <= b.end) ?? buckets[buckets.length - 1];
      bucket.Intake += 1;
      if (c.status === 'Resolved') {
        bucket.Resolved += 1;
      }
    }

    return buckets.map(({ label, Intake, Resolved }) => ({ label, Intake, Resolved }));
  }, [scopedComplaints]);

  const filteredComplaints = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedComplaints.filter((c) => {
      if (statusFilter !== 'All' && c.status !== statusFilter) return false;
      if (departmentFilter !== 'All' && c.department !== departmentFilter) return false;
      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.reporter.fullName.toLowerCase().includes(q) ||
        c.department.toLowerCase().includes(q) ||
        c.ward.toLowerCase().includes(q) ||
        c.location.toLowerCase().includes(q) ||
        c.subCategory.toLowerCase().includes(q) ||
        Boolean(c.linkedClusterId?.toLowerCase().includes(q)) ||
        Boolean(c.aiAnalysis?.keywords.some((kw) => kw.toLowerCase().includes(q)))
      );
    });
  }, [scopedComplaints, searchQuery, statusFilter, departmentFilter]);

  const handleExportCsv = () => {
    const csv = buildAnonymizedComplaintsCsv(filteredComplaints);
    downloadCsvFile(`grievanceiq-registry-${dataScope}-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  };

  const scopeDescriptor =
    dataScope === 'real'
      ? `Real Complaints only (${sourceBreakdown.realCount})`
      : dataScope === 'demo'
      ? `Demo Data only (${sourceBreakdown.demoCount})`
      : `All Data (${sourceBreakdown.realCount} Real · ${sourceBreakdown.demoCount} Demo)`;

  return (
    <div className="space-y-8">
      {/* Executive Page Heading */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0B1F3A] tracking-tight">
            Service Delivery &amp; Grievance Analytics
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Monitor real citizen grievances and labeled demo records separately across analytics,
            departments, and root-cause clusters.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onNavigateRootCause}
            className="px-3.5 py-2 text-sm font-medium text-[#0B1F3A] bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap min-h-[40px]"
          >
            Inspect {scopedClusters.length} Root Cause Clusters
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-[#0B1F3A] bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap min-h-[40px]"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            Export Anonymized CSV
          </button>
        </div>
      </div>

      {/* Real vs Demo Data Partition Bar */}
      <section
        aria-label="Real Complaints vs Demo Data summary and filter"
        className="bg-white border border-slate-200 rounded-lg px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
          <div className="flex items-center gap-2">
            <DataSourceText source="real" />
            <span className="font-mono tabular-nums font-bold text-sm text-[#0B1F3A]">
              {sourceBreakdown.realCount}
            </span>
            <span className="text-slate-500">
              ({sourceBreakdown.realClusterCount} root-cause{' '}
              {sourceBreakdown.realClusterCount === 1 ? 'cluster' : 'clusters'})
            </span>
          </div>
          <span className="hidden sm:inline text-slate-300" aria-hidden="true">
            |
          </span>
          <div className="flex items-center gap-2">
            <DataSourceText source="demo" />
            <span className="font-mono tabular-nums font-bold text-sm text-[#0B1F3A]">
              {sourceBreakdown.demoCount}
            </span>
            <span className="text-slate-500">
              ({sourceBreakdown.demoClusterCount} demo{' '}
              {sourceBreakdown.demoClusterCount === 1 ? 'cluster' : 'clusters'})
            </span>
          </div>
        </div>

        <div
          role="group"
          aria-label="Filter dashboard by data source"
          className="inline-flex items-center p-1 bg-slate-100 rounded-md self-start"
        >
          {(
            [
              { id: 'all', label: `All Data (${complaints.length})` },
              { id: 'real', label: `Real Complaints (${sourceBreakdown.realCount})` },
              { id: 'demo', label: `Demo Data (${sourceBreakdown.demoCount})` },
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
      </section>

      {/* KPI Strip — Flat Single-Elevation Hairline Grid */}
      <section aria-label="Key grievance metrics">
        <div className="grid grid-cols-2 lg:grid-cols-5 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="p-5 space-y-1">
            <p className="text-xs font-medium text-slate-500">
              {dataScope === 'real'
                ? 'Real Complaints'
                : dataScope === 'demo'
                ? 'Demo Complaints'
                : 'Total Complaints'}
            </p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#0B1F3A]">
              {stats.total}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              {dataScope === 'all'
                ? `${sourceBreakdown.realCount} Real · ${sourceBreakdown.demoCount} Demo`
                : `${stats.duplicates} linked duplicates`}
            </p>
          </div>
          <div className="p-5 space-y-1">
            <p className="text-xs font-medium text-slate-500">Pending Triage</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-red-700">
              {stats.pending}
            </p>
            <p className="text-xs text-slate-500">
              {dataScope === 'all'
                ? `${sourceBreakdown.realPending} Real · ${sourceBreakdown.demoPending} Demo`
                : 'Awaiting dispatch'}
            </p>
          </div>
          <div className="p-5 space-y-1">
            <p className="text-xs font-medium text-slate-500">In Progress</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-amber-700">
              {stats.inProgress}
            </p>
            <p className="text-xs text-slate-500">Active field remediation</p>
          </div>
          <div className="p-5 space-y-1">
            <p className="text-xs font-medium text-slate-500">Resolved Cases</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700">
              {stats.resolved}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              {stats.resolutionRate}% closure rate
            </p>
          </div>
          <div className="p-5 space-y-1 col-span-2 lg:col-span-1">
            <p className="text-xs font-medium text-slate-500">Recurring Clusters</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#1D4ED8]">
              {scopedClusters.length}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              {dataScope === 'all'
                ? `${sourceBreakdown.realClusterCount} Real · ${sourceBreakdown.demoClusterCount} Demo`
                : dataScope === 'real'
                ? 'Real data patterns'
                : 'Demo sample clusters'}
            </p>
          </div>
        </div>
      </section>

      {/* Analytics Charts Grid */}
      <section aria-label="Complaint volume and departmental status charts" className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Chart 1: Weekly Intake vs Resolution */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#0B1F3A]">
                Weekly Complaint Intake vs. Resolved
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {scopeDescriptor} · Recurrence velocity against departmental closure throughput
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendChartData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: '#475569' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 12, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#CBD5E1',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <Area
                  type="monotone"
                  dataKey="Intake"
                  name="Complaints Filed"
                  stroke="#0B1F3A"
                  strokeWidth={2}
                  fill="#0B1F3A"
                  fillOpacity={0.12}
                />
                <Area
                  type="monotone"
                  dataKey="Resolved"
                  name="Resolved"
                  stroke="#15803D"
                  strokeWidth={2}
                  fill="#15803D"
                  fillOpacity={0.1}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Department Breakdown Stacked Bar */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#0B1F3A]">
              Department-Wise Status Distribution
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {scopeDescriptor} · Active backlog and resolved volume across six municipal divisions
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={departmentChartData}
                margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="department"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 12, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#CBD5E1',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <Bar dataKey="Pending" stackId="status" fill="#B91C1C" radius={[0, 0, 0, 0]} />
                <Bar dataKey="In Progress" stackId="status" fill="#D97706" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Resolved" stackId="status" fill="#0F294A" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Complaints Registry Data Grid */}
      <section
        aria-labelledby="registry-heading"
        className="bg-white border border-slate-200 rounded-lg overflow-hidden"
      >
        <div className="p-5 border-b border-slate-200 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 id="registry-heading" className="text-base font-semibold text-[#0B1F3A]">
                Complaints Registry
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Showing <span className="font-mono tabular-nums">{filteredComplaints.length}</span>{' '}
                of <span className="font-mono tabular-nums">{scopedComplaints.length}</span>{' '}
                {dataScope === 'real'
                  ? 'real complaints'
                  : dataScope === 'demo'
                  ? 'demo records'
                  : 'total records'}{' '}
                ({sourceBreakdown.realCount} Real · {sourceBreakdown.demoCount} Demo)
              </p>
            </div>

            {/* Interactive Status Segmented Control */}
            <div
              role="group"
              aria-label="Filter complaints by status"
              className="inline-flex items-center p-1 bg-slate-100 rounded-md self-start"
            >
              {(['All', ...COMPLAINT_STATUSES] as const).map((statusOption) => (
                <button
                  key={statusOption}
                  type="button"
                  onClick={() => setStatusFilter(statusOption)}
                  aria-pressed={statusFilter === statusOption}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap min-h-[32px] ${
                    statusFilter === statusOption
                      ? 'bg-white text-[#0B1F3A] shadow-xs'
                      : 'text-slate-600 hover:text-[#0B1F3A]'
                  }`}
                >
                  {statusOption}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor="dashboard-search" className="sr-only">
                Search complaints by ID, title, location, or department
              </label>
              <input
                id="dashboard-search"
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder="Search by Tracking ID, customer name, keyword, ward, or location..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md text-[#0B1F3A] placeholder:text-slate-400 min-h-[40px]"
              />
            </div>

            <div className="sm:w-64 shrink-0">
              <label htmlFor="dashboard-dept-filter" className="sr-only">
                Filter by department
              </label>
              <select
                id="dashboard-dept-filter"
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value as 'All' | Department)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white text-[#0B1F3A] min-h-[40px]"
              >
                <option value="All">All Departments</option>
                {DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Table */}
        {filteredComplaints.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm font-medium text-[#0B1F3A]">
              {dataScope === 'real' && sourceBreakdown.realCount === 0
                ? 'No real user complaints have been registered yet.'
                : 'No complaints match your current filters.'}
            </p>
            <p className="text-xs text-slate-500">
              {dataScope === 'real' && sourceBreakdown.realCount === 0
                ? 'Demo data is kept strictly separate. Register a real citizen complaint to view it here.'
                : 'Clear the search query or adjust your filters to inspect other records.'}
            </p>
            <div className="pt-2 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  onSearchQueryChange('');
                  setStatusFilter('All');
                  setDepartmentFilter('All');
                  setDataScope('all');
                }}
                className="px-3.5 py-2 text-xs font-medium text-[#0B1F3A] bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
              >
                Reset Filters
              </button>
              <button
                type="button"
                onClick={onNavigateRegister}
                className="px-3.5 py-2 text-xs font-medium text-white bg-[#0B1F3A] hover:bg-[#163A66] rounded-md"
              >
                Register Real Complaint
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 whitespace-nowrap">Tracking ID &amp; Source</th>
                  <th className="py-3 px-4">Complaint, Location &amp; Ward</th>
                  <th className="py-3 px-4 whitespace-nowrap">Department</th>
                  <th className="py-3 px-4 whitespace-nowrap">Priority</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Quick Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredComplaints.map((complaint) => (
                  <tr
                    key={complaint.id}
                    className="hover:bg-[#F8FAFC] transition-colors align-top"
                  >
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onInspectComplaint(complaint)}
                        className="font-mono text-xs font-semibold text-[#1D4ED8] hover:underline"
                      >
                        {complaint.id}
                      </button>
                      <div className="mt-1">
                        <DataSourceText source={complaint.dataSource} />
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                        {complaint.createdAt.slice(0, 10)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 min-w-[260px] max-w-md">
                      <button
                        type="button"
                        onClick={() => onInspectComplaint(complaint)}
                        className="text-left font-medium text-[#0B1F3A] hover:text-[#1D4ED8] transition-colors line-clamp-1"
                      >
                        {complaint.title}
                      </button>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 mt-0.5">
                        <span className="text-slate-700">{complaint.location}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Ward: <WardText ward={complaint.ward} />
                        </span>
                        {complaint.linkedClusterId ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[#0B1F3A]">
                              Cluster {complaint.linkedClusterId}
                            </span>
                          </>
                        ) : null}
                        {complaint.duplicateOfId ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-700 font-medium">
                              Duplicate of {complaint.duplicateOfId}
                            </span>
                          </>
                        ) : null}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="text-xs font-medium text-[#0B1F3A]">
                        {complaint.department}
                      </div>
                      <div className="text-xs text-slate-500">{complaint.subCategory}</div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <PriorityText priority={complaint.priority} />
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusText status={complaint.status} />
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-2">
                        <label htmlFor={`status-select-${complaint.id}`} className="sr-only">
                          Change status for {complaint.id}
                        </label>
                        <select
                          id={`status-select-${complaint.id}`}
                          value={complaint.status}
                          onChange={(e) =>
                            onQuickStatusChange(complaint.id, e.target.value as ComplaintStatus)
                          }
                          className="text-xs border border-slate-300 rounded px-2 py-1.5 bg-white text-[#0B1F3A]"
                        >
                          {COMPLAINT_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => onInspectComplaint(complaint)}
                          className="px-2.5 py-1.5 text-xs font-medium text-[#0B1F3A] bg-white border border-slate-300 hover:bg-slate-50 rounded whitespace-nowrap"
                        >
                          Inspect
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
