import React from 'react';
import { FoodSafetyDoc } from '../types/foodSafety';
import { Bookmark, FileText, Headphones, ChevronRight, CheckCircle2, AlertTriangle, ShieldCheck, Lock } from 'lucide-react';

interface DocumentCardProps {
  doc: FoodSafetyDoc;
  onSelect: (doc: FoodSafetyDoc) => void;
  isBookmarked: boolean;
  onToggleBookmark: (id: string, e: React.MouseEvent) => void;
  isRead: boolean;
  onQuickTTS: (doc: FoodSafetyDoc, e: React.MouseEvent) => void;
  onOpenPdf: (doc: FoodSafetyDoc, e: React.MouseEvent) => void;
}

export const DocumentCard: React.FC<DocumentCardProps> = ({
  doc,
  onSelect,
  isBookmarked,
  onToggleBookmark,
  isRead,
  onQuickTTS,
  onOpenPdf,
}) => {
  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'Station Checklists':
        return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/50';
      case 'Temperature & Cold Chain':
        return 'bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-950/70 dark:text-cyan-300 dark:border-cyan-800/50';
      case 'Allergens & Health':
        return 'bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950/70 dark:text-purple-300 dark:border-purple-800/50';
      case 'Sanitation & Pest':
        return 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800/50';
      case 'Receiving & Storage':
        return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800/50';
      case 'Uniform & Visitor':
        return 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-800/50';
      case 'Operations & Maintenance':
        return 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800/50';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
    }
  };

  return (
    <div
      onClick={() => onSelect(doc)}
      className="group relative bg-white hover:bg-slate-50/70 dark:bg-slate-900/80 dark:hover:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-red-400 dark:hover:border-red-500/50 rounded-2xl p-4 transition-all duration-200 cursor-pointer shadow-sm hover:shadow-lg dark:shadow-md dark:hover:shadow-xl dark:hover:shadow-red-950/20 active:scale-[0.99]"
    >
      {/* Top Header Line */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-red-50 text-red-700 border border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800/60 shadow-sm">
            {doc.code}
          </span>
          {doc.type === 'checklist' && (
            <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-500 text-slate-950 shadow-sm">
              Station Checklist
            </span>
          )}
          <span
            className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${getCategoryColor(
              doc.category
            )}`}
          >
            {doc.category}
          </span>
          <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
            Rev {doc.revision}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {/* Read status */}
          {isRead && (
            <span
              title="Acknowledged by staff"
              className="flex items-center gap-0.5 text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-200 dark:border-emerald-800/50"
            >
              <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
              <span>Read</span>
            </span>
          )}

          {/* Bookmark Button */}
          <button
            onClick={(e) => onToggleBookmark(doc.id, e)}
            className={`p-1.5 rounded-lg transition-colors ${
              isBookmarked
                ? 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/40'
                : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title={isBookmarked ? 'Remove bookmark' : 'Bookmark for shift'}
          >
            <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-amber-500 dark:fill-amber-400' : ''}`} />
          </button>
        </div>
      </div>

      {/* Title */}
      <h3 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-red-700 dark:group-hover:text-red-300 transition-colors line-clamp-1 mb-1.5 flex items-center justify-between">
        <span>{doc.title}</span>
        <ChevronRight className="w-4 h-4 text-slate-400 dark:text-slate-500 group-hover:text-red-600 dark:group-hover:text-red-400 group-hover:translate-x-0.5 transition-all flex-shrink-0" />
      </h3>

      {/* Summary Snippet */}
      <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed mb-3">
        {doc.summary}
      </p>

      {/* Quick Rule Callout if available */}
      {doc.quickRules && doc.quickRules.length > 0 && (
        <div className="mb-3 p-2 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800/80 flex items-start gap-2">
          <AlertTriangle
            className={`w-3.5 h-3.5 mt-0.5 flex-shrink-0 ${
              doc.quickRules[0].type === 'critical'
                ? 'text-red-600 dark:text-red-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          />
          <div className="text-[11px] leading-tight">
            <span className="font-semibold text-slate-800 dark:text-slate-300 mr-1">
              {doc.quickRules[0].title}:
            </span>
            <span className="text-slate-600 dark:text-slate-400">{doc.quickRules[0].rule}</span>
          </div>
        </div>
      )}

      {/* Bottom Bar: Action Shortcuts */}
      <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/60 text-xs">
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Effective: {doc.effectiveDate}
        </span>

        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          {/* Quick TTS Audio */}
          <button
            onClick={(e) => onQuickTTS(doc, e)}
            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 dark:hover:text-white transition-colors text-[11px] font-medium"
            title="Listen to policy with Gemini TTS"
          >
            <Headphones className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Listen</span>
          </button>

          {/* Quick Original Doc - Locked */}
          <button
            onClick={(e) => onOpenPdf(doc, e)}
            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 dark:bg-amber-950/40 dark:hover:bg-amber-900/60 dark:border-amber-800/50 dark:text-amber-300 transition-colors text-[11px] font-semibold active:scale-95 shadow-sm"
            title="Locked: Actual document viewing is via store documents"
          >
            <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
            <span>Original 🔒</span>
          </button>
        </div>
      </div>
    </div>
  );
};
