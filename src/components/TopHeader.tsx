import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Menu, Plus, Search, X } from 'lucide-react';
import { AppView, Complaint } from '../types/grievance';
import { maskName } from '../utils/privacy';
import { DataSourceText, StatusText, WardText } from './StatusIndicator';

interface TopHeaderProps {
  activeView: AppView;
  complaints: Complaint[];
  onOpenMobileMenu: () => void;
  onRegisterClick: () => void;
  onSelectComplaint: (complaint: Complaint) => void;
  onViewAllResults: (query: string) => void;
}

const VIEW_TITLES: Record<AppView, { section: string; page: string }> = {
  dashboard: { section: 'Operations', page: 'Admin Analytics Dashboard' },
  register: { section: 'Citizen Intake', page: 'Complaint Registration' },
  track: { section: 'Citizen Intake', page: 'Track Complaint by ID' },
  'root-cause': { section: 'Intelligence', page: 'Patterns, Duplicates & Root Causes' },
  reports: { section: 'Reporting', page: 'Department-Wise Reports' },
  quality: { section: 'Governance', page: 'Testing & Accessibility' },
};

interface SearchHit {
  complaint: Complaint;
  matchReason: string;
}

export function TopHeader({
  activeView,
  complaints,
  onOpenMobileMenu,
  onRegisterClick,
  onSelectComplaint,
  onViewAllResults,
}: TopHeaderProps) {
  const { section, page } = VIEW_TITLES[activeView];

  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);

  const trimmedQuery = query.trim();

  const matches: SearchHit[] = useMemo(() => {
    if (!trimmedQuery) return [];
    const q = trimmedQuery.toLowerCase();

    const hits: SearchHit[] = [];
    for (const c of complaints) {
      let reason = '';
      if (c.id.toLowerCase().includes(q)) {
        reason = 'Tracking ID';
      } else if (c.reporter.fullName.toLowerCase().includes(q)) {
        reason = 'Customer name';
      } else if (c.title.toLowerCase().includes(q)) {
        reason = 'Title';
      } else if (c.department.toLowerCase().includes(q) || c.subCategory.toLowerCase().includes(q)) {
        reason = 'Department / Category';
      } else if (c.ward.toLowerCase().includes(q) || c.location.toLowerCase().includes(q)) {
        reason = 'Location / Ward';
      } else if (c.linkedClusterId && c.linkedClusterId.toLowerCase().includes(q)) {
        reason = 'Cluster ID';
      } else if (
        c.description.toLowerCase().includes(q) ||
        c.aiAnalysis?.keywords.some((kw) => kw.toLowerCase().includes(q))
      ) {
        reason = 'Keyword';
      }

      if (reason) {
        hits.push({ complaint: c, matchReason: reason });
      }
    }
    return hits;
  }, [complaints, trimmedQuery]);

  const visibleMatches = matches.slice(0, 6);

  // Press "/" anywhere outside inputs to focus global search
  useEffect(() => {
    const handleGlobalKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      if (window.innerWidth < 768) {
        setMobileSearchOpen(true);
        setTimeout(() => mobileInputRef.current?.focus(), 0);
      } else {
        inputRef.current?.focus();
      }
      setIsOpen(true);
    };
    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Reset highlighted item when query changes
  useEffect(() => {
    setActiveIndex(visibleMatches.length > 0 ? 0 : -1);
  }, [trimmedQuery, visibleMatches.length]);

  const handleSelectHit = (complaint: Complaint) => {
    onSelectComplaint(complaint);
    setIsOpen(false);
    setMobileSearchOpen(false);
    setActiveIndex(-1);
  };

  const handleViewAll = () => {
    if (!trimmedQuery) return;
    onViewAllResults(trimmedQuery);
    setIsOpen(false);
    setMobileSearchOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
      setMobileSearchOpen(false);
      setActiveIndex(-1);
      (e.currentTarget as HTMLInputElement).blur();
      return;
    }
    if (!isOpen && trimmedQuery) {
      setIsOpen(true);
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (visibleMatches.length > 0) {
        setActiveIndex((prev) => (prev + 1) % visibleMatches.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (visibleMatches.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? visibleMatches.length - 1 : prev - 1));
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex >= 0 && visibleMatches[activeIndex]) {
        handleSelectHit(visibleMatches[activeIndex].complaint);
      } else if (trimmedQuery) {
        handleViewAll();
      }
    }
  };

  const renderDropdown = () => {
    if (!isOpen || !trimmedQuery) return null;

    return (
      <div
        id="global-search-results"
        role="listbox"
        aria-label="Matching complaints"
        className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-md shadow-lg overflow-hidden z-50"
      >
        {visibleMatches.length === 0 ? (
          <div className="px-4 py-6 text-center space-y-1">
            <p className="text-sm font-medium text-[#0B1F3A]">
              No complaints found for &ldquo;{trimmedQuery}&rdquo;
            </p>
            <p className="text-xs text-slate-500">
              Try a tracking ID (GIQ-2026-1001), customer name, ward, or issue keyword.
            </p>
          </div>
        ) : (
          <>
            <div className="px-3.5 py-2 bg-[#F8FAFC] border-b border-slate-200 flex items-center justify-between text-[11px] font-medium text-slate-500">
              <span>
                <span className="font-mono tabular-nums font-semibold text-[#0B1F3A]">
                  {matches.length}
                </span>{' '}
                {matches.length === 1 ? 'complaint matched' : 'complaints matched'}
              </span>
              <span>PII masked in preview</span>
            </div>

            <ul className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
              {visibleMatches.map(({ complaint, matchReason }, idx) => {
                const isHighlighted = idx === activeIndex;
                return (
                  <li key={complaint.id} role="option" aria-selected={isHighlighted}>
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleSelectHit(complaint)}
                      className={`w-full text-left px-3.5 py-2.5 transition-colors block ${
                        isHighlighted ? 'bg-[#EFF6FF]' : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-mono font-semibold text-[#1D4ED8] whitespace-nowrap">
                            {complaint.id}
                          </span>
                          <span className="text-slate-400" aria-hidden="true">
                            ·
                          </span>
                          <DataSourceText source={complaint.dataSource} />
                          <span className="text-slate-400" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-slate-600 truncate">{complaint.department}</span>
                        </div>
                        <StatusText status={complaint.status} />
                      </div>
                      <p className="text-sm font-medium text-[#0B1F3A] truncate mt-0.5">
                        {complaint.title}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {maskName(complaint.reporter.fullName)} · {complaint.location} · Ward:{' '}
                        <WardText ward={complaint.ward} /> · Matched: {matchReason}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>

            <button
              type="button"
              onClick={handleViewAll}
              className="w-full px-3.5 py-2.5 bg-[#F8FAFC] hover:bg-slate-100 border-t border-slate-200 text-xs font-semibold text-[#0B1F3A] flex items-center justify-between transition-colors"
            >
              <span>
                Filter all <span className="font-mono tabular-nums">{matches.length}</span> results
                in Admin Dashboard
              </span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    );
  };

  return (
    <header
      ref={containerRef}
      className="no-print sticky top-0 z-30 bg-white border-b border-slate-200"
    >
      <div className="h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
        {/* Zone 1: Mobile Menu & Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0 shrink">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 -ml-2 text-[#0B1F3A] hover:bg-slate-100 rounded-md min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>

          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
            <span className="text-slate-500 hidden xl:inline whitespace-nowrap">{section}</span>
            <span className="text-slate-300 hidden xl:inline" aria-hidden="true">
              /
            </span>
            <span className="font-semibold text-[#0B1F3A] truncate">{page}</span>
          </nav>
        </div>

        {/* Zone 2: Desktop Global Search Combobox */}
        <div className="hidden md:block relative flex-1 max-w-md mx-2">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor="topheader-global-search" className="sr-only">
            Search complaints globally by ID, customer name, or keyword
          </label>
          <input
            ref={inputRef}
            id="topheader-global-search"
            type="text"
            role="combobox"
            aria-expanded={isOpen && Boolean(trimmedQuery)}
            aria-controls="global-search-results"
            aria-autocomplete="list"
            value={query}
            onFocus={() => setIsOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setIsOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search by ID, customer name, or keyword..."
            className="w-full pl-9 pr-14 py-2 text-sm bg-[#F8FAFC] focus:bg-white border border-slate-300 focus:border-[#0B1F3A] rounded-md text-[#0B1F3A] placeholder:text-slate-400 min-h-[40px] transition-colors"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Clear search query"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#0B1F3A] rounded"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          ) : (
            <kbd
              aria-hidden="true"
              className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-[11px] text-slate-400 bg-white border border-slate-200 rounded px-1.5 py-0.5"
            >
              /
            </kbd>
          )}
          {renderDropdown()}
        </div>

        {/* Zone 3: Mobile Search Trigger + Primary Action CTA */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMobileSearchOpen((prev) => !prev);
              setIsOpen(true);
              setTimeout(() => mobileInputRef.current?.focus(), 0);
            }}
            aria-label={mobileSearchOpen ? 'Close search bar' : 'Open global search'}
            aria-expanded={mobileSearchOpen}
            className="md:hidden p-2 text-[#0B1F3A] hover:bg-slate-100 rounded-md min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0"
          >
            {mobileSearchOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Search className="w-5 h-5" aria-hidden="true" />
            )}
          </button>

          {activeView !== 'register' ? (
            <button
              type="button"
              onClick={onRegisterClick}
              className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#163A66] rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Register Complaint</span>
              <span className="sm:hidden">Register</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Mobile Expandable Search Bar */}
      {mobileSearchOpen ? (
        <div className="md:hidden px-4 pb-3 border-t border-slate-100 bg-white">
          <div className="relative pt-2.5">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-[1.45rem] pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="mobile-global-search" className="sr-only">
              Search complaints by ID, customer name, or keyword
            </label>
            <input
              ref={mobileInputRef}
              id="mobile-global-search"
              type="text"
              role="combobox"
              aria-expanded={isOpen && Boolean(trimmedQuery)}
              aria-controls="global-search-results"
              aria-autocomplete="list"
              value={query}
              onFocus={() => setIsOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setIsOpen(true);
              }}
              onKeyDown={handleKeyDown}
              placeholder="Search ID, customer name, or keyword..."
              className="w-full pl-9 pr-9 py-2 text-sm bg-[#F8FAFC] focus:bg-white border border-slate-300 focus:border-[#0B1F3A] rounded-md text-[#0B1F3A] min-h-[44px]"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  mobileInputRef.current?.focus();
                }}
                aria-label="Clear search query"
                className="absolute right-2.5 top-[1.2rem] p-1.5 text-slate-400 hover:text-[#0B1F3A]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : null}
            {renderDropdown()}
          </div>
        </div>
      ) : null}
    </header>
  );
}
