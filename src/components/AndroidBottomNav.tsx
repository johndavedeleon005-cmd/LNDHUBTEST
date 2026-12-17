import React from 'react';
import {
  LayoutDashboard,
  BookOpen,
  FileSpreadsheet,
  Headphones,
  ClipboardCheck,
  MessageSquare,
  Award,
  Crown,
  Cpu,
  ShieldCheck,
} from 'lucide-react';
import { ItFeatureFlags } from '../types/foodSafety';

export type TabType =
  | 'dashboard'
  | 'library'
  | 'quickref'
  | 'game'
  | 'audio'
  | 'audit'
  | 'assistant'
  | 'master'
  | 'it';

interface NavProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  isPlayingAudio?: boolean;
  totalDocsCount?: number;
  isMasterAccount?: boolean;
  isItAccount?: boolean;
  pendingApprovalsCount?: number;
  featureFlags?: ItFeatureFlags;
  readCount?: number;
  isExamReady?: boolean;
}

interface NavItem {
  id: TabType;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  meta?: string;
  section: 'core' | 'training' | 'admin';
}

function buildNavItems({
  totalDocsCount = 34,
  isMasterAccount = false,
  isItAccount = false,
  pendingApprovalsCount = 0,
  featureFlags,
}: Pick<
  NavProps,
  'totalDocsCount' | 'isMasterAccount' | 'isItAccount' | 'pendingApprovalsCount' | 'featureFlags'
>): NavItem[] {
  const showQuickRef = featureFlags ? featureFlags.enableQuickReferenceTab : true;
  const showGames = featureFlags ? featureFlags.enableTrainingGamesTab : true;
  const showAudio = featureFlags ? featureFlags.enableAudioTtsTab : true;
  const showAudit = featureFlags ? featureFlags.enableTrainingQuizTab : true;
  const showAssistant = featureFlags ? featureFlags.enableAiAssistant : true;

  const items: NavItem[] = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      mobileLabel: 'Home',
      icon: LayoutDashboard,
      section: 'core',
    },
    {
      id: 'library',
      label: 'Standards Library',
      mobileLabel: 'Library',
      icon: BookOpen,
      meta: String(totalDocsCount),
      section: 'core',
    },
  ];

  if (showQuickRef) {
    items.push({
      id: 'quickref',
      label: 'Quick Reference',
      mobileLabel: 'Quick Ref',
      icon: FileSpreadsheet,
      section: 'core',
    });
  }

  if (showGames) {
    items.push({
      id: 'game',
      label: 'Training Drills',
      mobileLabel: 'Drills',
      icon: Award,
      section: 'training',
    });
  }

  if (showAudit) {
    items.push({
      id: 'audit',
      label: '50-Q Review Quiz',
      mobileLabel: 'Review',
      icon: ClipboardCheck,
      section: 'training',
    });
  }

  if (showAudio) {
    items.push({
      id: 'audio',
      label: 'Audio Briefings',
      mobileLabel: 'Audio',
      icon: Headphones,
      section: 'training',
    });
  }

  if (showAssistant) {
    items.push({
      id: 'assistant',
      label: 'L&D Policy Support',
      mobileLabel: 'Support',
      icon: MessageSquare,
      section: 'training',
    });
  }

  if (isMasterAccount) {
    items.push({
      id: 'master',
      label: 'Master Console',
      mobileLabel: 'Master',
      icon: Crown,
      meta: pendingApprovalsCount > 0 ? String(pendingApprovalsCount) : undefined,
      section: 'admin',
    });
  }

  if (isItAccount || isMasterAccount) {
    items.push({
      id: 'it',
      label: 'IT Administration',
      mobileLabel: 'IT Hub',
      icon: Cpu,
      section: 'admin',
    });
  }

  return items;
}

/**
 * Formal Corporate Desktop Left Sidebar Navigation
 * Rendered on desktop viewports (>= lg) when not in simulated mobile phone frame.
 */
export const CorporateSidebarNav: React.FC<NavProps> = ({
  activeTab,
  onTabChange,
  totalDocsCount = 34,
  isMasterAccount = false,
  isItAccount = false,
  pendingApprovalsCount = 0,
  featureFlags,
  readCount = 0,
  isExamReady = false,
}) => {
  const items = buildNavItems({
    totalDocsCount,
    isMasterAccount,
    isItAccount,
    pendingApprovalsCount,
    featureFlags,
  });

  const coreItems = items.filter((i) => i.section === 'core');
  const trainingItems = items.filter((i) => i.section === 'training');
  const adminItems = items.filter((i) => i.section === 'admin');
  const pct = totalDocsCount > 0 ? Math.round((readCount / totalDocsCount) * 100) : 0;

  const renderGroup = (heading: string, groupItems: NavItem[]) => {
    if (groupItems.length === 0) return null;
    return (
      <div className="space-y-1">
        <div className="px-3 pb-1 text-[11px] font-semibold tracking-wide text-slate-400 dark:text-slate-500">
          {heading}
        </div>
        {groupItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-red-700 text-white font-semibold'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 font-medium'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive
                      ? 'text-white'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.meta && (
                <span
                  className={`font-mono text-xs tabular-nums shrink-0 ${
                    isActive
                      ? 'text-red-100'
                      : item.id === 'master' && pendingApprovalsCount > 0
                      ? 'text-red-700 dark:text-red-400 font-semibold'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {item.meta}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <aside className="hidden lg:flex flex-col justify-between w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 select-none">
      <nav aria-label="Academy Navigation" className="space-y-6">
        {renderGroup('Curriculum', coreItems)}
        {renderGroup('Assessments & Tools', trainingItems)}
        {renderGroup('Administration', adminItems)}
      </nav>

      {/* Quiet Formal Curriculum Progress Footer */}
      <div className="pt-4 mt-6 border-t border-slate-200 dark:border-slate-800 space-y-3">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-600 dark:text-slate-400">
              SOP Completion
            </span>
            <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
              {pct}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-red-700 dark:bg-red-500 transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {readCount} of {totalDocsCount} standards reviewed
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 pt-1">
          <ShieldCheck
            className={`w-4 h-4 shrink-0 ${
              isExamReady
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-500'
            }`}
          />
          <span className="truncate">
            {isExamReady ? 'Head Office Exam Ready' : '50-Q Review Pending'}
          </span>
        </div>
      </div>
    </aside>
  );
};

/**
 * Clean Mobile / Phone-Frame Bottom Navigation Bar
 */
export const AndroidBottomNav: React.FC<NavProps & { hideOnDesktop?: boolean }> = ({
  activeTab,
  onTabChange,
  totalDocsCount = 34,
  isMasterAccount = false,
  isItAccount = false,
  pendingApprovalsCount = 0,
  featureFlags,
  hideOnDesktop = false,
}) => {
  const tabs = buildNavItems({
    totalDocsCount,
    isMasterAccount,
    isItAccount,
    pendingApprovalsCount,
    featureFlags,
  });

  return (
    <nav
      aria-label="Primary Mobile Navigation"
      className={`${
        hideOnDesktop ? 'lg:hidden' : ''
      } sticky bottom-0 z-40 bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 pb-safe transition-colors`}
    >
      <div className="flex items-center justify-around px-1.5 py-1.5 max-w-3xl mx-auto overflow-x-auto no-scrollbar">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const Icon = tab.icon;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`flex-1 min-w-[56px] py-1.5 px-1 rounded-lg flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                isActive
                  ? 'text-red-700 dark:text-red-400 bg-red-50/80 dark:bg-red-950/40'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <div className="relative flex items-center justify-center">
                <Icon className="w-4 h-4" />
                {tab.id === 'master' && pendingApprovalsCount > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[14px] h-3.5 px-1 bg-red-700 text-white text-[9px] font-mono font-bold rounded flex items-center justify-center">
                    {pendingApprovalsCount}
                  </span>
                )}
              </div>
              <span
                className={`text-[10px] leading-tight tracking-tight whitespace-nowrap truncate max-w-full ${
                  isActive ? 'font-semibold' : 'font-medium'
                }`}
              >
                {tab.mobileLabel}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
