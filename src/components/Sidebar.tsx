import {
  BarChart3,
  FilePlus2,
  GitCompareArrows,
  LayoutDashboard,
  SearchCheck,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { AppView } from '../types/grievance';

interface SidebarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  pendingCount: number;
  clusterCount: number;
}

const NAV_ITEMS: Array<{
  id: AppView;
  label: string;
  shortcut: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Admin Dashboard', shortcut: 'Alt+1', icon: LayoutDashboard },
  { id: 'register', label: 'Register Complaint', shortcut: 'Alt+2', icon: FilePlus2 },
  { id: 'track', label: 'Track by ID', shortcut: 'Alt+3', icon: SearchCheck },
  { id: 'root-cause', label: 'Patterns & Root Cause', shortcut: 'Alt+4', icon: GitCompareArrows },
  { id: 'reports', label: 'Department Reports', shortcut: 'Alt+5', icon: BarChart3 },
  { id: 'quality', label: 'Quality & Accessibility', shortcut: 'Alt+6', icon: SlidersHorizontal },
];

export function Sidebar({
  activeView,
  onSelectView,
  mobileOpen,
  onCloseMobile,
  pendingCount,
  clusterCount,
}: SidebarProps) {
  const handleNav = (view: AppView) => {
    onSelectView(view);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0B1F3A] text-white select-none">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-6 h-16 border-b border-white/10 shrink-0">
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className="flex items-center gap-2.5 text-left focus-visible:outline-white rounded"
        >
          <div className="w-8 h-8 rounded-md bg-white text-[#0B1F3A] flex items-center justify-center font-bold text-sm tracking-tight shrink-0">
            GQ
          </div>
          <span className="font-semibold text-base tracking-tight text-white whitespace-nowrap">
            GrievanceIQ
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-2 text-slate-300 hover:text-white rounded-md"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {/* Navigation */}
      <nav aria-label="Primary navigation" className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          const counter =
            item.id === 'dashboard' && pendingCount > 0
              ? String(pendingCount)
              : item.id === 'root-cause' && clusterCount > 0
              ? String(clusterCount)
              : null;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              aria-current={isActive ? 'page' : undefined}
              title={`${item.label} (${item.shortcut})`}
              className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap min-h-[42px] ${
                isActive
                  ? 'bg-[#163A66] text-white'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0 text-slate-300" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </span>
              {counter ? (
                <span className="font-mono text-xs tabular-nums text-slate-300 shrink-0">
                  {counter}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* Privacy & Profile Footer */}
      <div className="px-5 py-4 border-t border-white/10 space-y-3 shrink-0">
        <div className="flex items-start gap-2.5 text-xs text-slate-300 leading-snug">
          <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" aria-hidden="true" />
          <span>PII masking active across dashboards, AI prompts, and exports.</span>
        </div>
        <div className="flex items-center gap-3 pt-2 border-t border-white/10">
          <div
            aria-hidden="true"
            className="w-8 h-8 rounded-full bg-[#163A66] border border-white/20 text-white text-xs font-semibold flex items-center justify-center shrink-0"
          >
            OD
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">Operations Desk</p>
            <p className="text-[11px] text-slate-400 truncate">Civic Service Analytics</p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 min-h-screen sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-[#0B1F3A]/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full shadow-xl">{sidebarContent}</div>
        </div>
      ) : null}
    </>
  );
}
