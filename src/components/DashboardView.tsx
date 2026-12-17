import React, { useMemo } from 'react';
import {
  BookOpen,
  Bookmark,
  CheckCircle2,
  ClipboardCheck,
  Crown,
  Cpu,
  Gamepad2,
  Headphones,
  Moon,
  Sun,
  Sparkles,
  Zap,
  ChevronRight,
  Clock,
  GraduationCap,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { FoodSafetyDoc, ItPortalConfig, PortalUser } from '../types/foodSafety';
import { TabType } from './AndroidBottomNav';

interface DashboardViewProps {
  currentUser: PortalUser | null;
  staffName: string;
  staffPosition: string;
  staffBranch: string;
  documents: FoodSafetyDoc[];
  readDocIds: string[];
  bookmarkedIds: string[];
  isMasterAccount: boolean;
  isItAccount: boolean;
  pendingApprovalsCount: number;
  itConfig: ItPortalConfig;
  themeMode: 'light' | 'dark';
  onToggleTheme: () => void;
  onNavigateTab: (tab: TabType) => void;
  onLaunchGame: (mode: 'fullgame' | 'receptionist' | 'hazard') => void;
  onOpenDoc: (doc: FoodSafetyDoc) => void;
  onQuickTTS: (doc: FoodSafetyDoc, e: React.MouseEvent) => void;
  onOpenMasterApprovals: () => void;
  onOpenBookmarksInLibrary: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  currentUser,
  staffName,
  staffPosition,
  staffBranch,
  documents,
  readDocIds,
  bookmarkedIds,
  isMasterAccount,
  isItAccount,
  pendingApprovalsCount,
  itConfig,
  themeMode,
  onToggleTheme,
  onNavigateTab,
  onLaunchGame,
  onOpenDoc,
  onQuickTTS,
  onOpenMasterApprovals,
  onOpenBookmarksInLibrary,
}) => {
  const firstName = useMemo(() => {
    const cleaned = (currentUser?.displayName || staffName || 'Team Member')
      .replace(/\s*\([^)]*\)\s*/g, '')
      .trim();
    return cleaned.split(/\s+/)[0] || 'Team Member';
  }, [currentUser?.displayName, staffName]);

  const timeGreeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  }, []);

  const policiesCount = useMemo(
    () => documents.filter((d) => d.type === 'policy').length,
    [documents]
  );
  const sopsCount = useMemo(
    () => documents.filter((d) => d.type === 'sop').length,
    [documents]
  );
  const checklistsCount = useMemo(
    () => documents.filter((d) => d.type === 'checklist').length,
    [documents]
  );

  const reviewPercentage = useMemo(() => {
    if (documents.length === 0) return 0;
    return Math.round((readDocIds.length / documents.length) * 100);
  }, [readDocIds.length, documents.length]);

  const isExamReady = currentUser?.examReadinessStatus === 'ready_for_head_office_exam';

  const priorityDocs = useMemo(() => {
    const bookmarked = documents.filter((d) => bookmarkedIds.includes(d.id));
    const checklists = documents.filter(
      (d) => d.type === 'checklist' && !bookmarkedIds.includes(d.id)
    );
    const unread = documents.filter(
      (d) => !readDocIds.includes(d.id) && !bookmarkedIds.includes(d.id) && d.type !== 'checklist'
    );
    return [...bookmarked, ...checklists, ...unread].slice(0, 5);
  }, [documents, bookmarkedIds, readDocIds]);

  const roleLabel = isMasterAccount
    ? 'Master Account'
    : isItAccount
    ? 'IT Hub Admin'
    : 'Staff Member';

  const flags = itConfig.featureFlags;

  return (
    <div className="space-y-6">
      {/* Formal Executive Training Greeting Banner */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl overflow-hidden bg-slate-950 border border-amber-600/50 p-1 flex items-center justify-center shrink-0">
              <img
                src="./assets/aistudio/JN_HOTPOT_LOGO_d76d212e.webp"
                alt="Jiangnan Hotpot Logo"
                className="w-full h-full object-contain rounded"
              />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
                <span className="font-semibold text-red-700 dark:text-red-400">
                  {timeGreeting}
                </span>
                <span aria-hidden="true">·</span>
                <span>{roleLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{staffBranch}</span>
              </div>

              <h1
                className="font-editorial text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight"
                style={{ textWrap: 'balance' }}
              >
                Hi, {firstName}! Welcome back
              </h1>

              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
                {staffPosition} — review official Jiangnan Hotpot SOPs, complete station competency assessments, and track your Head Office certification readiness.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                themeMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'
              }
              className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {themeMode === 'dark' ? (
                <>
                  <Sun className="w-4 h-4 text-amber-500" />
                  <span>Light Mode</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-slate-600" />
                  <span>Dark Mode</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('audit')}
              className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 dark:hover:bg-red-600 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <GraduationCap className="w-4 h-4" />
              <span>{isExamReady ? 'View Review Quiz' : 'Start 50-Q Review Quiz'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* 4-Column Training Progress KPI Strip */}
      <section aria-label="Training Progress Summary" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => onNavigateTab('library')}
          className="text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-red-700/50 dark:hover:border-red-500/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            <span>Standards Library</span>
            <BookOpen className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
            {documents.length}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
            {sopsCount} SOPs · {policiesCount} Policies · {checklistsCount} Checklists
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('library')}
          className="text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-600/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            <span>Standards Reviewed</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
            {readDocIds.length}/{documents.length}
          </div>
          <div className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold mt-1 tabular-nums">
            {reviewPercentage}% completed
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenBookmarksInLibrary}
          className="text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-600/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            <span>Saved Bookmarks</span>
            <Bookmark className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
            {bookmarkedIds.length}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Pinned for quick shift access
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('audit')}
          className="text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-600/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            <span>Head Office Exam</span>
            {isExamReady ? (
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            )}
          </div>
          <div
            className={`text-lg sm:text-xl font-bold leading-snug ${
              isExamReady
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-amber-700 dark:text-amber-400'
            }`}
          >
            {isExamReady ? 'Ready for Exam' : 'Review Pending'}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            {typeof currentUser?.reviewQuizScore === 'number'
              ? `Last score: ${currentUser.reviewQuizScore}/${currentUser.reviewQuizTotal || 50}`
              : '50-Question All-SOP Review'}
          </div>
        </button>
      </section>

      {/* Admin / Role Notice */}
      {(isMasterAccount || isItAccount) && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
              {isMasterAccount ? (
                <Crown className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              ) : (
                <Cpu className="w-5 h-5 text-slate-600 dark:text-slate-300" />
              )}
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {isMasterAccount
                  ? 'Master Account Administration'
                  : 'IT Hub System Administration'}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {isMasterAccount
                  ? pendingApprovalsCount > 0
                    ? `${pendingApprovalsCount} pending staff registration${
                        pendingApprovalsCount > 1 ? 's' : ''
                      } waiting for your approval.`
                    : 'Manage staff approvals, upload SOPs & station checklists, and track Head Office exam readiness.'
                  : 'Configure branch rosters, positions, and active portal features.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {isMasterAccount && (
              <button
                type="button"
                onClick={onOpenMasterApprovals}
                className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>
                  Staff Approvals{pendingApprovalsCount > 0 ? ` (${pendingApprovalsCount})` : ''}
                </span>
              </button>
            )}
            {(isItAccount || isMasterAccount) && (
              <button
                type="button"
                onClick={() => onNavigateTab('it')}
                className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Cpu className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                <span>Open IT Hub</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* Quick Launch Modules & Priority Standards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Training & Compliance Modules */}
        <section className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Quick Launch Workspace
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              All training tools
            </span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            <button
              type="button"
              onClick={() => onNavigateTab('library')}
              className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 px-2 -mx-2 rounded-xl transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <BookOpen className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    Compliance Library
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    Browse all {documents.length} policies, SOPs, and station checklists
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            {flags.enableTrainingGamesTab && (
              <button
                type="button"
                onClick={() => onLaunchGame('fullgame')}
                className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 px-2 -mx-2 rounded-xl transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-slate-900 border border-amber-500/40 p-0.5 flex items-center justify-center shrink-0">
                    <img
                      src="./assets/aistudio/JN_HOTPOT_LOGO_d76d212e.webp"
                      alt="Jiangnan Hotpot Logo"
                      className="w-full h-full object-contain rounded"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      BOH Food Safety Spin Assessment (Easy · Medium · Expert)
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      8-domain kitchen QA assessment with adjustable countdown timers &amp; scoring multipliers
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            )}

            {flags.enableTrainingGamesTab && flags.enableReceptionistSimulator && (
              <button
                type="button"
                onClick={() => onLaunchGame('receptionist')}
                className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 px-2 -mx-2 rounded-xl transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ClipboardCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Station Checklist Simulator
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      Practice FOH Receptionist &amp; custom station sequences
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            )}

            {flags.enableQuickReferenceTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('quickref')}
                className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 px-2 -mx-2 rounded-xl transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Zap className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Quick Reference Matrix
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      Chopping boards, towel colors, cold chain limits &amp; allergens
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            )}

            {flags.enableAudioTtsTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('audio')}
                className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 px-2 -mx-2 rounded-xl transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Headphones className="w-4 h-4 text-slate-700 dark:text-slate-300 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Audio TTS Reader
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      Listen to hands-free SOP &amp; policy briefings
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            )}

            {flags.enableAiAssistant && (
              <button
                type="button"
                onClick={() => onNavigateTab('assistant')}
                className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 px-2 -mx-2 rounded-xl transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Sparkles className="w-4 h-4 text-red-600 dark:text-amber-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      L&amp;D Virtual Support
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      Look up food safety rules, discounts, and station SOPs
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            )}
          </div>
        </section>

        {/* Right: Priority & Bookmarked Standards */}
        <section className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Priority &amp; Bookmarked Standards
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('library')}
              className="text-xs font-semibold text-red-600 dark:text-amber-400 hover:underline cursor-pointer"
            >
              View All
            </button>
          </div>

          {priorityDocs.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {priorityDocs.map((doc) => {
                const isDocRead = readDocIds.includes(doc.id);
                const isDocBookmarked = bookmarkedIds.includes(doc.id);
                return (
                  <div
                    key={doc.id}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenDoc(doc)}
                      className="min-w-0 flex-1 text-left group cursor-pointer"
                    >
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono font-bold text-red-700 dark:text-red-400">
                          {doc.code}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{doc.category}</span>
                        {isDocBookmarked && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-600 dark:text-amber-400 font-medium">
                              Bookmarked
                            </span>
                          </>
                        )}
                        {isDocRead && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                              Read
                            </span>
                          </>
                        )}
                      </div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-red-600 dark:group-hover:text-amber-300 truncate mt-0.5">
                        {doc.title}
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => onQuickTTS(doc, e)}
                        title="Listen to document"
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        <Headphones className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenDoc(doc)}
                        title="Open document"
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold cursor-pointer"
                      >
                        Open
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-8 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                No standards loaded yet
              </p>
              <button
                type="button"
                onClick={() => onNavigateTab('library')}
                className="px-3.5 py-1.5 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer"
              >
                Open Library
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
