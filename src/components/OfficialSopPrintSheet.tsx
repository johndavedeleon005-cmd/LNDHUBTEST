import React, { useMemo } from 'react';
import { FoodSafetyDoc, SopAcknowledgmentRecord } from '../types/foodSafety';
import { Printer, X, FileText, ClipboardCheck, CheckSquare, Shield } from 'lucide-react';
import { formatAckTimestamp } from '../utils/sopDataEngine';

interface OfficialSopPrintSheetProps {
  doc: FoodSafetyDoc;
  staffName: string;
  staffPosition: string;
  staffBranch: string;
  isRead: boolean;
  ackStatus?: 'current' | 'outdated' | 'unread';
  ackRecord?: SopAcknowledgmentRecord;
  mode?: 'full' | 'compact';
  showWatermark?: boolean;
  isPrintOutput?: boolean;
}

const WATERMARK_ROWS = [0, 1, 2, 3];

const ConfidentialWatermarkLayer: React.FC<{ isPrintOutput?: boolean }> = ({
  isPrintOutput = false,
}) => (
  <div
    aria-hidden="true"
    className={
      isPrintOutput
        ? 'print-watermark-fixed pointer-events-none select-none overflow-hidden'
        : 'pointer-events-none select-none absolute inset-0 z-20 overflow-hidden flex flex-col justify-around py-8'
    }
  >
    {WATERMARK_ROWS.map((rowIdx) => (
      <div
        key={rowIdx}
        className="flex items-center justify-around -rotate-[30deg] whitespace-nowrap my-6"
      >
        <span className="text-xl sm:text-2xl font-black tracking-[0.22em] uppercase text-red-900/[0.085]">
          CONFIDENTIAL - INTERNAL USE ONLY
        </span>
      </div>
    ))}
  </div>
);

export const OfficialSopPrintSheet: React.FC<OfficialSopPrintSheetProps> = ({
  doc,
  staffName,
  staffPosition,
  staffBranch,
  isRead,
  ackStatus,
  ackRecord,
  mode = 'full',
  showWatermark = true,
  isPrintOutput = false,
}) => {
  const effectiveAckStatus = ackStatus ?? (isRead ? 'current' : 'unread');
  const isChecklist = doc.type === 'checklist';
  const printedTimestamp = useMemo(
    () =>
      new Date().toLocaleString('en-PH', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
    []
  );

  const typeLabel =
    doc.type === 'sop'
      ? 'STANDARD OPERATING PROCEDURE'
      : doc.type === 'policy'
      ? 'OFFICIAL CORPORATE POLICY'
      : doc.type === 'checklist'
      ? 'OFFICIAL STATION CHECKLIST'
      : 'REGULATORY COMPLIANCE GUIDE';

  return (
    <article className="relative bg-white text-slate-900 font-sans leading-normal w-full">
      {showWatermark && <ConfidentialWatermarkLayer isPrintOutput={isPrintOutput} />}
      <div className="relative z-10">
      {/* Official Corporate Letterhead */}
      <header className="border-b-2 border-slate-900 pb-3 mb-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/JN_HOTPOT_LOGO_d76d212e.webp"
              alt="Jiangnan Hotpot Logo"
              className="w-12 h-12 object-contain rounded-lg border border-slate-300 bg-white p-0.5 shrink-0"
            />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-red-800">
                Imperial Kitchen Group Inc. · Learning &amp; Development / QA
              </p>
              <h1 className="text-lg font-black text-slate-950 tracking-tight leading-tight">
                Jiangnan Hotpot — Official Compliance Summary Sheet
              </h1>
              <p className="text-[11px] font-semibold text-slate-600 mt-0.5">
                {typeLabel} · Controlled Internal Staff Reference
              </p>
            </div>
          </div>

          <div className="text-right shrink-0 border border-slate-900 rounded px-2.5 py-1.5 bg-slate-50">
            <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
              Document Code
            </div>
            <div className="font-mono text-sm font-black text-red-900">
              {doc.code}
            </div>
            <div className="text-[10px] font-semibold text-slate-700">
              Rev {doc.revision} · Active
            </div>
          </div>
        </div>

        {/* Controlled Metadata Table */}
        <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 border border-slate-300 text-[11px] divide-y sm:divide-y-0 sm:divide-x divide-slate-300 bg-slate-50/70">
          <div className="p-2">
            <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-500">
              Department / Category
            </span>
            <span className="font-bold text-slate-900">{doc.category}</span>
          </div>
          <div className="p-2">
            <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-500">
              Effective Date
            </span>
            <span className="font-bold text-slate-900">{doc.effectiveDate}</span>
          </div>
          <div className="p-2">
            <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-500">
              Classification
            </span>
            <span className="font-bold text-red-800">Internal Staff Only</span>
          </div>
          <div className="p-2">
            <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-500">
              Printed Branch
            </span>
            <span className="font-bold text-slate-900">{staffBranch}</span>
          </div>
        </div>
      </header>

      {/* Document Title & Executive Summary */}
      <section className="mb-4 print-avoid-break">
        <h2 className="text-base font-black text-slate-950 tracking-tight mb-1.5">
          {doc.code}: {doc.title}
        </h2>
        <div className="border-l-4 border-red-800 bg-slate-50 px-3 py-2 text-xs text-slate-800 leading-relaxed">
          <span className="font-bold uppercase text-[10px] tracking-wider text-red-900 block mb-0.5">
            Executive Summary
          </span>
          {doc.summary}
        </div>
      </section>

      {/* Immediate Floor Compliance Rules */}
      {doc.quickRules && doc.quickRules.length > 0 && (
        <section className="mb-4 print-avoid-break">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 mb-2">
            Immediate Floor Compliance Rules
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {doc.quickRules.map((rule, idx) => (
              <div
                key={idx}
                className={`border rounded p-2.5 text-xs ${
                  rule.type === 'critical'
                    ? 'border-red-400 bg-red-50/50'
                    : rule.type === 'warning'
                    ? 'border-amber-400 bg-amber-50/50'
                    : 'border-slate-300 bg-slate-50'
                }`}
              >
                <div className="font-bold text-slate-950 flex items-center justify-between gap-2 mb-0.5">
                  <span>{rule.title}</span>
                  <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded border border-slate-300 bg-white text-slate-700">
                    {rule.type}
                  </span>
                </div>
                <p className="text-[11px] text-slate-800 leading-snug">{rule.rule}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Key Compliance Takeaways / Printable Checklist Items */}
      {doc.keyTakeaways && doc.keyTakeaways.length > 0 && (
        <section className="mb-4 print-avoid-break">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 mb-2">
            {isChecklist
              ? 'Mandatory Station Verification Checklist'
              : 'Key Compliance Takeaways for Staff'}
          </h3>
          <ol className="space-y-1.5 text-xs text-slate-800">
            {doc.keyTakeaways.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2 leading-snug">
                {isChecklist ? (
                  <span
                    className="inline-block w-3.5 h-3.5 mt-0.5 border border-slate-700 rounded-[2px] shrink-0"
                    aria-hidden="true"
                  />
                ) : (
                  <span className="font-mono font-bold text-slate-700 shrink-0 w-5">
                    {idx + 1}.
                  </span>
                )}
                <span>{item}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* Reference Tables */}
      {doc.tables && doc.tables.length > 0 && (
        <section className="mb-4 space-y-3">
          {doc.tables.map((table, tIdx) => (
            <div key={tIdx} className="print-avoid-break">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 mb-2">
                {table.title}
              </h3>
              <table className="w-full text-left text-[11px] border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-100 text-slate-900 font-bold">
                    {table.headers.map((header, hIdx) => (
                      <th key={hIdx} className="border border-slate-300 px-2 py-1.5">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="odd:bg-white even:bg-slate-50/50">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="border border-slate-300 px-2 py-1.5 align-top">
                          {typeof cell === 'string' ? (
                            cell
                          ) : (
                            <span className="font-bold text-slate-900">{cell.text}</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </section>
      )}

      {/* Full Standard Procedures / Policy Sections */}
      {mode === 'full' && doc.sections && doc.sections.length > 0 && (
        <section className="mb-4 space-y-3">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1">
            {isChecklist ? 'Station Procedures & Audit Criteria' : 'Detailed Policy & Procedure Sections'}
          </h3>
          {doc.sections.map((section, sIdx) => (
            <div
              key={section.id || sIdx}
              className="border border-slate-200 rounded p-3 print-avoid-break"
            >
              <h4 className="text-xs font-extrabold text-slate-950 mb-1">
                {section.title || section.heading}
              </h4>
              {section.content && (
                <p className="text-[11px] text-slate-800 leading-relaxed whitespace-pre-line">
                  {section.content}
                </p>
              )}
              {section.bulletPoints && section.bulletPoints.length > 0 && (
                <ul className="mt-2 space-y-1 text-[11px] text-slate-800">
                  {section.bulletPoints.map((pt, pIdx) => (
                    <li key={pIdx} className="flex items-start gap-2 leading-snug">
                      {isChecklist ? (
                        <span
                          className="inline-block w-3 h-3 mt-0.5 border border-slate-600 rounded-[2px] shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <span className="font-bold text-red-800 shrink-0">•</span>
                      )}
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              )}
              {section.items && section.items.length > 0 && (
                <ul className="mt-2 space-y-1 text-[11px] text-slate-800">
                  {section.items.map((pt, pIdx) => (
                    <li key={pIdx} className="flex items-start gap-2 leading-snug">
                      <span
                        className="inline-block w-3 h-3 mt-0.5 border border-slate-600 rounded-[2px] shrink-0"
                        aria-hidden="true"
                      />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              )}
              {section.subsections && section.subsections.length > 0 && (
                <div className="mt-2 space-y-2 pl-3 border-l-2 border-slate-200">
                  {section.subsections.map((sub, subIdx) => (
                    <div key={sub.id || subIdx}>
                      <h5 className="text-[11px] font-bold text-slate-900">{sub.title}</h5>
                      <p className="text-[11px] text-slate-700 leading-snug whitespace-pre-line">
                        {sub.content}
                      </p>
                      {sub.bulletPoints && sub.bulletPoints.length > 0 && (
                        <ul className="mt-1 space-y-0.5 text-[11px] text-slate-700">
                          {sub.bulletPoints.map((b, bIdx) => (
                            <li key={bIdx} className="flex items-start gap-1.5">
                              <span className="font-bold text-red-800">–</span>
                              <span>{b}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Document Signatories & Revision Control */}
      <section className="mb-4 print-avoid-break">
        <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 border-b border-slate-300 pb-1 mb-2">
          Document Control &amp; Authorized Signatories
        </h3>
        <div className="grid grid-cols-3 border border-slate-300 divide-x divide-slate-300 text-[11px]">
          <div className="p-2">
            <span className="block text-[9px] font-bold uppercase text-slate-500 mb-0.5">
              Prepared By
            </span>
            <span className="font-bold text-slate-900">{doc.signatories.preparedBy}</span>
          </div>
          <div className="p-2">
            <span className="block text-[9px] font-bold uppercase text-slate-500 mb-0.5">
              Reviewed By
            </span>
            <span className="text-slate-800">
              {doc.signatories.reviewedBy.join('; ')}
            </span>
          </div>
          <div className="p-2">
            <span className="block text-[9px] font-bold uppercase text-slate-500 mb-0.5">
              Approved By
            </span>
            <span className="font-bold text-slate-900">{doc.signatories.approvedBy}</span>
          </div>
        </div>

        {mode === 'full' && doc.changeHistory && doc.changeHistory.length > 0 && (
          <table className="w-full text-left text-[10px] border-collapse border border-slate-300 mt-2">
            <thead>
              <tr className="bg-slate-100 text-slate-800 font-bold">
                <th className="border border-slate-300 px-2 py-1 w-12">Rev</th>
                <th className="border border-slate-300 px-2 py-1 w-24">Date</th>
                <th className="border border-slate-300 px-2 py-1 w-44">Author</th>
                <th className="border border-slate-300 px-2 py-1">Purpose of Revision</th>
              </tr>
            </thead>
            <tbody>
              {doc.changeHistory.map((ch, idx) => (
                <tr key={idx}>
                  <td className="border border-slate-300 px-2 py-1 font-mono font-bold">
                    {ch.rev}
                  </td>
                  <td className="border border-slate-300 px-2 py-1 whitespace-nowrap">
                    {ch.date}
                  </td>
                  <td className="border border-slate-300 px-2 py-1">{ch.author}</td>
                  <td className="border border-slate-300 px-2 py-1">{ch.purpose}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Staff Compliance Verification & Sign-Off Block */}
      <footer className="border-t-2 border-slate-900 pt-3 mt-4 print-avoid-break">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[11px]">
          <div className="space-y-1">
            <div className="text-[10px] font-black uppercase tracking-wider text-slate-700">
              Staff Acknowledgment Record
            </div>
            <div>
              <span className="text-slate-500">Personnel:</span>{' '}
              <strong className="text-slate-950">{staffName}</strong> ({staffPosition})
            </div>
            <div>
              <span className="text-slate-500">Branch:</span>{' '}
              <strong className="text-slate-900">{staffBranch}</strong>
            </div>
            <div>
              <span className="text-slate-500">Digital Status:</span>{' '}
              <strong className="text-slate-900">
                {effectiveAckStatus === 'current'
                  ? `Signed Rev ${ackRecord?.revision ?? doc.revision}${
                      ackRecord?.acknowledgedAt
                        ? ` (${formatAckTimestamp(ackRecord.acknowledgedAt)})`
                        : ''
                    }`
                  : effectiveAckStatus === 'outdated'
                  ? `Re-sign Required (Prev Rev ${ackRecord?.revision ?? '?'})`
                  : 'Pending Portal Sign-Off'}
              </strong>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <div>
              <div className="border-b border-slate-700 h-7" />
              <span className="text-[9px] uppercase font-bold text-slate-500 block mt-1">
                Staff Signature &amp; Date
              </span>
            </div>
            <div>
              <div className="border-b border-slate-700 h-7" />
              <span className="text-[9px] uppercase font-bold text-slate-500 block mt-1">
                QA / Shift Lead Verification
              </span>
            </div>
          </div>
        </div>

        <div className="mt-3 pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[9px] text-slate-500">
          <span>
            CONFIDENTIAL — Imperial Kitchen Group Inc. (Jiangnan Hotpot). For internal branch training &amp; QA posting only.
          </span>
          <span className="font-mono">
            {doc.code} (Rev {doc.revision}) · Printed {printedTimestamp}
          </span>
        </div>
      </footer>
      </div>
    </article>
  );
};

interface OfficialSopPrintPreviewModalProps {
  isOpen: boolean;
  doc: FoodSafetyDoc;
  staffName: string;
  staffPosition: string;
  staffBranch: string;
  isRead: boolean;
  ackStatus?: 'current' | 'outdated' | 'unread';
  ackRecord?: SopAcknowledgmentRecord;
  printMode: 'full' | 'compact';
  onChangePrintMode: (mode: 'full' | 'compact') => void;
  showWatermark: boolean;
  onToggleWatermark: () => void;
  onClose: () => void;
  onTriggerPrint: () => void;
}

export const OfficialSopPrintPreviewModal: React.FC<OfficialSopPrintPreviewModalProps> = ({
  isOpen,
  doc,
  staffName,
  staffPosition,
  staffBranch,
  isRead,
  ackStatus,
  ackRecord,
  printMode,
  onChangePrintMode,
  showWatermark,
  onToggleWatermark,
  onClose,
  onTriggerPrint,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`Print preview for ${doc.code} ${doc.title}`}
    >
      <div className="bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Preview Modal Action Bar */}
        <div className="px-4 py-3 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800/60 flex items-center justify-center shrink-0">
              <Printer className="w-4 h-4 text-red-700 dark:text-red-400" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-black text-slate-900 dark:text-white truncate">
                Print Official SOP Summary Sheet
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {doc.code} · Rev {doc.revision} · Printer-friendly clean sheet
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Sheet Format Toggle */}
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
              <button
                type="button"
                onClick={() => onChangePrintMode('full')}
                className={`px-2.5 py-1 rounded-md font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                  printMode === 'full'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Full SOP</span>
              </button>
              <button
                type="button"
                onClick={() => onChangePrintMode('compact')}
                className={`px-2.5 py-1 rounded-md font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                  printMode === 'compact'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {doc.type === 'checklist' ? (
                  <CheckSquare className="w-3.5 h-3.5" />
                ) : (
                  <ClipboardCheck className="w-3.5 h-3.5" />
                )}
                <span>Floor Summary</span>
              </button>
            </div>

            {/* Confidential Watermark Toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={showWatermark}
              onClick={onToggleWatermark}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                showWatermark
                  ? 'bg-red-50 border-red-300 text-red-800 dark:bg-red-950/60 dark:border-red-700/70 dark:text-red-300'
                  : 'bg-slate-100 border-slate-200 text-slate-600 hover:text-slate-900 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400 dark:hover:text-white'
              }`}
              title="Toggle 'CONFIDENTIAL - INTERNAL USE ONLY' diagonal watermark on printed pages"
            >
              <Shield className="w-3.5 h-3.5 shrink-0" />
              <span>Watermark: {showWatermark ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              onClick={onTriggerPrint}
              className="px-4 py-2 rounded-xl bg-red-700 hover:bg-red-600 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm active:scale-95 transition-all cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save as PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
              aria-label="Close print preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Paper Sheet Preview Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-200/70 dark:bg-slate-950/70">
          <div className="bg-white rounded-lg shadow-xl border border-slate-300 max-w-[800px] mx-auto p-6 sm:p-8 overflow-hidden">
            <OfficialSopPrintSheet
              doc={doc}
              staffName={staffName}
              staffPosition={staffPosition}
              staffBranch={staffBranch}
              isRead={isRead}
              ackStatus={ackStatus}
              ackRecord={ackRecord}
              mode={printMode}
              showWatermark={showWatermark}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
