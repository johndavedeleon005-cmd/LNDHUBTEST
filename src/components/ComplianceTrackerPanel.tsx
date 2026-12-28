import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  Download,
  RefreshCw,
  Search,
  Building2,
  FileCheck2,
  X,
  FileText,
  Filter,
  RotateCcw,
} from 'lucide-react';
import {
  ComplianceStaffSummary,
  DepartmentCategory,
  DocumentType,
  FoodSafetyDoc,
} from '../types/foodSafety';
import { fetchComplianceOverview } from '../services/authAndUploadService';
import {
  exportBranchComplianceMatrixCsv,
  formatAckTimestamp,
  getSopAckStatus,
} from '../utils/sopDataEngine';

interface ComplianceTrackerPanelProps {
  documents: FoodSafetyDoc[];
  branches: string[];
  onOpenDoc: (doc: FoodSafetyDoc) => void;
}

export const ComplianceTrackerPanel: React.FC<ComplianceTrackerPanelProps> = ({
  documents,
  branches,
  onOpenDoc,
}) => {
  const [records, setRecords] = useState<ComplianceStaffSummary[]>([]);
  const [generatedAt, setGeneratedAt] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedBranch, setSelectedBranch] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [docTypeFilter, setDocTypeFilter] = useState<'all' | DocumentType>('all');
  const [docCategoryFilter, setDocCategoryFilter] = useState<DepartmentCategory>('All');
  const [missingOnly, setMissingOnly] = useState<boolean>(false);
  const [selectedStaff, setSelectedStaff] = useState<ComplianceStaffSummary | null>(null);

  const loadCompliance = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchComplianceOverview();
      setRecords(data.records as ComplianceStaffSummary[]);
      setGeneratedAt(data.generatedAt);
    } catch (err: any) {
      setError(err?.message || 'Unable to load compliance matrix from server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCompliance();
  }, []);

  // Only track approved active accounts (staff + IT + master) by default
  const activeStaffRecords = useMemo(
    () => records.filter((r) => r.status === 'approved'),
    [records]
  );

  // Merge configured branch list with any branches present on accounts
  const allBranches = useMemo(() => {
    const set = new Set<string>(branches);
    activeStaffRecords.forEach((r) => {
      if (r.branch) set.add(r.branch);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [branches, activeStaffRecords]);

  // SOP columns filtered by type & category
  const matrixDocs = useMemo(() => {
    return documents
      .filter((doc) => {
        if (docTypeFilter !== 'all' && doc.type !== docTypeFilter) return false;
        if (docCategoryFilter !== 'All' && doc.category !== docCategoryFilter) return false;
        return true;
      })
      .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  }, [documents, docTypeFilter, docCategoryFilter]);

  // Compute per-branch rollups across the selected SOP set
  const branchSummaries = useMemo(() => {
    return allBranches
      .map((branchName) => {
        const staffInBranch = activeStaffRecords.filter((s) => s.branch === branchName);
        if (staffInBranch.length === 0) {
          return {
            branch: branchName,
            staffCount: 0,
            currentCount: 0,
            outdatedCount: 0,
            missingCount: 0,
            pct: 0,
          };
        }
        let currentCount = 0;
        let outdatedCount = 0;
        let missingCount = 0;
        for (const s of staffInBranch) {
          for (const d of matrixDocs) {
            const { status } = getSopAckStatus(d, s.acknowledgments);
            if (status === 'current') currentCount += 1;
            else if (status === 'outdated') outdatedCount += 1;
            else missingCount += 1;
          }
        }
        const totalExpected = staffInBranch.length * matrixDocs.length;
        return {
          branch: branchName,
          staffCount: staffInBranch.length,
          currentCount,
          outdatedCount,
          missingCount,
          pct: totalExpected > 0 ? Math.round((currentCount / totalExpected) * 100) : 0,
        };
      })
      .filter((b) => b.staffCount > 0);
  }, [allBranches, activeStaffRecords, matrixDocs]);

  // Filtered staff rows for the matrix table
  const filteredStaff = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeStaffRecords
      .filter((s) => {
        if (selectedBranch !== 'All' && s.branch !== selectedBranch) return false;
        if (q) {
          const hit =
            s.displayName.toLowerCase().includes(q) ||
            s.email.toLowerCase().includes(q) ||
            s.position.toLowerCase().includes(q) ||
            s.branch.toLowerCase().includes(q);
          if (!hit) return false;
        }
        if (missingOnly) {
          const hasGap = matrixDocs.some((d) => getSopAckStatus(d, s.acknowledgments).status !== 'current');
          if (!hasGap) return false;
        }
        return true;
      })
      .sort((a, b) => a.branch.localeCompare(b.branch) || a.displayName.localeCompare(b.displayName));
  }, [activeStaffRecords, selectedBranch, searchQuery, missingOnly, matrixDocs]);

  // When Missing-SOP filter is active, hide SOP columns where every visible staff member is already signed & current
  const visibleMatrixDocs = useMemo(() => {
    if (!missingOnly || filteredStaff.length === 0) return matrixDocs;
    return matrixDocs.filter((d) =>
      filteredStaff.some((s) => getSopAckStatus(d, s.acknowledgments).status !== 'current')
    );
  }, [matrixDocs, filteredStaff, missingOnly]);

  // Headline KPI metrics
  const kpis = useMemo(() => {
    let totalCurrent = 0;
    let totalOutdated = 0;
    let totalMissing = 0;
    let fullyCompliantStaff = 0;

    for (const s of filteredStaff) {
      let sCurrent = 0;
      for (const d of matrixDocs) {
        const { status } = getSopAckStatus(d, s.acknowledgments);
        if (status === 'current') {
          totalCurrent += 1;
          sCurrent += 1;
        } else if (status === 'outdated') {
          totalOutdated += 1;
        } else {
          totalMissing += 1;
        }
      }
      if (matrixDocs.length > 0 && sCurrent === matrixDocs.length) {
        fullyCompliantStaff += 1;
      }
    }

    const totalExpected = filteredStaff.length * matrixDocs.length;
    return {
      pct: totalExpected > 0 ? Math.round((totalCurrent / totalExpected) * 100) : 0,
      fullyCompliantStaff,
      totalStaff: filteredStaff.length,
      totalOutdated,
      totalMissing,
    };
  }, [filteredStaff, matrixDocs]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-5 shadow-sm">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Per-Branch SOP Compliance &amp; Revision Sign-Off Matrix</span>
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Track server-verified SOP acknowledgments by branch, spot outdated revisions requiring re-sign-off, and export QA audit matrices.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={loadCompliance}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            disabled={filteredStaff.length === 0 || visibleMatrixDocs.length === 0}
            onClick={() =>
              exportBranchComplianceMatrixCsv(filteredStaff, visibleMatrixDocs, {
                branchFilter: selectedBranch,
                missingOnly,
              })
            }
            className="px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Matrix CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
            Current-Revision Compliance
          </span>
          <span className="text-2xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
            {kpis.pct}%
          </span>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
            100% Up-to-Date Staff
          </span>
          <span className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {kpis.fullyCompliantStaff}
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 ml-1">
              / {kpis.totalStaff}
            </span>
          </span>
        </div>

        <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50">
          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 block">
            Outdated (Re-sign Needed)
          </span>
          <span className="text-2xl font-black text-amber-700 dark:text-amber-300 tabular-nums">
            {kpis.totalOutdated}
          </span>
        </div>

        <div className="p-3.5 rounded-xl bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-800/50">
          <span className="text-[10px] font-bold uppercase tracking-wider text-red-800 dark:text-red-300 block">
            Missing Sign-Offs
          </span>
          <span className="text-2xl font-black text-red-700 dark:text-red-400 tabular-nums">
            {kpis.totalMissing}
          </span>
        </div>
      </div>

      {/* Per-Branch Rollup Cards */}
      {branchSummaries.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-slate-500" />
              <span>Branch Compliance Summary (click to filter)</span>
            </span>
            {selectedBranch !== 'All' && (
              <button
                type="button"
                onClick={() => setSelectedBranch('All')}
                className="text-[11px] font-semibold text-red-700 dark:text-red-400 hover:underline cursor-pointer"
              >
                Show All Branches
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {branchSummaries.map((bs) => {
              const isSelected = selectedBranch === bs.branch;
              return (
                <button
                  key={bs.branch}
                  type="button"
                  onClick={() => setSelectedBranch(isSelected ? 'All' : bs.branch)}
                  className={`text-left p-3 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                    isSelected
                      ? 'bg-red-50/70 border-red-400 dark:bg-red-950/30 dark:border-red-700'
                      : 'bg-slate-50 border-slate-200 hover:border-slate-300 dark:bg-slate-950 dark:border-slate-800 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {bs.branch.replace(/^Jiangnan Hotpot\s*-\s*/i, '')}
                    </span>
                    <span className="font-mono text-xs font-black text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                      {bs.pct}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        bs.pct >= 90
                          ? 'bg-emerald-600'
                          : bs.pct >= 50
                          ? 'bg-amber-500'
                          : 'bg-red-600'
                      }`}
                      style={{ width: `${bs.pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                    <span>{bs.staffCount} active staff</span>
                    <span>
                      {bs.outdatedCount > 0 ? `${bs.outdatedCount} re-sign · ` : ''}
                      {bs.missingCount} missing
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
        <div className="relative flex-1 min-w-[190px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter staff by name, email, or position..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs"
          />
        </div>

        <select
          value={selectedBranch}
          onChange={(e) => setSelectedBranch(e.target.value)}
          className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs"
          aria-label="Filter by branch"
        >
          <option value="All">All Branches</option>
          {allBranches.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>

        <select
          value={docTypeFilter}
          onChange={(e) => setDocTypeFilter(e.target.value as 'all' | DocumentType)}
          className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs"
          aria-label="Filter by SOP type"
        >
          <option value="all">All Types ({documents.length})</option>
          <option value="policy">Policies</option>
          <option value="sop">SOPs</option>
          <option value="checklist">Checklists</option>
          <option value="guide">Guides</option>
        </select>

        <select
          value={docCategoryFilter}
          onChange={(e) => setDocCategoryFilter(e.target.value as DepartmentCategory)}
          className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs"
          aria-label="Filter by category"
        >
          <option value="All">All Categories</option>
          <option value="Station Checklists">Station Checklists</option>
          <option value="Temperature & Cold Chain">Temperature &amp; Cold Chain</option>
          <option value="Sanitation & Pest">Sanitation &amp; Pest</option>
          <option value="Allergens & Health">Allergens &amp; Health</option>
          <option value="Receiving & Storage">Receiving &amp; Storage</option>
          <option value="Operations & Maintenance">Operations &amp; Maintenance</option>
          <option value="Uniform & Visitor">Uniform &amp; Visitor</option>
          <option value="Corporate & Quality">Corporate &amp; Quality</option>
        </select>

        <button
          type="button"
          onClick={() => setMissingOnly((prev) => !prev)}
          className={`px-3 py-1.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
            missingOnly
              ? 'bg-red-700 text-white border-red-700'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Filter className="w-3.5 h-3.5" />
          <span>{missingOnly ? 'Missing / Outdated Only: ON' : 'Missing / Outdated Only'}</span>
        </button>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="w-4 h-4 rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 inline-flex items-center justify-center">
              <CheckCircle2 className="w-3 h-3" />
            </span>
            Current Revision Signed
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-4 h-4 rounded bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 inline-flex items-center justify-center">
              <RotateCcw className="w-3 h-3" />
            </span>
            Outdated — Re-sign Required
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-4 h-4 rounded bg-slate-100 dark:bg-slate-800 text-slate-400 inline-flex items-center justify-center font-bold">
              —
            </span>
            Missing Sign-Off
          </span>
        </div>
        {generatedAt && (
          <span className="font-mono text-[10px]">
            Snapshot: {formatAckTimestamp(generatedAt)}
          </span>
        )}
      </div>

      {/* Error or Loading State */}
      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Matrix Table */}
      <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
              <th className="sticky left-0 z-20 bg-slate-100 dark:bg-slate-800 p-2.5 font-bold min-w-[210px] border-r border-slate-200 dark:border-slate-700">
                Staff / Branch
              </th>
              <th className="p-2.5 font-bold text-center whitespace-nowrap border-r border-slate-200 dark:border-slate-700 min-w-[90px]">
                Rate
              </th>
              {visibleMatrixDocs.map((doc) => (
                <th
                  key={doc.id}
                  className="p-2 font-mono text-[10px] text-center whitespace-nowrap border-r border-slate-200/70 dark:border-slate-700/60 min-w-[78px]"
                  title={`${doc.code}: ${doc.title} (Rev ${doc.revision})`}
                >
                  <button
                    type="button"
                    onClick={() => onOpenDoc(doc)}
                    className="hover:text-red-700 dark:hover:text-amber-300 cursor-pointer block mx-auto"
                  >
                    <span className="font-bold block">{doc.code}</span>
                    <span className="text-[9px] text-slate-500 dark:text-slate-400">
                      Rev {doc.revision}
                    </span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {loading && filteredStaff.length === 0 ? (
              <tr>
                <td
                  colSpan={visibleMatrixDocs.length + 2}
                  className="p-8 text-center text-slate-500 dark:text-slate-400"
                >
                  Loading branch compliance records...
                </td>
              </tr>
            ) : filteredStaff.length === 0 ? (
              <tr>
                <td
                  colSpan={visibleMatrixDocs.length + 2}
                  className="p-8 text-center text-slate-500 dark:text-slate-400"
                >
                  No staff records match your current filter.
                </td>
              </tr>
            ) : visibleMatrixDocs.length === 0 ? (
              <tr>
                <td
                  colSpan={2}
                  className="p-8 text-center text-emerald-700 dark:text-emerald-400 font-semibold"
                >
                  All visible staff are up to date on every SOP in this filter.
                </td>
              </tr>
            ) : (
              filteredStaff.map((staff) => {
                let currentCount = 0;
                for (const d of matrixDocs) {
                  if (getSopAckStatus(d, staff.acknowledgments).status === 'current') {
                    currentCount += 1;
                  }
                }
                const pct =
                  matrixDocs.length > 0
                    ? Math.round((currentCount / matrixDocs.length) * 100)
                    : 0;

                return (
                  <tr
                    key={staff.uid}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 p-2.5 border-r border-slate-200 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setSelectedStaff(staff)}
                        className="text-left group cursor-pointer w-full"
                      >
                        <div className="font-bold text-slate-900 dark:text-white group-hover:text-red-700 dark:group-hover:text-amber-300 truncate">
                          {staff.displayName}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {staff.position} · {staff.branch.replace(/^Jiangnan Hotpot\s*-\s*/i, '')}
                        </div>
                      </button>
                    </td>

                    <td className="p-2 text-center border-r border-slate-200 dark:border-slate-800 tabular-nums whitespace-nowrap">
                      <span
                        className={`font-mono font-bold text-[11px] ${
                          pct >= 90
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : pct >= 50
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {pct}%
                      </span>
                      <span className="block text-[9px] text-slate-400">
                        {currentCount}/{matrixDocs.length}
                      </span>
                    </td>

                    {visibleMatrixDocs.map((doc) => {
                      const { status, record } = getSopAckStatus(doc, staff.acknowledgments);
                      if (status === 'current') {
                        return (
                          <td
                            key={doc.id}
                            className="p-1.5 text-center border-r border-slate-100 dark:border-slate-800/60"
                            title={`${staff.displayName} signed ${doc.code} Rev ${record?.revision ?? doc.revision} on ${formatAckTimestamp(record?.acknowledgedAt)}`}
                          >
                            <span className="inline-flex w-6 h-6 items-center justify-center rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </span>
                          </td>
                        );
                      }
                      if (status === 'outdated') {
                        return (
                          <td
                            key={doc.id}
                            className="p-1.5 text-center border-r border-slate-100 dark:border-slate-800/60"
                            title={`Outdated: signed Rev ${record?.revision ?? 0} on ${formatAckTimestamp(record?.acknowledgedAt)}. Current is Rev ${doc.revision}.`}
                          >
                            <span className="inline-flex w-6 h-6 items-center justify-center rounded bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300">
                              <RotateCcw className="w-3.5 h-3.5" />
                            </span>
                          </td>
                        );
                      }
                      return (
                        <td
                          key={doc.id}
                          className="p-1.5 text-center border-r border-slate-100 dark:border-slate-800/60"
                          title={`Missing sign-off for ${doc.code} (Rev ${doc.revision})`}
                        >
                          <span className="inline-flex w-6 h-6 items-center justify-center rounded bg-slate-100 dark:bg-slate-800/80 text-slate-400 font-bold text-xs">
                            —
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Individual Staff Sign-Off Detail Modal */}
      {selectedStaff && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`SOP compliance detail for ${selectedStaff.displayName}`}
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h4 className="text-sm font-black text-slate-900 dark:text-white truncate">
                  {selectedStaff.displayName}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {selectedStaff.position} · {selectedStaff.branch} · {selectedStaff.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStaff(null)}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                aria-label="Close staff detail"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {documents.map((doc) => {
                const { status, record } = getSopAckStatus(doc, selectedStaff.acknowledgments);
                return (
                  <div key={doc.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-red-700 dark:text-red-400">
                          {doc.code}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                          Rev {doc.revision}
                        </span>
                      </div>
                      <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {doc.title}
                      </div>
                      {record && (
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                          <Clock className="w-3 h-3" />
                          <span>
                            Signed Rev {record.revision} · {formatAckTimestamp(record.acknowledgedAt)}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {status === 'current' ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60 font-bold text-[10px]">
                          Current
                        </span>
                      ) : status === 'outdated' ? (
                        <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60 font-bold text-[10px]">
                          Re-sign Required
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700 font-semibold text-[10px]">
                          Missing
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStaff(null);
                          onOpenDoc(doc);
                        }}
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                        title="Open SOP"
                      >
                        <FileText className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
