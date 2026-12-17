import React, { useState, useEffect, useMemo } from 'react';
import { FoodSafetyDoc, PortalUser } from '../types/foodSafety';
import {
  ShieldCheck,
  CheckCircle2,
  User,
  RefreshCw,
  GraduationCap,
  BookOpen,
  ClipboardCheck,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Check,
  XCircle,
  Layers,
  Clock,
} from 'lucide-react';
import { build50QuestionSopReviewQuiz, ReviewQuizQuestion } from '../data/reviewQuizBank';
import { saveReviewQuizCompletion } from '../services/authAndUploadService';

interface StaffQuizAuditProps {
  documents: FoodSafetyDoc[];
  readDocIds: string[];
  staffName: string;
  staffEmail?: string;
  setStaffName?: (name: string) => void;
  staffPosition: string;
  setStaffPosition?: (pos: string) => void;
  staffBranch: string;
  setStaffBranch?: (branch: string) => void;
  currentUser?: PortalUser | null;
  onOpenDoc: (doc: FoodSafetyDoc) => void;
  onOpenWelcomeModal?: () => void;
  isMasterAccount?: boolean;
  onOpenMasterHub?: () => void;
  onReviewQuizCompleted?: (updatedUser: PortalUser) => void;
}

interface StoredQuizDraft {
  questionIds: string[];
  answers: Record<number, number>;
  currentPage: number;
}

const QUESTIONS_PER_PAGE = 10;

export const StaffQuizAudit: React.FC<StaffQuizAuditProps> = ({
  documents,
  readDocIds,
  staffName,
  staffEmail: propStaffEmail,
  staffPosition,
  staffBranch,
  currentUser,
  onOpenDoc,
  isMasterAccount = false,
  onOpenMasterHub,
  onReviewQuizCompleted,
}) => {
  const cleanEmail = (
    propStaffEmail ||
    currentUser?.email ||
    `${(staffName || 'staff').trim().toLowerCase().replace(/[^a-z0-9]/g, '.')}@jiangnanhotpot.com`
  )
    .trim()
    .toLowerCase();

  const draftStorageKey = `ikqa_review_quiz_draft_v2_${cleanEmail}`;
  const completionStorageKey = `ikqa_review_quiz_done_v2_${cleanEmail}`;

  // Build deterministic lookup from documents
  const docById = useMemo(() => new Map(documents.map((d) => [d.id, d])), [documents]);

  // Initialize 50-question SOP review set (restoring saved draft question order if available)
  const [activeQuizQuestions, setActiveQuizQuestions] = useState<ReviewQuizQuestion[]>(() => {
    const freshSet = build50QuestionSopReviewQuiz(documents, true);
    try {
      const rawDraft = localStorage.getItem(draftStorageKey);
      if (rawDraft) {
        const parsed: StoredQuizDraft = JSON.parse(rawDraft);
        if (Array.isArray(parsed.questionIds) && parsed.questionIds.length === freshSet.length) {
          const allBuilt = build50QuestionSopReviewQuiz(documents, false);
          const byId = new Map(allBuilt.map((q) => [q.id, q]));
          const restored = parsed.questionIds
            .map((id) => byId.get(id))
            .filter((q): q is ReviewQuizQuestion => Boolean(q));
          if (restored.length >= 50) {
            return restored.slice(0, 50);
          }
        }
      }
    } catch {
      // ignore draft restore errors
    }
    return freshSet;
  });

  const [userAnswers, setUserAnswers] = useState<Record<number, number>>(() => {
    try {
      const rawDraft = localStorage.getItem(draftStorageKey);
      if (rawDraft) {
        const parsed: StoredQuizDraft = JSON.parse(rawDraft);
        if (parsed.answers && typeof parsed.answers === 'object') {
          return parsed.answers;
        }
      }
    } catch {
      // ignore
    }
    return {};
  });

  const [currentPage, setCurrentPage] = useState<number>(() => {
    try {
      const rawDraft = localStorage.getItem(draftStorageKey);
      if (rawDraft) {
        const parsed: StoredQuizDraft = JSON.parse(rawDraft);
        if (typeof parsed.currentPage === 'number' && parsed.currentPage >= 0) {
          return parsed.currentPage;
        }
      }
    } catch {
      // ignore
    }
    return 0;
  });

  const [showAllQuestions, setShowAllQuestions] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSavingCompletion, setIsSavingCompletion] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'incorrect' | 'correct'>('all');
  const [incompleteNotice, setIncompleteNotice] = useState<string | null>(null);

  const [localCompletion, setLocalCompletion] = useState<{
    status: 'not_started' | 'ready_for_head_office_exam';
    score: number;
    total: number;
    percentage: number;
    completedAt: string;
  } | null>(() => {
    try {
      const raw = localStorage.getItem(completionStorageKey);
      if (raw) {
        return JSON.parse(raw);
      }
    } catch {
      // ignore
    }
    return null;
  });

  // Persist draft answers while taking the 50-question review
  useEffect(() => {
    if (isSubmitted) return;
    try {
      const payload: StoredQuizDraft = {
        questionIds: activeQuizQuestions.map((q) => q.id),
        answers: userAnswers,
        currentPage,
      };
      localStorage.setItem(draftStorageKey, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }, [activeQuizQuestions, userAnswers, currentPage, isSubmitted, draftStorageKey]);

  const totalQuestions = activeQuizQuestions.length;
  const answeredCount = Object.keys(userAnswers).length;
  const remainingCount = Math.max(0, totalQuestions - answeredCount);
  const readPercentage =
    documents.length > 0 ? Math.round((readDocIds.length / documents.length) * 100) : 0;

  // Determine unique SOPs/documents represented in this 50-question set
  const distinctDocCodesCount = useMemo(() => {
    return new Set(activeQuizQuestions.map((q) => q.docCode)).size;
  }, [activeQuizQuestions]);

  // Calculate score for current submission
  const currentScore = useMemo(() => {
    let s = 0;
    activeQuizQuestions.forEach((q, idx) => {
      if (userAnswers[idx] === q.answerIndex) s++;
    });
    return s;
  }, [activeQuizQuestions, userAnswers]);

  const currentPercentage =
    totalQuestions > 0 ? Math.round((currentScore / totalQuestions) * 100) : 0;

  // Per-category breakdown after submission
  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, { category: string; correct: number; total: number }>();
    activeQuizQuestions.forEach((q, idx) => {
      const entry = map.get(q.category) || { category: q.category, correct: 0, total: 0 };
      entry.total += 1;
      if (userAnswers[idx] === q.answerIndex) entry.correct += 1;
      map.set(q.category, entry);
    });
    return Array.from(map.values()).sort((a, b) => a.category.localeCompare(b.category));
  }, [activeQuizQuestions, userAnswers]);

  // Account-level Head Office Certification Exam readiness state
  const isReadyForHeadOfficeExam =
    currentUser?.examReadinessStatus === 'ready_for_head_office_exam' ||
    localCompletion?.status === 'ready_for_head_office_exam' ||
    isSubmitted;

  const displayScore = isSubmitted
    ? currentScore
    : currentUser?.reviewQuizScore ?? localCompletion?.score ?? 0;
  const displayTotal = isSubmitted
    ? totalQuestions
    : currentUser?.reviewQuizTotal ?? localCompletion?.total ?? 50;
  const displayPercentage = isSubmitted
    ? currentPercentage
    : currentUser?.reviewQuizPercentage ?? localCompletion?.percentage ?? 0;
  const displayCompletedAt =
    (isSubmitted ? localCompletion?.completedAt : undefined) ||
    currentUser?.reviewQuizCompletedAt ||
    localCompletion?.completedAt ||
    '';

  const totalPages = Math.max(1, Math.ceil(totalQuestions / QUESTIONS_PER_PAGE));

  const visibleQuestionIndices = useMemo(() => {
    if (showAllQuestions || isSubmitted) {
      return activeQuizQuestions
        .map((_, idx) => idx)
        .filter((idx) => {
          if (!isSubmitted || reviewFilter === 'all') return true;
          const isRight = userAnswers[idx] === activeQuizQuestions[idx].answerIndex;
          return reviewFilter === 'correct' ? isRight : !isRight;
        });
    }
    const start = currentPage * QUESTIONS_PER_PAGE;
    const end = Math.min(totalQuestions, start + QUESTIONS_PER_PAGE);
    const list: number[] = [];
    for (let i = start; i < end; i++) list.push(i);
    return list;
  }, [
    showAllQuestions,
    isSubmitted,
    activeQuizQuestions,
    reviewFilter,
    userAnswers,
    currentPage,
    totalQuestions,
  ]);

  const scrollToQuestion = (idx: number) => {
    if (!showAllQuestions && !isSubmitted) {
      setCurrentPage(Math.floor(idx / QUESTIONS_PER_PAGE));
    }
    setTimeout(() => {
      const el = document.getElementById(`review-q-${idx}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);
  };

  const handleJumpNextUnanswered = () => {
    const firstMissing = activeQuizQuestions.findIndex((_, idx) => userAnswers[idx] === undefined);
    if (firstMissing >= 0) {
      scrollToQuestion(firstMissing);
    }
  };

  const handleSelectOption = (qIdx: number, optIdx: number) => {
    if (isSubmitted) return;
    setIncompleteNotice(null);
    setUserAnswers((prev) => ({
      ...prev,
      [qIdx]: optIdx,
    }));
  };

  const handleSubmitReviewQuiz = async () => {
    const firstMissing = activeQuizQuestions.findIndex((_, idx) => userAnswers[idx] === undefined);
    if (firstMissing >= 0) {
      setIncompleteNotice(
        `Please answer all 50 SOP questions to unlock Ready status (${remainingCount} remaining — jumped to Question #${firstMissing + 1}).`
      );
      scrollToQuestion(firstMissing);
      return;
    }

    setIncompleteNotice(null);
    setIsSavingCompletion(true);
    const completedAt = new Date().toISOString();

    const recordPayload = {
      status: 'ready_for_head_office_exam' as const,
      score: currentScore,
      total: totalQuestions,
      percentage: currentPercentage,
      completedAt,
    };

    try {
      localStorage.setItem(completionStorageKey, JSON.stringify(recordPayload));
      localStorage.removeItem(draftStorageKey);
    } catch {
      // ignore
    }
    setLocalCompletion(recordPayload);
    setIsSubmitted(true);
    setReviewFilter('all');

    try {
      const updatedUser = await saveReviewQuizCompletion({
        uid: currentUser?.uid,
        email: cleanEmail,
        displayName: staffName || currentUser?.displayName || 'Staff Member',
        position: staffPosition || currentUser?.position || 'Restaurant Staff',
        branch: staffBranch || currentUser?.branch || 'Jiangnan Hotpot - SM Mall of Asia',
        score: currentScore,
        totalQuestions,
        completedAt,
      });
      if (onReviewQuizCompleted) {
        onReviewQuizCompleted(updatedUser);
      }
    } catch {
      // local state already saved
    } finally {
      setIsSavingCompletion(false);
    }
  };

  const handleRetakeQuiz = () => {
    const freshSet = build50QuestionSopReviewQuiz(documents, true);
    setActiveQuizQuestions(freshSet);
    setUserAnswers({});
    setCurrentPage(0);
    setShowAllQuestions(false);
    setIsSubmitted(false);
    setReviewFilter('all');
    setIncompleteNotice(null);
    try {
      localStorage.removeItem(draftStorageKey);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6 pb-12 animate-fadeIn">
      {/* Formal Pre-Certification Assessment Header & Trainee Dossier */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-lg overflow-hidden bg-slate-950 border border-amber-600/50 p-1 flex items-center justify-center shrink-0">
              <img
                src="./assets/aistudio/JN_HOTPOT_LOGO_d76d212e.webp"
                alt="Jiangnan Hotpot Logo"
                className="w-full h-full object-contain rounded-sm"
              />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
                <span className="font-semibold text-red-700 dark:text-red-400">
                  Jiangnan Hotpot Academy
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">50 Questions · {distinctDocCodesCount} Controlled SOPs</span>
              </div>
              <h2 className="font-editorial text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                All-SOP Pre-Certification Review Quiz
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
                Comprehensive assessment covering all active SOPs, Food Safety Policies, Station Checklists, and RA 10611 standards. Complete all 50 questions to achieve{' '}
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                  Ready for Certification Exam from Head Office
                </span>{' '}
                status.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {isMasterAccount && onOpenMasterHub && (
              <button
                type="button"
                onClick={onOpenMasterHub}
                className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 font-semibold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Staff Readiness Roster</span>
              </button>
            )}
          </div>
        </div>

        {/* Structured Trainee Dossier Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs">
          <div className="py-2 sm:py-0 sm:pr-4">
            <span className="text-slate-500 dark:text-slate-400 block">
              Trainee Name
            </span>
            <span className="text-sm font-semibold text-slate-900 dark:text-white truncate block mt-0.5">
              {staffName || 'Staff Member'}
            </span>
          </div>
          <div className="py-2 sm:py-0 sm:px-4">
            <span className="text-slate-500 dark:text-slate-400 block">
              Position / Designation
            </span>
            <span className="text-sm font-semibold text-slate-900 dark:text-white truncate block mt-0.5">
              {staffPosition || 'Restaurant Staff'}
            </span>
          </div>
          <div className="py-2 sm:py-0 sm:pl-4">
            <span className="text-slate-500 dark:text-slate-400 block">
              Assigned Branch
            </span>
            <span className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate block mt-0.5">
              {staffBranch || 'Jiangnan Hotpot'}
            </span>
          </div>
        </div>

        {/* Readiness Status Banner */}
        {isReadyForHeadOfficeExam ? (
          <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-500/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-400/50 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="space-y-1">
                <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Head Office Exam Eligibility Confirmed
                </div>
                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                  Status: Ready for Certification Exam from Head Office
                </h3>
                <p className="text-xs text-emerald-800 dark:text-emerald-200/90 tabular-nums">
                  Review Quiz Completed: <strong className="text-slate-900 dark:text-white">{displayScore}/{displayTotal}</strong> ({displayPercentage}%)
                  {displayCompletedAt && (
                    <>
                      <span className="mx-1.5 text-emerald-600 dark:text-emerald-500">·</span>
                      <span>
                        Completed{' '}
                        {new Date(displayCompletedAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </span>
                    </>
                  )}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRetakeQuiz}
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-100/70 dark:bg-slate-900 dark:hover:bg-slate-800 border border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Practice Another 50-Q Shuffle</span>
            </button>
          </div>
        ) : (
          <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
                  Status: Review Quiz Pending ({answeredCount} / {totalQuestions} answered)
                </div>
                <p className="text-[11px] text-amber-800 dark:text-amber-300/80 mt-0.5">
                  Answer and submit all 50 multi-SOP questions below to update your portal status to{' '}
                  <strong className="text-slate-900 dark:text-white">Ready for Certification Exam from Head Office</strong>.
                </p>
              </div>
            </div>
            {remainingCount > 0 && remainingCount < totalQuestions && (
              <button
                type="button"
                onClick={handleJumpNextUnanswered}
                className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>Resume Question</span>
              </button>
            )}
          </div>
        )}

        {/* Policy Reading Progress */}
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80">
          <div className="flex justify-between text-xs text-slate-700 dark:text-slate-300 mb-1.5">
            <span>SOP &amp; Policy Library Study Progress</span>
            <span className="font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">
              {readDocIds.length} / {documents.length} Docs Reviewed ({readPercentage}%)
            </span>
          </div>
          <div className="w-full bg-slate-100 dark:bg-slate-950 rounded-full h-2 border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div
              className="bg-gradient-to-r from-red-600 via-amber-500 to-emerald-500 h-2 rounded-full transition-all duration-500"
              style={{ width: `${readPercentage}%` }}
            />
          </div>
        </div>
      </div>

      {/* Main 50-Question Review Quiz Section */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>50-Question Multi-SOP Review Assessment</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {totalQuestions} Questions · {distinctDocCodesCount} Distinct SOPs &amp; Policies ·{' '}
              {answeredCount}/{totalQuestions} Answered
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {!isSubmitted && (
              <button
                type="button"
                onClick={() => setShowAllQuestions((v) => !v)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-950 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Layers className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>{showAllQuestions ? 'Paginate (10 / Page)' : 'Show All 50'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleRetakeQuiz}
              className="text-xs px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 border border-slate-200 dark:border-transparent"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>New 50-Q Shuffle</span>
            </button>
          </div>
        </div>

        {/* Submission Result Summary & Category Breakdown */}
        {isSubmitted && (
          <div className="space-y-4 p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-500/60">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <ClipboardCheck className="w-8 h-8 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="text-[11px] font-mono font-bold uppercase text-emerald-700 dark:text-emerald-400 block">
                    50-Question Review Complete
                  </span>
                  <h4 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                    Ready for Certification Exam from Head Office
                  </h4>
                  <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5 tabular-nums">
                    Score: <strong className="text-emerald-700 dark:text-emerald-300">{currentScore} / {totalQuestions}</strong> ({currentPercentage}%) across all {distinctDocCodesCount} SOPs &amp; Policies.
                    {isSavingCompletion && ' Saving status to cloud...'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {(
                  [
                    { id: 'all', label: `All (${totalQuestions})` },
                    {
                      id: 'incorrect',
                      label: `Review Missed (${totalQuestions - currentScore})`,
                    },
                    { id: 'correct', label: `Correct (${currentScore})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setReviewFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                      reviewFilter === tab.id
                        ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                        : 'bg-white text-slate-700 border border-slate-300 hover:text-slate-900 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Category Mastery Breakdown */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 pt-2 border-t border-emerald-200 dark:border-emerald-800/40">
              {categoryBreakdown.map((item) => {
                const pct = Math.round((item.correct / item.total) * 100);
                return (
                  <div
                    key={item.category}
                    className="p-2.5 rounded-xl bg-white dark:bg-slate-950/90 border border-emerald-200 dark:border-slate-800 text-xs"
                  >
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate" title={item.category}>
                      {item.category}
                    </div>
                    <div className="flex items-baseline justify-between mt-1 tabular-nums">
                      <span className="font-mono font-black text-slate-900 dark:text-white">
                        {item.correct}/{item.total}
                      </span>
                      <span
                        className={`text-[11px] font-bold ${
                          pct >= 80
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : pct >= 60
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {pct}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Compact 1-50 Question Navigator */}
        {!isSubmitted && (
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                Question Map (1–{totalQuestions})
              </span>
              <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded bg-emerald-500 inline-block" />
                  Answered ({answeredCount})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 inline-block" />
                  Unanswered ({remainingCount})
                </span>
              </div>
            </div>

            <div className="grid grid-cols-10 sm:grid-cols-10 md:grid-cols-[repeat(25,minmax(0,1fr))] gap-1">
              {activeQuizQuestions.map((_, idx) => {
                const isAns = userAnswers[idx] !== undefined;
                const isInPage =
                  showAllQuestions ||
                  (idx >= currentPage * QUESTIONS_PER_PAGE &&
                    idx < (currentPage + 1) * QUESTIONS_PER_PAGE);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => scrollToQuestion(idx)}
                    title={`Question ${idx + 1}: ${activeQuizQuestions[idx].docCode}`}
                    className={`h-7 rounded-md text-[10px] font-mono font-bold tabular-nums transition-colors cursor-pointer ${
                      isAns
                        ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                        : isInPage
                        ? 'bg-amber-100 text-amber-800 border border-amber-400 hover:bg-amber-200 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-500/60 dark:hover:bg-amber-500/30'
                        : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-400 hover:text-slate-900 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-800 dark:hover:border-slate-600 dark:hover:text-white'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Incomplete Warning Notice */}
        {incompleteNotice && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-500/60 text-xs font-bold text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
            <span>{incompleteNotice}</span>
            <button
              type="button"
              onClick={handleJumpNextUnanswered}
              className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-black cursor-pointer whitespace-nowrap shrink-0"
            >
              Jump to Next
            </button>
          </div>
        )}

        {/* Paginated or Full Question Cards */}
        <div className="space-y-4">
          {visibleQuestionIndices.length === 0 ? (
            <div className="p-6 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
              No questions match this review filter.
            </div>
          ) : (
            visibleQuestionIndices.map((qIdx) => {
              const q = activeQuizQuestions[qIdx];
              const selected = userAnswers[qIdx];
              const isCorrect = selected === q.answerIndex;
              const sourceDoc = docById.get(q.docId);

              return (
                <div
                  key={q.id}
                  id={`review-q-${qIdx}`}
                  className={`p-4 rounded-xl border transition-colors ${
                    isSubmitted
                      ? isCorrect
                        ? 'bg-emerald-50/70 border-emerald-300 dark:bg-emerald-950/20 dark:border-emerald-700/50'
                        : 'bg-red-50/70 border-red-300 dark:bg-red-950/20 dark:border-red-700/50'
                      : selected !== undefined
                      ? 'bg-slate-50 border-slate-300 dark:bg-slate-950 dark:border-slate-700'
                      : 'bg-slate-50 border-slate-200 dark:bg-slate-950 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-2.5 flex-wrap">
                    <div className="text-[11px] font-mono text-amber-700 dark:text-amber-400 font-bold tabular-nums">
                      <span>Q{qIdx + 1} / {totalQuestions}</span>
                      <span className="text-slate-400 dark:text-slate-600 mx-1.5">·</span>
                      <span>{q.docCode}</span>
                      <span className="text-slate-400 dark:text-slate-600 mx-1.5">·</span>
                      <span className="text-slate-500 dark:text-slate-400 font-sans font-medium">{q.category}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      {sourceDoc && (
                        <button
                          type="button"
                          onClick={() => onOpenDoc(sourceDoc)}
                          className="text-[11px] font-bold text-slate-600 hover:text-amber-700 dark:text-slate-300 dark:hover:text-amber-300 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <BookOpen className="w-3 h-3" />
                          <span>Study {q.docCode}</span>
                        </button>
                      )}
                      {isSubmitted && (
                        <span
                          className={`text-[11px] font-bold flex items-center gap-1 ${
                            isCorrect ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {isCorrect ? (
                            <>
                              <Check className="w-3.5 h-3.5" /> Correct
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3.5 h-3.5" /> Needs Review
                            </>
                          )}
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white mb-3 leading-relaxed">
                    {q.question}
                  </p>

                  <div className="space-y-1.5">
                    {q.options.map((opt, oIdx) => {
                      const isThisSelected = selected === oIdx;
                      const isThisAnswer = q.answerIndex === oIdx;

                      let btnStyle =
                        'bg-white border-slate-200 text-slate-700 hover:border-slate-400 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-300 dark:hover:border-slate-600';
                      if (isSubmitted) {
                        if (isThisAnswer) {
                          btnStyle =
                            'bg-emerald-50 border-emerald-500 text-emerald-900 font-semibold dark:bg-emerald-950/70 dark:border-emerald-500 dark:text-emerald-200';
                        } else if (isThisSelected && !isThisAnswer) {
                          btnStyle = 'bg-red-50 border-red-500 text-red-900 dark:bg-red-950/70 dark:border-red-500 dark:text-red-200';
                        } else {
                          btnStyle = 'bg-slate-100/70 border-slate-200 text-slate-400 dark:bg-slate-900/50 dark:border-slate-800/60 dark:text-slate-500';
                        }
                      } else if (isThisSelected) {
                        btnStyle = 'bg-red-50 border-red-500 text-red-950 font-semibold dark:bg-red-950/60 dark:border-red-500 dark:text-white';
                      }

                      return (
                        <button
                          key={oIdx}
                          type="button"
                          disabled={isSubmitted}
                          onClick={() => handleSelectOption(qIdx, oIdx)}
                          className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs transition-all cursor-pointer flex items-center justify-between gap-2 ${btnStyle}`}
                        >
                          <span>
                            <span className="font-mono font-bold mr-2 opacity-75">
                              {String.fromCharCode(65 + oIdx)}.
                            </span>
                            {opt}
                          </span>
                          {isSubmitted && isThisAnswer && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {isSubmitted && (
                    <div className="mt-3 p-2.5 rounded-lg bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                      <strong className="text-amber-700 dark:text-amber-400">SOP Standard ({q.docCode}): </strong>
                      {q.explanation}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Pagination & Submit Footer */}
        {!isSubmitted && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
            {!showAllQuestions && totalPages > 1 && (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={currentPage === 0}
                  onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-950 dark:hover:bg-slate-800 disabled:opacity-40 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Previous 10</span>
                </button>

                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  Page {currentPage + 1} of {totalPages} (Questions {currentPage * 10 + 1}–
                  {Math.min(totalQuestions, (currentPage + 1) * 10)})
                </span>

                <button
                  type="button"
                  disabled={currentPage >= totalPages - 1}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages - 1, p + 1))}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-950 dark:hover:bg-slate-800 disabled:opacity-40 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Next 10</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={isSavingCompletion}
              onClick={handleSubmitReviewQuiz}
              className={`w-full py-3.5 rounded-xl font-black text-sm shadow-lg transition-all cursor-pointer flex items-center justify-center gap-2 ${
                remainingCount === 0
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950'
                  : 'bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {remainingCount === 0
                  ? 'Complete 50-Question Review & Mark Ready for Head Office Exam'
                  : `Complete Remaining ${remainingCount} Questions to Unlock Ready Status (${answeredCount}/${totalQuestions})`}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
