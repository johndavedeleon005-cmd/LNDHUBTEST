import {
  ComplianceStaffSummary,
  DepartmentCategory,
  DocumentType,
  FoodSafetyDoc,
  PolicySection,
  QuickRule,
  SopAcknowledgmentRecord,
} from '../types/foodSafety';

export type SopAckStatus = 'current' | 'outdated' | 'unread';

/**
 * Determine whether a user's server-side SOP acknowledgment matches the current document revision.
 */
export function getSopAckStatus(
  doc: Pick<FoodSafetyDoc, 'id' | 'revision'>,
  acknowledgments?: Record<string, SopAcknowledgmentRecord>
): { status: SopAckStatus; record?: SopAcknowledgmentRecord } {
  const record = acknowledgments?.[doc.id];
  if (!record) return { status: 'unread' };
  const ackRev = Number(record.revision) || 0;
  const currentRev = Number(doc.revision) || 1;
  if (ackRev >= currentRev) {
    return { status: 'current', record };
  }
  return { status: 'outdated', record };
}

/**
 * Format an ISO server sign-off timestamp into a concise, formal date/time string.
 */
export function formatAckTimestamp(iso?: string): string {
  if (!iso) return '—';
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  return new Date(parsed).toLocaleString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export type SopSortOption =
  | 'smart'
  | 'code_asc'
  | 'effective_desc'
  | 'revision_desc'
  | 'unread_first'
  | 'title_asc';

export interface SopSearchFilterOptions {
  searchQuery: string;
  selectedType: 'all' | DocumentType;
  selectedCategory: DepartmentCategory;
  showOnlyBookmarks: boolean;
  showOnlyUnread: boolean;
  sortBy: SopSortOption;
  bookmarkedIds: string[];
  readDocIds: string[];
}

export interface SopSearchResultItem {
  doc: FoodSafetyDoc;
  score: number;
  matchSnippet?: string;
  matchSource?: string;
}

export interface CategoryProgressStat {
  category: DepartmentCategory;
  total: number;
  read: number;
}

export interface SopCatalogMetrics {
  total: number;
  readCount: number;
  unreadCount: number;
  completionPercent: number;
  byType: Record<DocumentType, number>;
  byCategory: Record<string, CategoryProgressStat>;
  customCount: number;
}

const VALID_DOC_TYPES: DocumentType[] = ['policy', 'sop', 'guide', 'checklist'];

const VALID_CATEGORIES: DepartmentCategory[] = [
  'Station Checklists',
  'Corporate & Quality',
  'Temperature & Cold Chain',
  'Allergens & Health',
  'Sanitation & Pest',
  'Receiving & Storage',
  'Operations & Maintenance',
  'Uniform & Visitor',
];

/**
 * Parse effectiveDate strings such as "February 2025", "2025-03-14", "March 1, 2026"
 * into comparable epoch timestamps (ms). Falls back to 0 when unparseable.
 */
export function parseEffectiveDateMs(dateStr?: string): number {
  if (!dateStr) return 0;
  const trimmed = dateStr.trim();
  const direct = Date.parse(trimmed);
  if (!Number.isNaN(direct)) return direct;
  // Handle "Month YYYY" strings cleanly across browsers
  const withDay = Date.parse(`1 ${trimmed}`);
  if (!Number.isNaN(withDay)) return withDay;
  const yearMatch = trimmed.match(/\b(20\d{2})\b/);
  if (yearMatch) return Date.parse(`${yearMatch[1]}-01-01`);
  return 0;
}

/**
 * Extract all searchable section, rule, table, and signatory text for deep SOP indexing.
 */
function extractSectionCorpus(doc: FoodSafetyDoc): { label: string; text: string }[] {
  const parts: { label: string; text: string }[] = [];

  if (doc.quickRules?.length) {
    doc.quickRules.forEach((r) => {
      parts.push({ label: `Floor Rule: ${r.title}`, text: `${r.title} ${r.rule}` });
    });
  }

  if (doc.keyTakeaways?.length) {
    doc.keyTakeaways.forEach((t, idx) => {
      parts.push({ label: `Takeaway #${idx + 1}`, text: t });
    });
  }

  if (doc.sections?.length) {
    doc.sections.forEach((sec) => {
      const heading = sec.title || sec.heading || 'Procedure';
      const chunks: string[] = [heading, sec.content || ''];
      if (sec.bulletPoints?.length) chunks.push(sec.bulletPoints.join(' '));
      if (sec.items?.length) chunks.push(sec.items.join(' '));
      if (sec.subsections?.length) {
        sec.subsections.forEach((sub) => {
          chunks.push(sub.title || '', sub.content || '');
          if (sub.bulletPoints?.length) chunks.push(sub.bulletPoints.join(' '));
        });
      }
      parts.push({ label: `Section: ${heading}`, text: chunks.join(' ') });
    });
  }

  if (doc.tables?.length) {
    doc.tables.forEach((tbl) => {
      const cells = tbl.rows
        .flat()
        .map((c) => (typeof c === 'string' ? c : c.text))
        .join(' ');
      parts.push({
        label: `Table: ${tbl.title}`,
        text: `${tbl.title} ${tbl.headers.join(' ')} ${cells}`,
      });
    });
  }

  if (doc.signatories) {
    parts.push({
      label: 'Signatories',
      text: `${doc.signatories.preparedBy || ''} ${(doc.signatories.reviewedBy || []).join(' ')} ${doc.signatories.approvedBy || ''}`,
    });
  }

  return parts;
}

function buildExcerpt(sourceText: string, token: string, maxLen = 115): string {
  const normalized = sourceText.replace(/\s+/g, ' ').trim();
  const idx = normalized.toLowerCase().indexOf(token.toLowerCase());
  if (idx < 0) return normalized.slice(0, maxLen) + (normalized.length > maxLen ? '…' : '');
  const start = Math.max(0, idx - 36);
  const end = Math.min(normalized.length, idx + token.length + 72);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < normalized.length ? '…' : '';
  return `${prefix}${normalized.slice(start, end).trim()}${suffix}`;
}

/**
 * Multi-token full-text search + weighted relevance scoring + structured sorting.
 * Searches across codes, titles, summaries, tags, takeaways, quick rules,
 * full section bodies/bullets/subsections, tables, and signatories.
 */
export function searchAndSortSopDocuments(
  documents: FoodSafetyDoc[],
  options: SopSearchFilterOptions
): SopSearchResultItem[] {
  const {
    searchQuery,
    selectedType,
    selectedCategory,
    showOnlyBookmarks,
    showOnlyUnread,
    sortBy,
    bookmarkedIds,
    readDocIds,
  } = options;

  const bookmarkSet = new Set(bookmarkedIds);
  const readSet = new Set(readDocIds);
  const trimmedQuery = searchQuery.trim().toLowerCase();
  const tokens = trimmedQuery
    ? trimmedQuery.split(/\s+/).filter((t) => t.length > 0)
    : [];

  const matched: SopSearchResultItem[] = [];

  for (const doc of documents) {
    if (selectedType !== 'all' && doc.type !== selectedType) continue;
    if (selectedCategory !== 'All' && doc.category !== selectedCategory) continue;
    if (showOnlyBookmarks && !bookmarkSet.has(doc.id)) continue;
    if (showOnlyUnread && readSet.has(doc.id)) continue;

    if (tokens.length === 0) {
      matched.push({ doc, score: 0 });
      continue;
    }

    const codeLower = (doc.code || '').toLowerCase();
    const titleLower = (doc.title || '').toLowerCase();
    const categoryLower = (doc.category || '').toLowerCase();
    const typeLower = (doc.type || '').toLowerCase();
    const summaryLower = (doc.summary || '').toLowerCase();
    const tagsLower = (doc.tags || []).join(' ').toLowerCase();
    const corpusParts = extractSectionCorpus(doc);
    const fullHaystack = [
      codeLower,
      titleLower,
      categoryLower,
      typeLower,
      summaryLower,
      tagsLower,
      ...corpusParts.map((p) => p.text.toLowerCase()),
    ].join(' ');

    // Every query token must match somewhere in the document
    const allTokensPresent = tokens.every((tok) => fullHaystack.includes(tok));
    if (!allTokensPresent) continue;

    let score = 0;
    let matchSource: string | undefined;
    let matchSnippet: string | undefined;

    if (codeLower === trimmedQuery) score += 120;
    else if (codeLower.includes(trimmedQuery)) score += 80;

    if (titleLower.includes(trimmedQuery)) score += 65;

    for (const tok of tokens) {
      if (codeLower.includes(tok)) score += 35;
      if (titleLower.includes(tok)) score += 26;
      if (tagsLower.includes(tok)) score += 16;
      if (categoryLower.includes(tok) || typeLower.includes(tok)) score += 12;
      if (summaryLower.includes(tok)) score += 10;

      for (const part of corpusParts) {
        if (part.text.toLowerCase().includes(tok)) {
          score += part.label.startsWith('Floor Rule') ? 18 : part.label.startsWith('Table') ? 14 : 9;
          // Capture first deep match snippet when not already obvious from code/title
          if (!matchSnippet && !codeLower.includes(tok) && !titleLower.includes(tok)) {
            matchSource = part.label;
            matchSnippet = buildExcerpt(part.text, tok);
          }
        }
      }
    }

    matched.push({ doc, score, matchSource, matchSnippet });
  }

  matched.sort((a, b) => {
    if (sortBy === 'smart') {
      if (tokens.length > 0 && b.score !== a.score) return b.score - a.score;
      return a.doc.code.localeCompare(b.doc.code, undefined, { numeric: true });
    }
    if (sortBy === 'code_asc') {
      return a.doc.code.localeCompare(b.doc.code, undefined, { numeric: true });
    }
    if (sortBy === 'title_asc') {
      return a.doc.title.localeCompare(b.doc.title);
    }
    if (sortBy === 'revision_desc') {
      if (b.doc.revision !== a.doc.revision) return b.doc.revision - a.doc.revision;
      return a.doc.code.localeCompare(b.doc.code, undefined, { numeric: true });
    }
    if (sortBy === 'effective_desc') {
      const diff = parseEffectiveDateMs(b.doc.effectiveDate) - parseEffectiveDateMs(a.doc.effectiveDate);
      if (diff !== 0) return diff;
      return a.doc.code.localeCompare(b.doc.code, undefined, { numeric: true });
    }
    if (sortBy === 'unread_first') {
      const aRead = readSet.has(a.doc.id) ? 1 : 0;
      const bRead = readSet.has(b.doc.id) ? 1 : 0;
      if (aRead !== bRead) return aRead - bRead;
      return a.doc.code.localeCompare(b.doc.code, undefined, { numeric: true });
    }
    return 0;
  });

  return matched;
}

/**
 * Find related SOPs using shared category, tags, and keyword overlap (used inside DocumentViewer).
 */
export function findRelatedSopDocuments(
  currentDoc: FoodSafetyDoc,
  allDocuments: FoodSafetyDoc[],
  searchQuery = '',
  limit = 6
): FoodSafetyDoc[] {
  const others = allDocuments.filter((d) => d.id !== currentDoc.id);
  const q = searchQuery.trim();
  if (q) {
    return searchAndSortSopDocuments(others, {
      searchQuery: q,
      selectedType: 'all',
      selectedCategory: 'All',
      showOnlyBookmarks: false,
      showOnlyUnread: false,
      sortBy: 'smart',
      bookmarkedIds: [],
      readDocIds: [],
    })
      .slice(0, limit)
      .map((item) => item.doc);
  }

  const currentTags = new Set((currentDoc.tags || []).map((t) => t.toLowerCase()));
  return [...others]
    .map((candidate) => {
      let score = 0;
      if (candidate.category === currentDoc.category) score += 6;
      const sharedTags = (candidate.tags || []).filter((t) => currentTags.has(t.toLowerCase())).length;
      score += sharedTags * 3;
      if (candidate.type === currentDoc.type) score += 1;
      if (candidate.type === 'guide') score += 1;
      return { doc: candidate, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.doc);
}

/**
 * Compute catalog-wide and per-category SOP compliance coverage metrics.
 */
export function computeSopCatalogMetrics(
  documents: FoodSafetyDoc[],
  readDocIds: string[]
): SopCatalogMetrics {
  const readSet = new Set(readDocIds);
  const byType: Record<DocumentType, number> = {
    policy: 0,
    sop: 0,
    guide: 0,
    checklist: 0,
  };
  const byCategory: Record<string, CategoryProgressStat> = {};

  let readCount = 0;
  let customCount = 0;

  for (const doc of documents) {
    byType[doc.type] = (byType[doc.type] || 0) + 1;
    if (doc.isCustom) customCount += 1;

    const isDocRead = readSet.has(doc.id);
    if (isDocRead) readCount += 1;

    if (!byCategory[doc.category]) {
      byCategory[doc.category] = { category: doc.category, total: 0, read: 0 };
    }
    byCategory[doc.category].total += 1;
    if (isDocRead) byCategory[doc.category].read += 1;
  }

  const total = documents.length;
  return {
    total,
    readCount,
    unreadCount: Math.max(0, total - readCount),
    completionPercent: total > 0 ? Math.round((readCount / total) * 100) : 0,
    byType,
    byCategory,
    customCount,
  };
}

/**
 * Escape a CSV cell safely and neutralize spreadsheet formula injection (=, +, -, @, tab, CR).
 */
function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

/**
 * Download a formula-safe QA Compliance SOP Register CSV for the given documents.
 */
export function exportSopRegisterCsv(
  documents: FoodSafetyDoc[],
  readDocIds: string[],
  bookmarkedIds: string[],
  meta?: {
    staffName?: string;
    branch?: string;
    acknowledgments?: Record<string, SopAcknowledgmentRecord>;
  }
): void {
  const readSet = new Set(readDocIds);
  const bookmarkSet = new Set(bookmarkedIds);

  const headers = [
    'Document Code',
    'Title',
    'Type',
    'Category',
    'Current Revision',
    'Effective Date',
    'Sign-Off Status',
    'Signed Revision',
    'Signed At',
    'Bookmarked',
    'Sections Count',
    'Floor Rules Count',
    'Prepared By',
    'Approved By',
    'Exported By',
    'Branch',
  ];

  const rows = documents.map((doc) => {
    const ackInfo = getSopAckStatus(doc, meta?.acknowledgments);
    const statusLabel = meta?.acknowledgments
      ? ackInfo.status === 'current'
        ? 'Current (Signed)'
        : ackInfo.status === 'outdated'
        ? `Re-sign Required (Ack Rev ${ackInfo.record?.revision ?? 0} vs Rev ${doc.revision})`
        : 'Pending Sign-Off'
      : readSet.has(doc.id)
      ? 'Reviewed & Acknowledged'
      : 'Pending Review';

    return [
      doc.code,
      doc.title,
      doc.type.toUpperCase(),
      doc.category,
      `Rev ${doc.revision}`,
      doc.effectiveDate,
      statusLabel,
      ackInfo.record ? `Rev ${ackInfo.record.revision}` : '',
      ackInfo.record?.acknowledgedAt ? formatAckTimestamp(ackInfo.record.acknowledgedAt) : '',
      bookmarkSet.has(doc.id) ? 'Yes' : 'No',
      doc.sections?.length || 0,
      doc.quickRules?.length || 0,
      doc.signatories?.preparedBy || '',
      doc.signatories?.approvedBy || '',
      meta?.staffName || 'Portal User',
      meta?.branch || '',
    ];
  });

  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\r\n');

  const blob = new Blob(['\uFEFF' + csvLines], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `Jiangnan-SOP-Register-${dateStamp}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Download a formula-safe per-branch SOP Compliance Matrix CSV report for Master / QA audits.
 */
export function exportBranchComplianceMatrixCsv(
  staffRows: ComplianceStaffSummary[],
  documents: FoodSafetyDoc[],
  options?: { branchFilter?: string; missingOnly?: boolean }
): void {
  const docHeaders = documents.map((d) => `${d.code} (Rev ${d.revision})`);
  const headers = [
    'Staff Name',
    'Email',
    'Position',
    'Branch',
    'Account Status',
    'Current Signed',
    'Outdated (Re-sign)',
    'Missing',
    'Compliance %',
    ...docHeaders,
  ];

  const rows = staffRows.map((staff) => {
    let currentCount = 0;
    let outdatedCount = 0;
    let missingCount = 0;

    const cells = documents.map((doc) => {
      const { status, record } = getSopAckStatus(doc, staff.acknowledgments);
      if (status === 'current') {
        currentCount += 1;
        return `Signed Rev ${record?.revision ?? doc.revision} (${formatAckTimestamp(record?.acknowledgedAt)})`;
      }
      if (status === 'outdated') {
        outdatedCount += 1;
        return `Re-sign Required (Ack Rev ${record?.revision ?? 0} on ${formatAckTimestamp(record?.acknowledgedAt)})`;
      }
      missingCount += 1;
      return 'Missing';
    });

    const pct = documents.length > 0 ? Math.round((currentCount / documents.length) * 100) : 0;

    return [
      staff.displayName,
      staff.email,
      staff.position,
      staff.branch,
      staff.status.toUpperCase(),
      currentCount,
      outdatedCount,
      missingCount,
      `${pct}%`,
      ...cells,
    ];
  });

  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\r\n');

  const blob = new Blob(['\uFEFF' + csvLines], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  const branchSlug =
    options?.branchFilter && options.branchFilter !== 'All'
      ? `-${options.branchFilter.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}`
      : '-all-branches';
  const modeSlug = options?.missingOnly ? '-missing-only' : '';
  a.href = url;
  a.download = `Jiangnan-SOP-Compliance-Matrix${branchSlug}${modeSlug}-${dateStamp}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Download a clean JSON backup of custom SOPs for archival or cross-environment migration.
 */
export function exportCustomSopsJson(documents: FoodSafetyDoc[]): void {
  const payload = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    source: 'Jiangnan Hotpot IKQA L&D Hub',
    count: documents.length,
    documents,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `Jiangnan-Custom-SOPs-Backup-${dateStamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Validate and normalize an uploaded JSON backup before importing into the server.
 */
export function parseAndValidateSopImportJson(rawJsonText: string): {
  documents: FoodSafetyDoc[];
  errors: string[];
} {
  const errors: string[] = [];
  let parsed: any;
  try {
    parsed = JSON.parse(rawJsonText);
  } catch {
    return { documents: [], errors: ['Invalid JSON file format.'] };
  }

  const rawList: any[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.documents)
    ? parsed.documents
    : [];

  if (rawList.length === 0) {
    return {
      documents: [],
      errors: ['No SOP documents array found in JSON file.'],
    };
  }

  if (rawList.length > 25) {
    errors.push('Import is limited to 25 SOP documents per batch. Only the first 25 were validated.');
  }

  const validDocs: FoodSafetyDoc[] = [];

  rawList.slice(0, 25).forEach((item, idx) => {
    const code = String(item?.code || '').trim().toUpperCase();
    const title = String(item?.title || '').trim();
    if (!code || !title) {
      errors.push(`Item #${idx + 1} skipped: missing required code or title.`);
      return;
    }

    const docType: DocumentType = VALID_DOC_TYPES.includes(item?.type) ? item.type : 'sop';
    const category: DepartmentCategory = VALID_CATEGORIES.includes(item?.category)
      ? item.category
      : 'Corporate & Quality';

    const sections: PolicySection[] = Array.isArray(item?.sections) && item.sections.length > 0
      ? item.sections.slice(0, 30).map((s: any, sIdx: number) => ({
          id: String(s?.id || `sec-${sIdx + 1}`).slice(0, 64),
          title: String(s?.title || s?.heading || `Section ${sIdx + 1}`).trim().slice(0, 180),
          content: String(s?.content || '').trim().slice(0, 8000),
          bulletPoints: Array.isArray(s?.bulletPoints)
            ? s.bulletPoints.map((b: any) => String(b).trim()).filter(Boolean).slice(0, 40)
            : undefined,
        }))
      : [
          {
            id: 'sec-1',
            title: '1. Standard Procedure',
            content: String(item?.summary || title).trim().slice(0, 4000),
          },
        ];

    const quickRules: QuickRule[] = Array.isArray(item?.quickRules)
      ? item.quickRules
          .filter((r: any) => r && r.title && r.rule)
          .slice(0, 10)
          .map((r: any) => ({
            title: String(r.title).trim().slice(0, 120),
            rule: String(r.rule).trim().slice(0, 400),
            type: r.type === 'critical' || r.type === 'warning' ? r.type : 'info',
          }))
      : [];

    const todayStr = new Date().toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });

    validDocs.push({
      id:
        String(item?.id || `custom-${code.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now() + idx}`)
          .slice(0, 120),
      code: code.slice(0, 64),
      title: title.slice(0, 240),
      type: docType,
      category,
      revision: Number.isFinite(Number(item?.revision)) && Number(item.revision) >= 1
        ? Math.min(999, Math.floor(Number(item.revision)))
        : 1,
      effectiveDate: String(item?.effectiveDate || todayStr).trim().slice(0, 64),
      pdfUrl: String(item?.pdfUrl || '').trim(),
      summary: String(item?.summary || title).trim().slice(0, 2000),
      keyTakeaways: Array.isArray(item?.keyTakeaways) && item.keyTakeaways.length > 0
        ? item.keyTakeaways.map((k: any) => String(k).trim()).filter(Boolean).slice(0, 25)
        : [String(item?.summary || title).trim().slice(0, 300)],
      quickRules,
      tables: Array.isArray(item?.tables) ? item.tables.slice(0, 10) : undefined,
      sections,
      signatories: {
        preparedBy: String(item?.signatories?.preparedBy || 'Master L&D Administrator').trim().slice(0, 120),
        reviewedBy: Array.isArray(item?.signatories?.reviewedBy) && item.signatories.reviewedBy.length > 0
          ? item.signatories.reviewedBy.map((r: any) => String(r).trim()).filter(Boolean).slice(0, 8)
          : ['Quality Assurance Lead'],
        approvedBy: String(item?.signatories?.approvedBy || 'Head Office QA & Operations').trim().slice(0, 120),
      },
      changeHistory: Array.isArray(item?.changeHistory) && item.changeHistory.length > 0
        ? item.changeHistory.slice(0, 25).map((ch: any) => ({
            rev: Number(ch?.rev) || 1,
            date: String(ch?.date || todayStr).slice(0, 40),
            author: String(ch?.author || 'Master Administrator').slice(0, 120),
            purpose: String(ch?.purpose || 'Imported SOP record').slice(0, 300),
          }))
        : [
            {
              rev: 1,
              date: todayStr,
              author: 'Master Administrator',
              purpose: 'Imported via JSON SOP Backup',
            },
          ],
      quizQuestions: Array.isArray(item?.quizQuestions) ? item.quizQuestions.slice(0, 20) : undefined,
      tags: Array.isArray(item?.tags) && item.tags.length > 0
        ? Array.from(
            new Set<string>(
              item.tags.map((t: any) => String(t).trim()).filter(Boolean)
            )
          ).slice(0, 15)
        : [category, docType],
      isCustom: true,
    });
  });

  return { documents: validDocs, errors };
}
