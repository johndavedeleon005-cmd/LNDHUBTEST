import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Wifi,
  Battery,
  Sparkles,
  Smartphone,
  Monitor,
  Search,
  Bookmark,
  GraduationCap,
  X,
  ChevronRight,
  Layers,
  Crown,
  LogOut,
  UserCheck,
  ClipboardCheck,
  Upload,
  KeyRound,
  Cpu,
  Sliders,
  Building2,
  Briefcase,
  Wrench,
  Sun,
  Moon,
} from 'lucide-react';
import { FoodSafetyDoc, PortalUser, ItPortalConfig } from '../types/foodSafety';
import { isMasterAccountUser, isItAccountUser } from '../services/authAndUploadService';

interface AndroidHeaderProps {
  onSearchClick: () => void;
  bookmarksCount: number;
  onBookmarksClick: () => void;
  isPhoneFrame: boolean;
  togglePhoneFrame: () => void;
  onOpenAssistant: () => void;
  onOpenWelcomeModal?: () => void;
  documents?: FoodSafetyDoc[];
  activeDoc?: FoodSafetyDoc | null;
  onSelectDoc?: (doc: FoodSafetyDoc) => void;
  currentUser?: PortalUser | null;
  onOpenMasterHub?: () => void;
  onOpenMasterHubSection?: (
    section: 'readiness' | 'approvals' | 'uploader' | 'credentials'
  ) => void;
  onOpenItHub?: () => void;
  onOpenItHubSection?: (
    section: 'features' | 'branches' | 'positions' | 'troubleshooting'
  ) => void;
  itConfig?: ItPortalConfig;
  activeTab?: string;
  onOpenAuthModal?: () => void;
  onSignOut?: () => void;
  pendingApprovalsCount?: number;
  themeMode?: 'light' | 'dark';
  onToggleTheme?: () => void;
}

export const AndroidHeader: React.FC<AndroidHeaderProps> = ({
  onSearchClick,
  bookmarksCount,
  onBookmarksClick,
  isPhoneFrame,
  togglePhoneFrame,
  onOpenAssistant,
  onOpenWelcomeModal,
  documents = [],
  activeDoc = null,
  onSelectDoc,
  currentUser = null,
  onOpenMasterHub,
  onOpenMasterHubSection,
  onOpenItHub,
  onOpenItHubSection,
  itConfig,
  activeTab,
  onOpenAuthModal,
  onSignOut,
  pendingApprovalsCount = 0,
  themeMode = 'dark',
  onToggleTheme,
}) => {
  const isMaster = isMasterAccountUser(currentUser);
  const isIt = isItAccountUser(currentUser);
  const flags = itConfig?.featureFlags;
  const showQuickSearch = flags ? flags.enableQuickSearch : true;
  const showAiAssistant = flags ? flags.enableAiAssistant : true;
  const showBookmarks = flags ? flags.enableBookmarks : true;
  const showPhoneToggle = flags ? flags.enablePhoneFrameToggle : true;

  const [time, setTime] = useState<string>('');
  const [isQuickSearchOpen, setIsQuickSearchOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTime(
        now.toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 30000);
    return () => clearInterval(interval);
  }, []);

  // Keyboard shortcut Ctrl+K / Cmd+K to open Quick-Access Search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && showQuickSearch) {
        e.preventDefault();
        setIsQuickSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape' && isQuickSearchOpen) {
        setIsQuickSearchOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isQuickSearchOpen, showQuickSearch]);

  useEffect(() => {
    if (isQuickSearchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 50);
    } else {
      setQuickQuery('');
    }
  }, [isQuickSearchOpen]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsQuickSearchOpen(false);
      }
    };
    if (isQuickSearchOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isQuickSearchOpen]);

  // Compute related and matching documents for Quick-Access Search
  const quickSearchResults = useMemo(() => {
    const q = quickQuery.toLowerCase().trim();

    if (!q) {
      if (activeDoc) {
        return documents
          .filter((d) => d.id !== activeDoc.id)
          .map((d) => {
            let score = 0;
            if (d.category === activeDoc.category) score += 3;
            const sharedTags = d.tags.filter((t) =>
              activeDoc.tags.some((at) => at.toLowerCase() === t.toLowerCase())
            );
            score += sharedTags.length * 2;
            return { doc: d, score };
          })
          .sort((a, b) => b.score - a.score)
          .slice(0, 6)
          .map((item) => item.doc);
      }
      return documents.slice(0, 6);
    }

    const directMatches = documents.filter((doc) => {
      const inCode = doc.code.toLowerCase().includes(q);
      const inTitle = doc.title.toLowerCase().includes(q);
      const inCategory = doc.category.toLowerCase().includes(q);
      const inSummary = doc.summary.toLowerCase().includes(q);
      const inTags = doc.tags.some((tag) => tag.toLowerCase().includes(q));
      const inTakeaways = doc.keyTakeaways.some((t) => t.toLowerCase().includes(q));
      return inCode || inTitle || inCategory || inSummary || inTags || inTakeaways;
    });

    if (directMatches.length > 0 && directMatches.length < 6) {
      const primaryCategories = new Set(directMatches.map((m) => m.category));
      const directIds = new Set(directMatches.map((m) => m.id));
      const relatedByCategory = documents.filter(
        (d) => !directIds.has(d.id) && primaryCategories.has(d.category)
      );
      return [...directMatches, ...relatedByCategory].slice(0, 8);
    }

    return directMatches.slice(0, 8);
  }, [quickQuery, documents, activeDoc]);

  const quickTags = [
    'RA 10611',
    'SOP#001 Handwash',
    'Cold Chain',
    'FEFO',
    'Towel Colors',
    'Retention Sample',
    'Wire Slicer',
    'Allergens',
  ];

  return (
    <header
      ref={dropdownRef}
      className="sticky top-0 z-40 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 select-none transition-colors"
    >
      {/* Simulated Mobile Status Bar — ONLY shown when Phone Frame preview is explicitly active */}
      {isPhoneFrame && (
        <div className="flex items-center justify-between px-4 py-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums border-b border-slate-200/70 dark:border-slate-800/60">
          <span className="font-semibold text-slate-700 dark:text-slate-300">{time || '09:41'}</span>
          <div className="flex items-center gap-1.5 text-[11px]">
            <Wifi className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <div className="flex items-center gap-0.5">
              <span className="text-[10px]">98%</span>
              <Battery className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </div>
          </div>
        </div>
      )}

      {/* Main Formal Corporate Top Bar */}
      <div className="px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Zone 1: Brand Lockup */}
        <button
          type="button"
          onClick={onOpenWelcomeModal}
          className="flex items-center gap-3 min-w-0 text-left hover:opacity-90 transition-opacity cursor-pointer shrink-0"
          title="About Jiangnan Hotpot Learning & Development Academy"
        >
          <div className="w-9 h-9 rounded-lg overflow-hidden bg-slate-950 border border-amber-600/50 p-0.5 flex items-center justify-center shrink-0">
            <img
              src="./assets/aistudio/JN_HOTPOT_LOGO_d76d212e.webp"
              alt="Jiangnan Hotpot Logo"
              className="w-full h-full object-contain rounded-sm"
            />
          </div>
          <div className="min-w-0">
            <div className="font-editorial text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap truncate">
              Jiangnan Hotpot Academy
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap truncate">
              Imperial Kitchen Group · Food Safety &amp; L&amp;D
            </div>
          </div>
        </button>

        {/* Zone 2 & 3: Restrained Corporate Utility Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {showQuickSearch && (
            <button
              type="button"
              onClick={() => setIsQuickSearchOpen((prev) => !prev)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isQuickSearchOpen
                  ? 'bg-red-700 text-white border-red-700'
                  : 'bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
              }`}
              title="Search Standards & SOPs (Ctrl+K)"
            >
              <Search className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span className="hidden sm:inline">Search SOPs</span>
              <span className="hidden lg:inline font-mono text-[10px] text-slate-400 dark:text-slate-500">
                ⌘K
              </span>
            </button>
          )}

          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              title={themeMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label={themeMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {themeMode === 'dark' ? (
                <Sun className="w-3.5 h-3.5 text-amber-500" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-slate-600" />
              )}
              <span className="hidden xl:inline">
                {themeMode === 'dark' ? 'Light' : 'Dark'}
              </span>
            </button>
          )}

          {showBookmarks && (
            <button
              type="button"
              onClick={onBookmarksClick}
              className="relative p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 border border-transparent hover:border-slate-200 dark:hover:border-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer shrink-0"
              title="Saved Bookmarks"
            >
              <Bookmark className="w-4 h-4" />
              {bookmarksCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 bg-red-700 text-white text-[10px] font-mono font-semibold tabular-nums rounded flex items-center justify-center">
                  {bookmarksCount}
                </span>
              )}
            </button>
          )}

          {showAiAssistant && (
            <button
              type="button"
              onClick={onOpenAssistant}
              title="L&D Policy Support"
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-500" />
              <span>Support</span>
            </button>
          )}

          {onOpenWelcomeModal && (
            <button
              type="button"
              onClick={onOpenWelcomeModal}
              title="About L&D Academy & Confidentiality Notice"
              className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <GraduationCap className="w-3.5 h-3.5 text-red-700 dark:text-red-400" />
              <span>Academy Info</span>
            </button>
          )}

          <div className="hidden sm:block h-5 w-px bg-slate-200 dark:bg-slate-800 mx-0.5" aria-hidden="true" />

          {currentUser && onOpenAuthModal && (
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title={`Signed in as ${currentUser.displayName} (${currentUser.position})`}
            >
              <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="max-w-[110px] truncate hidden sm:inline">
                {currentUser.displayName.split(' ')[0]}
              </span>
              <span className="sm:hidden">Profile</span>
            </button>
          )}

          {currentUser && onSignOut ? (
            <button
              type="button"
              onClick={onSignOut}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/50 border border-slate-200 dark:border-slate-800 hover:border-red-300 dark:hover:border-red-800 text-slate-700 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-300 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title={`Sign out (${currentUser.email})`}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Sign Out</span>
            </button>
          ) : (
            onOpenAuthModal && (
              <button
                type="button"
                onClick={onOpenAuthModal}
                className="px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )
          )}

          {showPhoneToggle && (
            <button
              type="button"
              onClick={togglePhoneFrame}
              className="hidden md:flex items-center justify-center p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors cursor-pointer shrink-0"
              title={isPhoneFrame ? 'Switch to Desktop Workspace' : 'Preview Mobile Layout'}
            >
              {isPhoneFrame ? <Monitor className="w-4 h-4" /> : <Smartphone className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>

      {/* Formal Master Administrator Utility Strip */}
      {isMaster && onOpenMasterHub && (
        <div className="px-4 sm:px-6 py-2 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-2 text-xs shrink-0">
            <Crown className="w-3.5 h-3.5 text-amber-600 dark:text-amber-500 shrink-0" />
            <span className="font-semibold text-slate-900 dark:text-white">Administrator</span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
            <span className="text-slate-500 dark:text-slate-400 hidden md:inline truncate max-w-[200px]">
              {currentUser?.displayName}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenMasterHub}
              className={`px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'master'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              <Crown className="w-3.5 h-3.5" />
              <span>Master Console</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onOpenMasterHubSection ? onOpenMasterHubSection('readiness') : onOpenMasterHub()
              }
              className="px-2.5 py-1 rounded-md text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Exam Readiness</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onOpenMasterHubSection ? onOpenMasterHubSection('approvals') : onOpenMasterHub()
              }
              className="px-2.5 py-1 rounded-md text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <UserCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-500" />
              <span>Approvals</span>
              {pendingApprovalsCount > 0 && (
                <span className="font-mono text-[11px] font-bold text-red-700 dark:text-red-400 tabular-nums">
                  ({pendingApprovalsCount})
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                onOpenMasterHubSection ? onOpenMasterHubSection('uploader') : onOpenMasterHub()
              }
              className="px-2.5 py-1 rounded-md text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>Upload SOPs</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onOpenMasterHubSection ? onOpenMasterHubSection('credentials') : onOpenMasterHub()
              }
              className="hidden sm:flex px-2.5 py-1 rounded-md text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 text-xs font-medium items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <KeyRound className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>Credentials</span>
            </button>

            {onOpenItHub && (
              <button
                type="button"
                onClick={onOpenItHub}
                className={`px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'it'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                <Cpu className="w-3.5 h-3.5" />
                <span>IT Console</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Formal IT Administrator Utility Strip */}
      {isIt && !isMaster && onOpenItHub && (
        <div className="px-4 sm:px-6 py-2 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-2 text-xs shrink-0">
            <Cpu className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 shrink-0" />
            <span className="font-semibold text-slate-900 dark:text-white">IT Administration</span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
            <span className="text-slate-500 dark:text-slate-400 hidden md:inline truncate max-w-[200px]">
              {currentUser?.displayName}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                onOpenItHubSection ? onOpenItHubSection('features') : onOpenItHub()
              }
              className="px-2.5 py-1 rounded-md text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Portal Features</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onOpenItHubSection ? onOpenItHubSection('branches') : onOpenItHub()
              }
              className="px-2.5 py-1 rounded-md text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Branches</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onOpenItHubSection ? onOpenItHubSection('positions') : onOpenItHub()
              }
              className="px-2.5 py-1 rounded-md text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Briefcase className="w-3.5 h-3.5" />
              <span>Positions</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onOpenItHubSection ? onOpenItHubSection('troubleshooting') : onOpenItHub()
              }
              className="px-2.5 py-1 rounded-md text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Diagnostics</span>
            </button>
          </div>
        </div>
      )}

      {/* Expandable Quick-Access Related Documents Search Panel */}
      {isQuickSearchOpen && showQuickSearch && (
        <div className="px-4 sm:px-6 pb-4 pt-3 bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 shadow-lg">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={quickQuery}
              onChange={(e) => setQuickQuery(e.target.value)}
              placeholder="Search official SOP codes, policies, RA 10611, or kitchen standards..."
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-red-700 dark:focus:border-red-500 rounded-lg pl-10 pr-20 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none transition-colors"
            />
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {quickQuery && (
                <button
                  type="button"
                  onClick={() => setQuickQuery('')}
                  className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsQuickSearchOpen(false)}
                className="px-2 py-1 rounded bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-[11px] font-mono font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Esc
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto py-2.5 no-scrollbar">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0 mr-1">
              Suggested:
            </span>
            {quickTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setQuickQuery(tag.replace(/^SOP#\d+\s*/, ''))}
                className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-800 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
              >
                {tag}
              </button>
            ))}
          </div>

          <div className="mt-1 max-h-72 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
            <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-900 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1.5 font-medium">
                <Layers className="w-3.5 h-3.5 text-slate-400" />
                {quickQuery.trim()
                  ? `Matching Documents (${quickSearchResults.length})`
                  : activeDoc
                  ? `Related to ${activeDoc.code}`
                  : 'Core Compliance Documents'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsQuickSearchOpen(false);
                  onSearchClick();
                }}
                className="text-red-700 dark:text-amber-400 hover:underline font-semibold cursor-pointer"
              >
                Open Full Library
              </button>
            </div>

            {quickSearchResults.length > 0 ? (
              quickSearchResults.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => {
                    if (onSelectDoc) {
                      onSelectDoc(doc);
                    }
                    setIsQuickSearchOpen(false);
                  }}
                  className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors flex items-center justify-between gap-3 group cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mb-0.5">
                      <span className="font-mono font-semibold text-red-700 dark:text-red-400">
                        {doc.code}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{doc.type}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{doc.category}</span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-red-700 dark:group-hover:text-amber-300 transition-colors truncate">
                      {doc.title}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {doc.summary}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-red-700 dark:group-hover:text-amber-400 shrink-0" />
                </button>
              ))
            ) : (
              <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No matching standards found for &quot;{quickQuery}&quot;. Try searching by code (e.g. RA 10611, SOP#001, IKQAP#003) or topic.
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
