import React from 'react';
import { FoodSafetyDoc, SopAcknowledgmentRecord } from '../types/foodSafety';
import {
  Bookmark,
  Headphones,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  Lock,
} from 'lucide-react';

interface DocumentCardProps {
  doc: FoodSafetyDoc;
  onSelect: (doc: FoodSafetyDoc) => void;
  isBookmarked: boolean;
  onToggleBookmark: (id: string, e: React.MouseEvent) => void;
  isRead: boolean;
  ackStatus?: 'current' | 'outdated' | 'unread';
  ackRecord?: SopAcknowledgmentRecord;
  onQuickTTS: (doc: FoodSafetyDoc, e: React.MouseEvent) => void;
  onOpenPdf: (doc: FoodSafetyDoc, e: React.MouseEvent) => void;
  matchSource?: string;
  matchSnippet?: string;
}

export const DocumentCard: React.FC<DocumentCardProps> = ({
  doc,
  onSelect,
  isBookmarked,
  onToggleBookmark,
  isRead,
  ackStatus,
  ackRecord,
  onQuickTTS,
  onOpenPdf,
  matchSource,
  matchSnippet,
}) => {
  const effectiveAckStatus = ackStatus ?? (isRead ? 'current' : 'unread');
  return (
    <article
      onClick={() => onSelect(doc)}
      className="group relative bg-white hover:bg-slate-50/70 dark:bg-slate-900 dark:hover:bg-slate-900/80 border border-slate-200 dark:border-slate-800 hover:border-red-700/50 dark:hover:border-red-500/50 rounded-xl p-4 sm:p-5 transition-colors duration-150 cursor-pointer flex flex-col justify-between gap-3"
    >
      <div className="space-y-2.5">
        {/* Clean Unboxed Metadata Line */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap text-xs text-slate-500 dark:text-slate-400 min-w-0">
            <span className="font-mono font-semibold text-red-700 dark:text-red-400">
              {doc.code}
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{doc.category}</span>
            {doc.type === 'checklist' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-amber-700 dark:text-amber-400">
                  Station Checklist
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">Rev {doc.revision}</span>
            {effectiveAckStatus === 'current' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Signed Rev {ackRecord?.revision ?? doc.revision}</span>
                </span>
              </>
            )}
            {effectiveAckStatus === 'outdated' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="w-3 h-3" />
                  <span>
                    Updated · Re-sign (Rev {ackRecord?.revision ?? '?'}→{doc.revision})
                  </span>
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => onToggleBookmark(doc.id, e)}
            className={`p-1.5 rounded-lg transition-colors shrink-0 cursor-pointer ${
              isBookmarked
                ? 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40'
                : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title={isBookmarked ? 'Remove bookmark' : 'Bookmark for shift'}
            aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark document'}
          >
            <Bookmark
              className={`w-4 h-4 ${isBookmarked ? 'fill-amber-500 dark:fill-amber-400' : ''}`}
            />
          </button>
        </div>

        {/* Title */}
        <h3 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-red-700 dark:group-hover:text-amber-300 transition-colors leading-snug flex items-start justify-between gap-2">
          <span className="line-clamp-1">{doc.title}</span>
          <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-red-700 dark:group-hover:text-amber-400 mt-0.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
        </h3>

        {/* Summary Snippet */}
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
          {doc.summary}
        </p>

        {/* Full-Text Deep Match Excerpt (shown when search hits inside sections/tables/rules) */}
        {matchSnippet && (
          <div className="px-2.5 py-1.5 rounded-lg bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/40 text-[11px] text-amber-950 dark:text-amber-200 leading-snug">
            {matchSource && (
              <span className="font-bold uppercase tracking-wider text-[10px] text-amber-800 dark:text-amber-300 mr-1.5">
                {matchSource}:
              </span>
            )}
            <span className="line-clamp-2">{matchSnippet}</span>
          </div>
        )}

        {/* Subtle Critical Control Rule Note */}
        {doc.quickRules && doc.quickRules.length > 0 && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-start gap-2">
            <AlertTriangle
              className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                doc.quickRules[0].type === 'critical'
                  ? 'text-red-700 dark:text-red-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            />
            <div className="text-xs leading-snug">
              <span className="font-semibold text-slate-800 dark:text-slate-200 mr-1">
                {doc.quickRules[0].title}:
              </span>
              <span className="text-slate-600 dark:text-slate-400">
                {doc.quickRules[0].rule}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs">
        <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          Eff. {doc.effectiveDate}
        </span>

        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={(e) => onQuickTTS(doc, e)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 transition-colors text-xs font-medium cursor-pointer whitespace-nowrap"
            title="Listen to audio briefing"
          >
            <Headphones className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Listen</span>
          </button>

          <button
            type="button"
            onClick={(e) => onOpenPdf(doc, e)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors text-xs font-medium cursor-pointer whitespace-nowrap"
            title="Controlled store binder copy"
          >
            <Lock className="w-3 h-3 text-slate-500 dark:text-slate-400" />
            <span>Store Copy</span>
          </button>
        </div>
      </div>
    </article>
  );
};
