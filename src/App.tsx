/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import {
  AIAnalysisResult,
  AccessibilitySettings,
  AppView,
  Complaint,
  ComplaintStatus,
  PreventiveActionStatus,
  RootCauseCluster,
} from './types/grievance';
import {
  loadAccessibilitySettings,
  loadClusters,
  loadComplaints,
  resetAllDemoData,
  saveAccessibilitySettings,
  saveClusters,
  saveComplaints,
} from './utils/storage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Sidebar } from './components/Sidebar';
import { TopHeader } from './components/TopHeader';
import { DashboardView } from './components/DashboardView';
import { RegisterComplaintView } from './components/RegisterComplaintView';
import { TrackComplaintView } from './components/TrackComplaintView';
import { RootCauseView } from './components/RootCauseView';
import { DepartmentReportsView } from './components/DepartmentReportsView';
import { QualityAccessibilityView } from './components/QualityAccessibilityView';
import { ComplaintDetailDrawer } from './components/ComplaintDetailDrawer';

function GrievanceIQWorkspace() {
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [complaints, setComplaints] = useState<Complaint[]>(() => loadComplaints());
  const [clusters, setClusters] = useState<RootCauseCluster[]>(() => loadClusters());
  const [accessibility, setAccessibility] = useState<AccessibilitySettings>(() =>
    loadAccessibilitySettings()
  );
  const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(null);
  const [trackTargetId, setTrackTargetId] = useState<string | undefined>(undefined);
  const [dashboardSearchQuery, setDashboardSearchQuery] = useState('');
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  // Sync accessibility classes to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('high-contrast', accessibility.highContrast);
    root.classList.toggle('large-text', accessibility.largeText);
    root.classList.toggle('reduce-motion', accessibility.reduceMotion);
    saveAccessibilitySettings(accessibility);
  }, [accessibility]);

  // Keyboard shortcuts Alt+1 through Alt+6
  useEffect(() => {
    const viewOrder: AppView[] = [
      'dashboard',
      'register',
      'track',
      'root-cause',
      'reports',
      'quality',
    ];
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < viewOrder.length) {
          e.preventDefault();
          setActiveView(viewOrder[idx]);
          setLiveAnnouncement(`Navigated to ${viewOrder[idx]} view.`);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const selectedComplaint = useMemo(
    () => complaints.find((c) => c.id === selectedComplaintId) ?? null,
    [complaints, selectedComplaintId]
  );

  const pendingCount = useMemo(
    () => complaints.filter((c) => c.status === 'Pending').length,
    [complaints]
  );

  const updateComplaints = (updater: (prev: Complaint[]) => Complaint[]) => {
    setComplaints((prev) => {
      const next = updater(prev);
      saveComplaints(next);
      return next;
    });
  };

  const updateClusters = (updater: (prev: RootCauseCluster[]) => RootCauseCluster[]) => {
    setClusters((prev) => {
      const next = updater(prev);
      saveClusters(next);
      return next;
    });
  };

  const handleComplaintCreated = (newComplaint: Complaint) => {
    updateComplaints((prev) => [newComplaint, ...prev]);
    setLiveAnnouncement(`Complaint ${newComplaint.id} registered and saved.`);
  };

  const handleUpdateStatus = (
    id: string,
    status: ComplaintStatus,
    resolutionNotes?: string
  ) => {
    const now = new Date().toISOString();
    updateComplaints((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const notesValue =
          resolutionNotes !== undefined ? resolutionNotes : c.resolutionNotes;
        return {
          ...c,
          status,
          updatedAt: now,
          resolvedAt: status === 'Resolved' ? now : c.resolvedAt,
          resolutionNotes: notesValue,
          timeline: [
            ...c.timeline,
            {
              id: `t-${id}-${Date.now()}`,
              timestamp: now,
              status,
              actor: 'Operations Admin',
              note:
                notesValue && notesValue !== c.resolutionNotes
                  ? `Status changed to ${status}. ${notesValue}`
                  : `Status updated to ${status}.`,
            },
          ],
        };
      })
    );
    setLiveAnnouncement(`Complaint ${id} updated to ${status}.`);
  };

  const handleSaveAIAnalysis = (id: string, analysis: AIAnalysisResult) => {
    const now = new Date().toISOString();
    updateComplaints((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const preserveExistingDepartment =
          c.dataSource === 'real' || Boolean(c.userSelectedDepartment);

        return {
          ...c,
          // Never auto-overwrite real complaint location, ward, or department from AI/demo patterns
          department: preserveExistingDepartment ? c.department : analysis.department,
          subCategory: c.dataSource === 'real' ? c.subCategory : analysis.subCategory,
          priority: c.dataSource === 'real' ? c.priority : analysis.priority,
          slaHours: c.dataSource === 'real' ? c.slaHours : analysis.slaHours,
          updatedAt: now,
          aiAnalysis: analysis,
          timeline: [
            ...c.timeline,
            {
              id: `t-ai-${Date.now()}`,
              timestamp: now,
              status: 'AI Analyzed',
              actor: 'GrievanceIQ AI Engine',
              note:
                c.dataSource === 'real'
                  ? `Advisory AI analysis refreshed (suggested: ${analysis.department}, ${analysis.priority} Priority). Original location, ward, and department preserved.`
                  : `Live Gemini analysis refreshed: ${analysis.department} (${analysis.priority} Priority).`,
            },
          ],
        };
      })
    );
    setLiveAnnouncement(`Live AI analysis saved for ${id}.`);
  };

  const handleMarkDuplicate = (complaintId: string, duplicateOfId: string) => {
    const now = new Date().toISOString();
    updateComplaints((prev) => {
      const target = prev.find((item) => item.id === complaintId);
      const primary = prev.find((item) => item.id === duplicateOfId);
      // Strictly prevent linking a Real Complaint to a Demo Data record (or vice versa)
      if (!target || !primary || target.dataSource !== primary.dataSource) {
        return prev;
      }

      return prev.map((c) => {
        if (c.id !== complaintId) return c;
        return {
          ...c,
          duplicateOfId,
          updatedAt: now,
          timeline: [
            ...c.timeline,
            {
              id: `t-dup-${Date.now()}`,
              timestamp: now,
              status: c.status,
              actor: 'Operations Admin',
              note: `Linked as duplicate of primary record ${duplicateOfId}.`,
            },
          ],
        };
      });
    });
    setLiveAnnouncement(`Complaint ${complaintId} linked as duplicate of ${duplicateOfId}.`);
  };

  const handleClustersGenerated = (newClusters: RootCauseCluster[]) => {
    if (newClusters.length === 0) return;
    updateClusters((prev) => [...newClusters, ...prev]);
    setLiveAnnouncement(`Generated ${newClusters.length} AI root-cause clusters.`);
  };

  const handleUpdateActionStatus = (
    clusterId: string,
    stepId: string,
    status: PreventiveActionStatus
  ) => {
    updateClusters((prev) =>
      prev.map((cl) => {
        if (cl.id !== clusterId) return cl;
        return {
          ...cl,
          preventivePlan: cl.preventivePlan.map((step) =>
            step.id === stepId ? { ...step, adoptionStatus: status } : step
          ),
        };
      })
    );
  };

  const handleTrackById = (id: string) => {
    setTrackTargetId(id);
    setActiveView('track');
  };

  const handleResetDemoData = () => {
    const restored = resetAllDemoData();
    setComplaints(restored.complaints);
    setClusters(restored.clusters);
    setSelectedComplaintId(null);
    setLiveAnnouncement('Demo dataset restored. Real user complaints were preserved.');
  };

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#0B1F3A]">
      {/* Accessible Skip Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:bg-[#0B1F3A] focus:text-white focus:rounded-md focus:text-sm focus:font-medium"
      >
        Skip to main content
      </a>

      {/* Screen Reader Live Announcements */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        pendingCount={pendingCount}
        clusterCount={clusters.length}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopHeader
          activeView={activeView}
          complaints={complaints}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onRegisterClick={() => setActiveView('register')}
          onSelectComplaint={(c) => {
            setSelectedComplaintId(c.id);
            setLiveAnnouncement(`Opened complaint ${c.id}.`);
          }}
          onViewAllResults={(q) => {
            setDashboardSearchQuery(q);
            setActiveView('dashboard');
            setLiveAnnouncement(`Filtered dashboard complaints for ${q}.`);
          }}
        />

        <main id="main-content" tabIndex={-1} className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeView === 'dashboard' ? (
            <DashboardView
              complaints={complaints}
              clusters={clusters}
              searchQuery={dashboardSearchQuery}
              onSearchQueryChange={setDashboardSearchQuery}
              onInspectComplaint={(c) => setSelectedComplaintId(c.id)}
              onQuickStatusChange={(id, status) => handleUpdateStatus(id, status)}
              onNavigateRootCause={() => setActiveView('root-cause')}
              onNavigateRegister={() => setActiveView('register')}
            />
          ) : null}

          {activeView === 'register' ? (
            <RegisterComplaintView
              existingComplaints={complaints}
              onComplaintCreated={handleComplaintCreated}
              onTrackById={handleTrackById}
              onInspectComplaint={(c) => setSelectedComplaintId(c.id)}
            />
          ) : null}

          {activeView === 'track' ? (
            <TrackComplaintView
              complaints={complaints}
              clusters={clusters}
              initialTrackingId={trackTargetId}
            />
          ) : null}

          {activeView === 'root-cause' ? (
            <RootCauseView
              complaints={complaints}
              clusters={clusters}
              onClustersGenerated={handleClustersGenerated}
              onUpdateActionStatus={handleUpdateActionStatus}
              onInspectComplaintById={(id) => setSelectedComplaintId(id)}
              onLinkDuplicate={handleMarkDuplicate}
            />
          ) : null}

          {activeView === 'reports' ? (
            <DepartmentReportsView
              complaints={complaints}
              clusters={clusters}
              onInspectComplaint={(c) => setSelectedComplaintId(c.id)}
            />
          ) : null}

          {activeView === 'quality' ? (
            <QualityAccessibilityView
              accessibility={accessibility}
              onUpdateAccessibility={setAccessibility}
              complaints={complaints}
              onResetDemoData={handleResetDemoData}
            />
          ) : null}
        </main>
      </div>

      {/* Global Slide-Over Complaint Inspector */}
      <ComplaintDetailDrawer
        complaint={selectedComplaint}
        allComplaints={complaints}
        onClose={() => setSelectedComplaintId(null)}
        onUpdateStatus={handleUpdateStatus}
        onSaveAIAnalysis={handleSaveAIAnalysis}
        onSelectComplaintById={(id) => setSelectedComplaintId(id)}
        onMarkDuplicate={handleMarkDuplicate}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GrievanceIQWorkspace />
    </ErrorBoundary>
  );
}
