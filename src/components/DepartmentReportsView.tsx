import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Printer } from 'lucide-react';
import {
  Complaint,
  DEPARTMENTS,
  Department,
  RootCauseCluster,
} from '../types/grievance';
import { buildAnonymizedComplaintsCsv, downloadCsvFile } from '../utils/storage';
import {
  DataSourceText,
  PriorityText,
  PrivacyProtectionBanner,
  StatusText,
  WardText,
} from './StatusIndicator';

interface DepartmentReportsViewProps {
  complaints: Complaint[];
  clusters: RootCauseCluster[];
  onInspectComplaint: (complaint: Complaint) => void;
}

type DataScope = 'all' | 'real' | 'demo';

interface DepartmentSummaryRow {
  department: Department;
  total: number;
  realCount: number;
  demoCount: number;
  pending: number;
  inProgress: number;
  resolved: number;
  resolutionRate: number;
  avgDays: number;
  recurringCount: number;
  topClusterTitle: string;
}

export function DepartmentReportsView({
  complaints,
  clusters,
  onInspectComplaint,
}: DepartmentReportsViewProps) {
  const [selectedDept, setSelectedDept] = useState<Department>(DEPARTMENTS[0]);
  const [dataScope, setDataScope] = useState<DataScope>('all');

  const realTotal = useMemo(
    () => complaints.filter((c) => c.dataSource === 'real').length,
    [complaints]
  );
  const demoTotal = useMemo(
    () => complaints.filter((c) => c.dataSource === 'demo').length,
    [complaints]
  );

  const scopedComplaints = useMemo(() => {
    if (dataScope === 'all') return complaints;
    return complaints.filter((c) => c.dataSource === dataScope);
  }, [complaints, dataScope]);

  const scopedClusters = useMemo(() => {
    if (dataScope === 'all') return clusters;
    return clusters.filter((cl) => cl.dataSource === dataScope);
  }, [clusters, dataScope]);

  const departmentRows: DepartmentSummaryRow[] = useMemo(() => {
    return DEPARTMENTS.map((dept) => {
      const subset = scopedComplaints.filter((c) => c.department === dept);
      const realCount = subset.filter((c) => c.dataSource === 'real').length;
      const demoCount = subset.filter((c) => c.dataSource === 'demo').length;
      const pending = subset.filter((c) => c.status === 'Pending').length;
      const inProgress = subset.filter((c) => c.status === 'In Progress').length;
      const resolvedItems = subset.filter((c) => c.status === 'Resolved');
      const resolved = resolvedItems.length;
      const total = subset.length;
      const resolutionRate = total > 0 ? Math.round((resolved / total) * 100) : 0;

      const avgDays =
        resolvedItems.length > 0
          ? Number(
              (
                resolvedItems.reduce((sum, item) => {
                  const start = new Date(item.createdAt).getTime();
                  const end = new Date(item.resolvedAt || item.updatedAt).getTime();
                  const days = Math.max(0.5, (end - start) / (1000 * 60 * 60 * 24));
                  return sum + days;
                }, 0) / resolvedItems.length
              ).toFixed(1)
            )
          : 0;

      const deptClusters = scopedClusters.filter((cl) => cl.department === dept);
      const recurringCount = subset.filter((c) => Boolean(c.linkedClusterId || c.duplicateOfId)).length;

      return {
        department: dept,
        total,
        realCount,
        demoCount,
        pending,
        inProgress,
        resolved,
        resolutionRate,
        avgDays,
        recurringCount,
        topClusterTitle: deptClusters[0]?.title || 'No systemic cluster flagged',
      };
    });
  }, [scopedComplaints, scopedClusters]);

  const selectedSummary = departmentRows.find((r) => r.department === selectedDept) ?? departmentRows[0];
  const selectedComplaints = useMemo(
    () => scopedComplaints.filter((c) => c.department === selectedDept),
    [scopedComplaints, selectedDept]
  );
  const selectedClusters = useMemo(
    () => scopedClusters.filter((cl) => cl.department === selectedDept),
    [scopedClusters, selectedDept]
  );

  const chartData = departmentRows.map((r) => ({
    name: r.department.split(' & ')[0],
    resolutionRate: r.resolutionRate,
    total: r.total,
  }));

  const handleExportDeptCsv = () => {
    const csv = buildAnonymizedComplaintsCsv(selectedComplaints);
    const slug = selectedDept.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadCsvFile(`grievanceiq-${slug}-${dataScope}-report.csv`, csv);
  };

  const handleExportAllCsv = () => {
    const csv = buildAnonymizedComplaintsCsv(scopedComplaints);
    downloadCsvFile(
      `grievanceiq-all-departments-${dataScope}-${new Date().toISOString().slice(0, 10)}.csv`,
      csv
    );
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0B1F3A] tracking-tight">
            Department-Wise Complaint Reports
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Compare SLA resolution rates, Real vs. Demo volumes, and preventive progress by service
            division.
          </p>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportAllCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-[#0B1F3A] bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap min-h-[40px]"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            Export All CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#163A66] rounded-md whitespace-nowrap min-h-[40px]"
          >
            <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
            Print Report
          </button>
        </div>
      </div>

      {/* Data Scope Bar */}
      <div className="bg-white border border-slate-200 rounded-lg px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5">
            <DataSourceText source="real" />
            <strong className="font-mono tabular-nums text-[#0B1F3A]">{realTotal}</strong>
          </span>
          <span className="text-slate-300" aria-hidden="true">
            |
          </span>
          <span className="inline-flex items-center gap-1.5">
            <DataSourceText source="demo" />
            <strong className="font-mono tabular-nums text-[#0B1F3A]">{demoTotal}</strong>
          </span>
        </div>

        <div
          role="group"
          aria-label="Filter department reports by data source"
          className="no-print inline-flex items-center p-1 bg-slate-100 rounded-md self-start"
        >
          {(
            [
              { id: 'all', label: `All Data (${complaints.length})` },
              { id: 'real', label: `Real Complaints (${realTotal})` },
              { id: 'demo', label: `Demo Data (${demoTotal})` },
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

      <PrivacyProtectionBanner compact />

      {/* Department Performance Summary Table */}
      <section
        aria-labelledby="dept-matrix-heading"
        className="bg-white border border-slate-200 rounded-lg overflow-hidden"
      >
        <div className="p-5 border-b border-slate-200">
          <h2 id="dept-matrix-heading" className="text-base font-semibold text-[#0B1F3A]">
            Cross-Department Performance Matrix
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Select any department row below to inspect its complaint register and preventive action
            plan.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4 text-right">Real</th>
                <th className="py-3 px-4 text-right">Demo</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-right">Pending</th>
                <th className="py-3 px-4 text-right">In Progress</th>
                <th className="py-3 px-4 text-right">Resolved</th>
                <th className="py-3 px-4 text-right">Closure Rate</th>
                <th className="py-3 px-4 text-right">Avg Days</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {departmentRows.map((row) => {
                const isSelected = row.department === selectedDept;
                return (
                  <tr
                    key={row.department}
                    onClick={() => setSelectedDept(row.department)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#EFF6FF]' : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => setSelectedDept(row.department)}
                        className="text-left font-semibold text-[#0B1F3A] hover:text-[#1D4ED8]"
                      >
                        {row.department}
                      </button>
                      <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                        {row.topClusterTitle}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#1D4ED8]">
                      {row.realCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-500">
                      {row.demoCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#0B1F3A]">
                      {row.total}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-red-700">
                      {row.pending}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-amber-700">
                      {row.inProgress}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-emerald-700">
                      {row.resolved}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#0B1F3A]">
                      {row.resolutionRate}%
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.avgDays > 0 ? `${row.avgDays}d` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Resolution Rate Chart + Selected Department Deep Dive */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#0B1F3A]">
              Resolution Rate by Division (%)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Percentage of total registered grievances closed per department
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={92}
                  tick={{ fontSize: 11, fill: '#0B1F3A' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: unknown) => [`${value}%`, 'Closure Rate']}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#CBD5E1',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="resolutionRate" fill="#0B1F3A" radius={[0, 3, 3, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Selected Department Report Card */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-slate-500">Selected Division Report</p>
              <h2 className="text-lg font-bold text-[#0B1F3A] mt-0.5">{selectedDept}</h2>
              <p className="text-xs text-slate-600 mt-1 font-mono tabular-nums">
                {selectedSummary.realCount} Real · {selectedSummary.demoCount} Demo ·{' '}
                {selectedSummary.pending} Pending · {selectedSummary.inProgress} In Progress ·{' '}
                {selectedSummary.resolved} Resolved ({selectedSummary.resolutionRate}%)
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportDeptCsv}
              className="no-print inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0B1F3A] bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap min-h-[38px] self-start"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export Division CSV
            </button>
          </div>

          {/* Systemic Root Cause Summary for this Dept */}
          <div className="p-6 space-y-3">
            <h3 className="text-xs font-semibold text-slate-500">
              Active Systemic Root Causes &amp; Preventive Initiatives
            </h3>
            {selectedClusters.length === 0 ? (
              <p className="text-xs text-slate-500">
                No recurring root-cause cluster currently active for {selectedDept} in this data
                scope.
              </p>
            ) : (
              selectedClusters.map((cl) => (
                <div
                  key={cl.id}
                  className="p-4 bg-[#F8FAFC] border border-slate-200 rounded-md space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#0B1F3A]">
                        {cl.id} · {cl.title}
                      </span>
                      <span aria-hidden="true">·</span>
                      <DataSourceText source={cl.dataSource} variant="analysis" />
                    </div>
                    <PriorityText priority={cl.severity} />
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{cl.rootCause}</p>
                  <p className="text-[11px] text-slate-500">
                    Preventive Steps:{' '}
                    {cl.preventivePlan.map((s) => `${s.category} (${s.adoptionStatus})`).join(' · ')}
                  </p>
                </div>
              ))
            )}
          </div>

          {/* Division Complaint List */}
          <div className="p-6 space-y-3">
            <h3 className="text-xs font-semibold text-slate-500">
              Division Complaints ({selectedComplaints.length})
            </h3>
            {selectedComplaints.length === 0 ? (
              <p className="text-xs text-slate-500">
                No complaints assigned to this department in the selected data scope.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                {selectedComplaints.map((c) => (
                  <div
                    key={c.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <button
                          type="button"
                          onClick={() => onInspectComplaint(c)}
                          className="font-mono font-semibold text-[#1D4ED8] hover:underline"
                        >
                          {c.id}
                        </button>
                        <span aria-hidden="true">·</span>
                        <DataSourceText source={c.dataSource} />
                        <span aria-hidden="true">·</span>
                        <PriorityText priority={c.priority} />
                      </div>
                      <p className="text-sm font-medium text-[#0B1F3A] truncate mt-0.5">
                        {c.title}
                      </p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {c.location} · Ward: <WardText ward={c.ward} />
                      </p>
                    </div>
                    <StatusText status={c.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
