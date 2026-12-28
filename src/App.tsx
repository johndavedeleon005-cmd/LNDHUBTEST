import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  FoodSafetyDoc,
  DocumentType,
  DepartmentCategory,
  PortalUser,
  ItPortalConfig,
  SopAcknowledgmentRecord,
} from './types/foodSafety';
import { INITIAL_FOOD_SAFETY_DOCUMENTS } from './data/foodSafetyDocuments';
import { AndroidHeader } from './components/AndroidHeader';
import { AndroidBottomNav, CorporateSidebarNav, TabType } from './components/AndroidBottomNav';
import { DocumentCard } from './components/DocumentCard';
import { DocumentViewer } from './components/DocumentViewer';
import { QuickReferenceView } from './components/QuickReferenceView';
import { AudioReaderPanel } from './components/AudioReaderPanel';
import { StaffQuizAudit } from './components/StaffQuizAudit';
import { ComplianceAssistantModal } from './components/ComplianceAssistantModal';
import { ComplianceAssistantView } from './components/ComplianceAssistantView';
import { PdfViewerModal } from './components/PdfViewerModal';
import { ConfidentialityPopup } from './components/ConfidentialityPopup';
import { StoreDocumentLockModal } from './components/StoreDocumentLockModal';
import { WelcomeTrainingHubModal } from './components/WelcomeTrainingHubModal';
import { SpotTheHazardGame } from './components/SpotTheHazardGame';
import { ReceptionistChecklistGame } from './components/ReceptionistChecklistGame';
import { FullDataComplianceGame } from './components/FullDataComplianceGame';
import { AuthGateModal } from './components/AuthGateModal';
import { MasterAdminHubView } from './components/MasterAdminHubView';
import { ItAdminHubView } from './components/ItAdminHubView';
import { DashboardView } from './components/DashboardView';
import {
  getSavedSessionUser,
  signOutPortalUser,
  fetchServerCustomDocuments,
  fetchAllPortalAccounts,
  subscribeToPortalAccounts,
  updateAccountApprovalStatus,
  checkCurrentAccountStatus,
  saveDocumentsToLocalStorage,
  isMasterAccountUser,
  isItAccountUser,
  normalizePortalUser,
  getLocalItPortalConfig,
  subscribeToItPortalConfig,
  fetchMyUserProgress,
  setSopAcknowledgment,
  setSopBookmark,
} from './services/authAndUploadService';
import {
  Search,
  Bookmark,
  CheckCircle2,
  Filter,
  FileText,
  ShieldCheck,
  Flame,
  Layers,
  Sparkles,
  BookOpen,
  Headphones,
  SlidersHorizontal,
  X,
  Gamepad2,
  ClipboardCheck,
  Crown,
  Upload,
  UserCheck,
  UserX,
  Lock,
  LogOut,
  Cpu,
  Megaphone,
  Sun,
  Moon,
  ArrowUpDown,
  Download,
} from 'lucide-react';
import {
  searchAndSortSopDocuments,
  computeSopCatalogMetrics,
  exportSopRegisterCsv,
  getSopAckStatus,
  SopSortOption,
} from './utils/sopDataEngine';

export default function App() {
  // Authentication & Approval State
  const [currentUser, setCurrentUser] = useState<PortalUser | null>(() => getSavedSessionUser());
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState<number>(0);
  const [pendingAccountsList, setPendingAccountsList] = useState<PortalUser[]>([]);
  const [initialMasterSection, setInitialMasterSection] = useState<
    'readiness' | 'approvals' | 'compliance' | 'uploader' | 'credentials' | null
  >(null);
  const [itConfig, setItConfig] = useState<ItPortalConfig>(() => getLocalItPortalConfig());
  const [initialItSection, setInitialItSection] = useState<
    'features' | 'branches' | 'positions' | 'troubleshooting'
  >('features');

  const isMasterAccount = isMasterAccountUser(currentUser);
  const isItAccount = isItAccountUser(currentUser);

  // Documents state (persisted with any custom added docs)
  const [documents, setDocuments] = useState<FoodSafetyDoc[]>(() => {
    try {
      const savedCustom = localStorage.getItem('ikqa_custom_docs_v3');
      if (savedCustom) {
        const parsedCustom: FoodSafetyDoc[] = JSON.parse(savedCustom);
        const existingIds = new Set(INITIAL_FOOD_SAFETY_DOCUMENTS.map((d) => d.id));
        const uniqueCustom = parsedCustom.filter((d) => !existingIds.has(d.id));
        return [...INITIAL_FOOD_SAFETY_DOCUMENTS, ...uniqueCustom];
      }
      const saved = localStorage.getItem('ikqa_documents_v2') || localStorage.getItem('ikqa_documents_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        const customDocs = parsed.filter((d: FoodSafetyDoc) => d.isCustom);
        return [...INITIAL_FOOD_SAFETY_DOCUMENTS, ...customDocs];
      }
    } catch (e) {
      console.error(e);
    }
    return INITIAL_FOOD_SAFETY_DOCUMENTS;
  });

  // Selected document for full view
  const [selectedDoc, setSelectedDoc] = useState<FoodSafetyDoc | null>(null);

  // Bottom navigation tab (opens on Dashboard first)
  const [activeTab, setActiveTab] = useState<TabType>('dashboard');

  // Light / Dark theme mode (persisted in localStorage)
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('ikqa_theme_mode') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  useEffect(() => {
    try {
      document.documentElement.classList.toggle('dark', themeMode === 'dark');
      localStorage.setItem('ikqa_theme_mode', themeMode);
    } catch {
      // Ignore storage errors
    }
  }, [themeMode]);

  const handleToggleTheme = useCallback(() => {
    setThemeMode((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);
  const [activeGameMode, setActiveGameMode] = useState<'fullgame' | 'hazard' | 'receptionist'>('fullgame');
  const [isFullGameViewport, setIsFullGameViewport] = useState<boolean>(true);
  const [focusedGameDoc, setFocusedGameDoc] = useState<FoodSafetyDoc | null>(null);
  const [aiFocusDoc, setAiFocusDoc] = useState<FoodSafetyDoc | null>(null);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<'all' | DocumentType>('all');
  const [selectedCategory, setSelectedCategory] = useState<DepartmentCategory>('All');
  const [showOnlyBookmarks, setShowOnlyBookmarks] = useState(false);
  const [showOnlyUnread, setShowOnlyUnread] = useState(false);
  const [sortBy, setSortBy] = useState<SopSortOption>('smart');

  // Server-synced per-user bookmarks & revision-locked SOP acknowledgments (never shared via global localStorage)
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>([]);
  const [userAcknowledgments, setUserAcknowledgments] = useState<
    Record<string, SopAcknowledgmentRecord>
  >({});
  const [progressSyncError, setProgressSyncError] = useState<string | null>(null);

  // Derived revision-aware read & outdated document IDs for current user
  const readDocIds = useMemo(
    () =>
      documents
        .filter((d) => getSopAckStatus(d, userAcknowledgments).status === 'current')
        .map((d) => d.id),
    [documents, userAcknowledgments]
  );
  const outdatedDocIds = useMemo(
    () =>
      documents
        .filter((d) => getSopAckStatus(d, userAcknowledgments).status === 'outdated')
        .map((d) => d.id),
    [documents, userAcknowledgments]
  );

  // Staff Info: Name, Position & Branch (strictly synced to the signed-in account, no cross-user defaults)
  const [staffName, setStaffName] = useState(() => currentUser?.displayName || '');
  const [staffPosition, setStaffPosition] = useState(() => currentUser?.position || '');
  const [staffBranch, setStaffBranch] = useState(() => currentUser?.branch || '');

  // Frame Simulation State (phone frame vs desktop)
  const [isPhoneFrame, setIsPhoneFrame] = useState(false);

  // Modals state
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const [pdfModalDoc, setPdfModalDoc] = useState<FoodSafetyDoc | null>(null);

  // Mandatory Confidentiality & Non-Disclosure Agreement Gatekeeper
  const [hasAgreedNDA, setHasAgreedNDA] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ld_training_hub_nda_accepted') === 'true';
    } catch {
      return false;
    }
  });

  // Welcome to Learning and Development Training Hub Pop-up from the start
  // Must remain open until the user accepts the Confidentiality & Non-Disclosure Agreement
  const [isWelcomeOpen, setIsWelcomeOpen] = useState<boolean>(() => {
    try {
      const agreed = localStorage.getItem('ld_training_hub_nda_accepted') === 'true';
      return !agreed;
    } catch {
      return true;
    }
  });

  // Confidentiality Agreement State (Required popup on every page viewed)
  const [pendingDocToView, setPendingDocToView] = useState<FoodSafetyDoc | null>(null);
  const [isConfidentialityOpen, setIsConfidentialityOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<'viewDoc' | 'viewPdf'>('viewDoc');
  const [storeLockDoc, setStoreLockDoc] = useState<FoodSafetyDoc | null>(null);
  const [processingPendingUid, setProcessingPendingUid] = useState<string | null>(null);

  // Load custom uploaded documents from Firestore / Express on mount
  const loadPortalCustomDocs = useCallback(async () => {
    try {
      const customDocs = await fetchServerCustomDocuments();
      if (customDocs.length > 0) {
        setDocuments((prev) => {
          const existingMap = new Map<string, FoodSafetyDoc>();
          for (const d of prev) existingMap.set(d.id, d);
          for (const cd of customDocs) existingMap.set(cd.id, cd);
          const merged = Array.from(existingMap.values());
          saveDocumentsToLocalStorage(merged);
          return merged;
        });
      }
    } catch (e) {
      console.error(e);
    }
  }, []);

  const loadPendingApprovals = useCallback(async () => {
    if (!isMasterAccount) {
      setPendingApprovalsCount(0);
      setPendingAccountsList([]);
      return;
    }
    try {
      const accounts = await fetchAllPortalAccounts();
      const pending = accounts.filter((a) => !isMasterAccountUser(a) && a.status === 'pending');
      setPendingApprovalsCount(pending.length);
      setPendingAccountsList(pending);
    } catch {
      // ignore
    }
  }, [isMasterAccount]);

  const isApprovedUser =
    !!currentUser &&
    (isMasterAccount || isItAccount || currentUser.status === 'approved');

  useEffect(() => {
    const unsubIt = subscribeToItPortalConfig((cfg) => {
      setItConfig(cfg);
    });
    return () => unsubIt();
  }, []);

  useEffect(() => {
    if (isApprovedUser) {
      loadPortalCustomDocs();
    }
  }, [isApprovedUser, loadPortalCustomDocs]);

  useEffect(() => {
    if (!currentUser) {
      setPendingApprovalsCount(0);
      setPendingAccountsList([]);
      return;
    }
    const unsub = subscribeToPortalAccounts((accounts) => {
      if (isMasterAccountUser(currentUser)) {
        const pending = accounts.filter((a) => !isMasterAccountUser(a) && a.status === 'pending');
        setPendingApprovalsCount(pending.length);
        setPendingAccountsList(pending);
      } else {
        setPendingApprovalsCount(0);
        setPendingAccountsList([]);
      }

      // If the Master Account updated this user's Name, Position, Branch, Role, or Status in the Hub, sync it immediately
      const matchedSelf = accounts.find(
        (a) =>
          a.uid === currentUser.uid ||
          a.email.toLowerCase() === currentUser.email.toLowerCase()
      );
      if (matchedSelf) {
        const normalizedSelf = normalizePortalUser({
          ...matchedSelf,
          role:
            currentUser.role === 'master' || matchedSelf.role === 'master'
              ? 'master'
              : matchedSelf.role,
          status:
            currentUser.role === 'master' ||
            matchedSelf.role === 'master' ||
            currentUser.status === 'approved' ||
            matchedSelf.status === 'approved'
              ? 'approved'
              : matchedSelf.status,
        });
        if (
          normalizedSelf.displayName !== currentUser.displayName ||
          normalizedSelf.position !== currentUser.position ||
          normalizedSelf.branch !== currentUser.branch ||
          normalizedSelf.status !== currentUser.status ||
          normalizedSelf.role !== currentUser.role ||
          normalizedSelf.examReadinessStatus !== currentUser.examReadinessStatus ||
          normalizedSelf.reviewQuizScore !== currentUser.reviewQuizScore
        ) {
          setCurrentUser((prev) =>
            prev
              ? {
                  ...prev,
                  displayName: normalizedSelf.displayName,
                  position: normalizedSelf.position,
                  branch: normalizedSelf.branch,
                  status: normalizedSelf.status,
                  role: normalizedSelf.role,
                  examReadinessStatus: normalizedSelf.examReadinessStatus,
                  reviewQuizScore: normalizedSelf.reviewQuizScore,
                  reviewQuizTotal: normalizedSelf.reviewQuizTotal,
                  reviewQuizPercentage: normalizedSelf.reviewQuizPercentage,
                  reviewQuizCompletedAt: normalizedSelf.reviewQuizCompletedAt,
                }
              : prev
          );
        }
      }
    });
    return () => unsub();
  }, [
    currentUser?.uid,
    currentUser?.email,
    currentUser?.role,
    currentUser?.displayName,
    currentUser?.position,
    currentUser?.branch,
    currentUser?.status,
  ]);

  // Verify user approval, role & profile status on mount
  useEffect(() => {
    if (currentUser) {
      if (isMasterAccountUser(currentUser) && (currentUser.role !== 'master' || currentUser.status !== 'approved')) {
        setCurrentUser(normalizePortalUser(currentUser));
      }
      checkCurrentAccountStatus(currentUser).then((updated) => {
        if (
          updated &&
          (updated.status !== currentUser.status ||
            updated.role !== currentUser.role ||
            updated.displayName !== currentUser.displayName ||
            updated.position !== currentUser.position ||
            updated.branch !== currentUser.branch ||
            updated.examReadinessStatus !== currentUser.examReadinessStatus ||
            updated.reviewQuizScore !== currentUser.reviewQuizScore)
        ) {
          setCurrentUser(normalizePortalUser(updated));
        }
      });
    }
  }, [currentUser?.uid]);

  // Strictly lock staffName, staffPosition & staffBranch to the signed-in account's recorded details
  useEffect(() => {
    if (currentUser) {
      setStaffName(currentUser.displayName || 'Staff Member');
      setStaffPosition(currentUser.position || 'Restaurant Staff');
      setStaffBranch(currentUser.branch || 'Jiangnan Hotpot - SM Mall of Asia');
    } else {
      setStaffName('');
      setStaffPosition('');
      setStaffBranch('');
    }
  }, [currentUser?.uid, currentUser?.displayName, currentUser?.position, currentUser?.branch]);

  // Load per-user SOP acknowledgments & bookmarks from server strictly scoped to signed-in UID
  useEffect(() => {
    let cancelled = false;
    if (!currentUser || !isApprovedUser) {
      setUserAcknowledgments({});
      setBookmarkedIds([]);
      setProgressSyncError(null);
      return;
    }

    // Clear previous account's in-memory progress immediately before loading the new UID
    setUserAcknowledgments({});
    setBookmarkedIds([]);
    setProgressSyncError(null);

    fetchMyUserProgress()
      .then((progress) => {
        if (cancelled) return;
        setUserAcknowledgments(progress.acknowledgments || {});
        setBookmarkedIds(progress.bookmarks || []);
      })
      .catch((err: any) => {
        if (cancelled) return;
        setProgressSyncError(err?.message || 'Unable to sync SOP sign-offs from server.');
      });

    return () => {
      cancelled = true;
    };
  }, [currentUser?.uid, isApprovedUser]);

  // Handlers
  const handleAuthenticated = (user: PortalUser) => {
    const normalized = normalizePortalUser(user);
    setUserAcknowledgments({});
    setBookmarkedIds([]);
    setProgressSyncError(null);
    setCurrentUser(normalized);
    setStaffName(normalized.displayName);
    setStaffPosition(normalized.position);
    setStaffBranch(normalized.branch);
    setIsAuthModalOpen(false);
    if (isItAccountUser(normalized)) {
      setActiveTab('it');
    }
    loadPortalCustomDocs();
  };

  const handleSignOut = async () => {
    await signOutPortalUser();
    setCurrentUser(null);
    setUserAcknowledgments({});
    setBookmarkedIds([]);
    setProgressSyncError(null);
    setStaffName('');
    setStaffPosition('');
    setStaffBranch('');
    setActiveTab('dashboard');
    setSelectedDoc(null);
  };

  const handleDocumentUploaded = (newDoc: FoodSafetyDoc) => {
    setDocuments((prev) => {
      const filtered = prev.filter((d) => d.id !== newDoc.id);
      const updated = [...filtered, newDoc];
      saveDocumentsToLocalStorage(updated);
      return updated;
    });
  };

  const handleDocumentDeleted = (docId: string) => {
    setDocuments((prev) => {
      const updated = prev.filter((d) => d.id !== docId);
      saveDocumentsToLocalStorage(updated);
      return updated;
    });
    if (selectedDoc?.id === docId) {
      setSelectedDoc(null);
    }
  };

  const handleToggleBookmark = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!currentUser || !isApprovedUser) return;
    const prevBookmarks = bookmarkedIds;
    const willBookmark = !prevBookmarks.includes(id);
    setProgressSyncError(null);
    setBookmarkedIds((prev) =>
      willBookmark ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((item) => item !== id)
    );
    try {
      const result = await setSopBookmark({ docId: id, bookmarked: willBookmark });
      setBookmarkedIds(result.bookmarks);
    } catch (err: any) {
      setBookmarkedIds(prevBookmarks);
      setProgressSyncError(err?.message || 'Could not save bookmark on the server.');
    }
  };

  const handleToggleRead = async (id: string) => {
    if (!currentUser || !isApprovedUser) return;
    const targetDoc = documents.find((d) => d.id === id);
    if (!targetDoc) return;

    const prevAcks = userAcknowledgments;
    const currentStatus = getSopAckStatus(targetDoc, prevAcks).status;
    const willAcknowledge = currentStatus !== 'current';

    setProgressSyncError(null);
    setUserAcknowledgments((prev) => {
      const next = { ...prev };
      if (willAcknowledge) {
        next[id] = {
          docId: id,
          docCode: targetDoc.code,
          revision: targetDoc.revision,
          acknowledgedAt: new Date().toISOString(),
        };
      } else {
        delete next[id];
      }
      return next;
    });

    try {
      const result = await setSopAcknowledgment({
        docId: id,
        docCode: targetDoc.code,
        revision: targetDoc.revision,
        acknowledged: willAcknowledge,
      });
      setUserAcknowledgments(result.acknowledgments);
    } catch (err: any) {
      setUserAcknowledgments(prevAcks);
      setProgressSyncError(err?.message || 'Could not save SOP sign-off on the server.');
    }
  };

  const handleAgreeNDA = () => {
    try {
      localStorage.setItem('ld_training_hub_nda_accepted', 'true');
      localStorage.setItem('ld_training_hub_nda_timestamp', new Date().toISOString());
    } catch (e) {
      console.error(e);
    }
    setHasAgreedNDA(true);
    setIsWelcomeOpen(false);
  };

  const handleQuickTTS = (doc: FoodSafetyDoc, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedDoc(doc);
    setActiveTab('audio');
  };

  // Confidentiality Gatekeeper: Required popup on every page / document viewed (unless disabled in IT Hub)
  const handleInitiateViewDoc = (doc: FoodSafetyDoc) => {
    if (itConfig.featureFlags && !itConfig.featureFlags.enableConfidentialityGatePopup) {
      setSelectedDoc(doc);
      return;
    }
    setPendingDocToView(doc);
    setPendingAction('viewDoc');
    setIsConfidentialityOpen(true);
  };

  const handleInitiateViewPdf = (doc: FoodSafetyDoc, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setStoreLockDoc(doc);
  };

  const handleAgreeConfidentiality = () => {
    if (pendingDocToView) {
      if (pendingAction === 'viewDoc') {
        setSelectedDoc(pendingDocToView);
      } else {
        setPdfModalDoc(pendingDocToView);
      }
    }
    setIsConfidentialityOpen(false);
    setPendingDocToView(null);
  };

  const handleCancelConfidentiality = () => {
    setIsConfidentialityOpen(false);
    setPendingDocToView(null);
  };

  // Deep full-text SOP search, weighted relevance ranking & structured sorting
  const filteredResults = useMemo(
    () =>
      searchAndSortSopDocuments(documents, {
        searchQuery,
        selectedType,
        selectedCategory,
        showOnlyBookmarks,
        showOnlyUnread,
        sortBy,
        bookmarkedIds,
        readDocIds,
      }),
    [
      documents,
      selectedType,
      selectedCategory,
      showOnlyBookmarks,
      showOnlyUnread,
      searchQuery,
      sortBy,
      bookmarkedIds,
      readDocIds,
    ]
  );

  const filteredDocuments = useMemo(
    () => filteredResults.map((item) => item.doc),
    [filteredResults]
  );

  // Catalog-wide & per-category SOP compliance metrics
  const catalogMetrics = useMemo(
    () => computeSopCatalogMetrics(documents, readDocIds),
    [documents, readDocIds]
  );

  // Document Counts
  const policiesCount = catalogMetrics.byType.policy;
  const sopsCount = catalogMetrics.byType.sop;
  const guidesCount = catalogMetrics.byType.guide;
  const checklistsCount = catalogMetrics.byType.checklist;
  const customUploadedCount = catalogMetrics.customCount;

  // STRICT PRIVATE HUB GATEKEEPER:
  // Zero hub content, headers, documents, or modals are rendered unless the user is signed in AND approved (or Master / IT Account)
  if (!isApprovedUser) {
    return (
      <AuthGateModal
        currentUser={currentUser}
        onAuthenticated={handleAuthenticated}
        onSignOut={handleSignOut}
        itConfig={itConfig}
        themeMode={themeMode}
        onToggleTheme={handleToggleTheme}
      />
    );
  }

  const firstName = (staffName || currentUser?.displayName || 'Team Member').trim().split(/\s+/)[0];

  return (
    <div className="min-h-screen bg-slate-100/70 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex justify-center selection:bg-red-700 selection:text-white transition-colors duration-200 print:block print:bg-white print:text-slate-900">
      {/* App Container - Full Corporate Workspace or Simulated Phone Frame */}
      <div
        className={`w-full transition-all duration-300 flex flex-col min-h-screen print:block print:max-w-none print:my-0 print:rounded-none print:border-0 print:shadow-none print:overflow-visible print:bg-white ${
          isPhoneFrame
            ? 'max-w-md my-4 rounded-[36px] border-[10px] border-slate-300 dark:border-slate-800 shadow-2xl overflow-hidden ring-1 ring-slate-200 dark:ring-slate-700/60 bg-slate-50 dark:bg-slate-950'
            : 'max-w-[1400px] bg-slate-50 dark:bg-slate-950 xl:border-x border-slate-200 dark:border-slate-800'
        }`}
      >
        {/* Header */}
        <div className="print:hidden">
        <AndroidHeader
          onSearchClick={() => {
            if (activeTab !== 'library') setActiveTab('library');
            const searchInput = document.getElementById('main-search-input');
            searchInput?.focus();
          }}
          bookmarksCount={bookmarkedIds.length}
          onBookmarksClick={() => {
            setActiveTab('library');
            setShowOnlyBookmarks((prev) => !prev);
          }}
          isPhoneFrame={isPhoneFrame}
          togglePhoneFrame={() => setIsPhoneFrame((prev) => !prev)}
          onOpenAssistant={() => setIsAssistantOpen(true)}
          onOpenWelcomeModal={() => setIsWelcomeOpen(true)}
          documents={documents}
          activeDoc={selectedDoc}
          onSelectDoc={(d) => handleInitiateViewDoc(d)}
          currentUser={currentUser}
          activeTab={activeTab}
          itConfig={itConfig}
          onOpenMasterHub={() => {
            setSelectedDoc(null);
            setActiveTab('master');
          }}
          onOpenMasterHubSection={(section) => {
            setSelectedDoc(null);
            setInitialMasterSection(section);
            setActiveTab('master');
          }}
          onOpenItHub={() => {
            setSelectedDoc(null);
            setActiveTab('it');
          }}
          onOpenItHubSection={(section) => {
            setSelectedDoc(null);
            setInitialItSection(section);
            setActiveTab('it');
          }}
          onOpenAuthModal={() => setIsAuthModalOpen(true)}
          onSignOut={handleSignOut}
          pendingApprovalsCount={pendingApprovalsCount}
          themeMode={themeMode}
          onToggleTheme={handleToggleTheme}
        />
        </div>

        {/* Workspace Body: Persistent Desktop Sidebar + Main Content Viewport */}
        <div className="flex-1 flex min-h-0 print:block">
          {!isPhoneFrame && (
            <div className="print:hidden">
            <CorporateSidebarNav
              activeTab={activeTab}
              onTabChange={(tab) => {
                setSelectedDoc(null);
                setActiveTab(tab);
              }}
              totalDocsCount={documents.length}
              isMasterAccount={isMasterAccount}
              isItAccount={isItAccount}
              pendingApprovalsCount={pendingApprovalsCount}
              featureFlags={itConfig.featureFlags}
              readCount={readDocIds.length}
              isExamReady={currentUser?.examReadinessStatus === 'ready_for_head_office_exam'}
            />
            </div>
          )}

          <main className="flex-1 min-w-0 overflow-y-auto print:overflow-visible">
          {/* If a document is selected, render DocumentViewer */}
          {selectedDoc ? (
            <DocumentViewer
              doc={selectedDoc}
              onBack={() => setSelectedDoc(null)}
              isBookmarked={bookmarkedIds.includes(selectedDoc.id)}
              onToggleBookmark={handleToggleBookmark}
              isRead={readDocIds.includes(selectedDoc.id)}
              ackStatus={getSopAckStatus(selectedDoc, userAcknowledgments).status}
              ackRecord={userAcknowledgments[selectedDoc.id]}
              onToggleRead={handleToggleRead}
              staffName={staffName}
              staffPosition={staffPosition}
              staffBranch={staffBranch}
              onOpenPdfModal={(d) => handleInitiateViewPdf(d)}
              allDocuments={documents}
              onSelectDoc={(d) => handleInitiateViewDoc(d)}
            />
          ) : (
            <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
              {/* COMPACT FORMAL TRAINEE SESSION STRIP */}
              {currentUser && activeTab !== 'dashboard' && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0 flex-wrap text-slate-600 dark:text-slate-300">
                    <span className="font-semibold text-red-700 dark:text-red-400">
                      Hi, {firstName}!
                    </span>
                    <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                    <span className="font-semibold text-slate-900 dark:text-white truncate">{staffName}</span>
                    <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                    <span className="truncate">{staffPosition}</span>
                    <span className="text-slate-300 dark:text-slate-700 hidden md:inline" aria-hidden="true">·</span>
                    <span className="text-slate-500 dark:text-slate-400 hidden md:inline truncate">{staffBranch}</span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {currentUser.examReadinessStatus === 'ready_for_head_office_exam' ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-semibold whitespace-nowrap">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Ready for Head Office Exam</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActiveTab('audit')}
                        className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400 hover:underline font-semibold cursor-pointer whitespace-nowrap"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>50-Q Review Quiz Pending</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* IT HUB SYSTEM NOTICE / MAINTENANCE BANNER */}
              {itConfig.maintenanceBanner && (
                <div className="bg-amber-50 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-500/60 rounded-2xl px-4 py-2.5 flex items-center gap-2.5 text-xs text-amber-900 dark:text-amber-200 shadow-sm">
                  <Megaphone className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="font-semibold">{itConfig.maintenanceBanner}</span>
                </div>
              )}

              {/* LIVE INCOMING STAFF ACCOUNT APPROVAL REQUESTS BANNER FOR MASTER ACCOUNT */}
              {isMasterAccount &&
                pendingAccountsList.length > 0 &&
                activeTab !== 'master' && (
                  <div className="bg-gradient-to-r from-amber-50 via-white to-amber-50 dark:from-amber-950/90 dark:via-slate-900 dark:to-amber-950/80 border-2 border-amber-400 dark:border-amber-500/70 rounded-3xl p-4 shadow-lg dark:shadow-xl space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-400 flex items-center justify-center shrink-0">
                          <UserCheck className="w-5 h-5 text-amber-700 dark:text-amber-400" />
                        </div>
                        <div>
                          <span className="text-[10px] font-mono font-black uppercase tracking-wider text-amber-700 dark:text-amber-300 block">
                            LIVE APPROVAL QUEUE · {pendingAccountsList.length} REQUEST
                            {pendingAccountsList.length > 1 ? 'S' : ''} AWAITING MASTER APPROVAL
                          </span>
                          <h3 className="text-sm font-black text-slate-900 dark:text-white">
                            Incoming Staff Account Creation Request{pendingAccountsList.length > 1 ? 's' : ''}
                          </h3>
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          setInitialMasterSection('approvals');
                          setActiveTab('master');
                        }}
                        className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 dark:bg-slate-950 dark:hover:bg-slate-800 border border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-300 font-bold text-xs cursor-pointer self-start sm:self-center"
                      >
                        View All in Master Hub ({pendingAccountsList.length})
                      </button>
                    </div>

                    <div className="space-y-2">
                      {pendingAccountsList.slice(0, 3).map((reqAcc) => (
                        <div
                          key={reqAcc.uid}
                          className="p-3 rounded-2xl bg-white dark:bg-slate-950/90 border border-amber-200 dark:border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                                {reqAcc.displayName}
                              </span>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-600/60 text-[10px] font-mono font-bold">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                <span>
                                  Confidentiality Agreement: Accepted (&quot;{reqAcc.ndaSignature || 'I AGREE'}&quot;)
                                </span>
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono text-slate-800 dark:text-slate-200">{reqAcc.email}</span>
                              <span>·</span>
                              <span>{reqAcc.position}</span>
                              <span>·</span>
                              <span>{reqAcc.branch}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              disabled={processingPendingUid === reqAcc.uid}
                              onClick={async () => {
                                setProcessingPendingUid(reqAcc.uid);
                                setPendingAccountsList((prev) => {
                                  const next = prev.filter((a) => a.uid !== reqAcc.uid);
                                  setPendingApprovalsCount(next.length);
                                  return next;
                                });
                                try {
                                  const updated = await updateAccountApprovalStatus(
                                    reqAcc,
                                    'approved'
                                  );
                                  const rem = updated.filter(
                                    (a) => !isMasterAccountUser(a) && a.status === 'pending'
                                  );
                                  setPendingApprovalsCount(rem.length);
                                  setPendingAccountsList(rem);
                                } finally {
                                  setProcessingPendingUid(null);
                                }
                              }}
                              className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-black text-xs flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>
                                {processingPendingUid === reqAcc.uid
                                  ? 'Approving...'
                                  : 'Approve Account'}
                              </span>
                            </button>
                            <button
                              disabled={processingPendingUid === reqAcc.uid}
                              onClick={async () => {
                                setProcessingPendingUid(reqAcc.uid);
                                setPendingAccountsList((prev) => {
                                  const next = prev.filter((a) => a.uid !== reqAcc.uid);
                                  setPendingApprovalsCount(next.length);
                                  return next;
                                });
                                try {
                                  const updated = await updateAccountApprovalStatus(
                                    reqAcc,
                                    'rejected'
                                  );
                                  const rem = updated.filter(
                                    (a) => !isMasterAccountUser(a) && a.status === 'pending'
                                  );
                                  setPendingApprovalsCount(rem.length);
                                  setPendingAccountsList(rem);
                                } finally {
                                  setProcessingPendingUid(null);
                                }
                              }}
                              className="px-2.5 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 dark:bg-red-950 dark:hover:bg-red-900 disabled:opacity-50 dark:text-red-200 dark:border-red-800/60 font-semibold text-xs flex items-center gap-1 cursor-pointer"
                            >
                              <UserX className="w-3.5 h-3.5" />
                              <span>
                                {processingPendingUid === reqAcc.uid ? 'Updating...' : 'Decline'}
                              </span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {/* TAB 0: DASHBOARD (PERSONALIZED GREETING + METRICS + QUICK LAUNCH) */}
              {activeTab === 'dashboard' && (
                <DashboardView
                  currentUser={currentUser}
                  staffName={staffName}
                  staffPosition={staffPosition}
                  staffBranch={staffBranch}
                  documents={documents}
                  readDocIds={readDocIds}
                  bookmarkedIds={bookmarkedIds}
                  isMasterAccount={isMasterAccount}
                  isItAccount={isItAccount}
                  pendingApprovalsCount={pendingApprovalsCount}
                  itConfig={itConfig}
                  themeMode={themeMode}
                  onToggleTheme={handleToggleTheme}
                  onNavigateTab={(tab) => {
                    setSelectedDoc(null);
                    setActiveTab(tab);
                  }}
                  onLaunchGame={(mode) => {
                    setFocusedGameDoc(null);
                    setActiveGameMode(mode);
                    if (mode === 'fullgame') setIsFullGameViewport(true);
                    setActiveTab('game');
                  }}
                  onOpenDoc={(d) => handleInitiateViewDoc(d)}
                  onQuickTTS={(d, e) => handleQuickTTS(d, e)}
                  onOpenMasterApprovals={() => {
                    setInitialMasterSection('approvals');
                    setActiveTab('master');
                  }}
                  onOpenBookmarksInLibrary={() => {
                    setShowOnlyBookmarks(true);
                    setActiveTab('library');
                  }}
                />
              )}

              {/* TAB 1: STANDARDS LIBRARY */}
              {activeTab === 'library' && (
                <div className="space-y-6">
                  {/* Formal Standards Repository Header */}
                  <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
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
                              Imperial Kitchen Group Inc.
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>Controlled Document Repository</span>
                            {isMasterAccount && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-amber-700 dark:text-amber-400 font-semibold">
                                  Administrator Mode
                                </span>
                              </>
                            )}
                          </div>
                          <h1
                            className="font-editorial text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight"
                            style={{ textWrap: 'balance' }}
                          >
                            Food Safety &amp; Operations Standards Library
                          </h1>
                          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
                            Official Standard Operating Procedures, quality assurance policies, and station checklists for Jiangnan Hotpot restaurants, commissaries, and logistics.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        {isMasterAccount && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('master')}
                            className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>Manage SOPs</span>
                            {pendingApprovalsCount > 0 && (
                              <span className="font-mono text-[11px] tabular-nums">
                                ({pendingApprovalsCount})
                              </span>
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setIsWelcomeOpen(true)}
                          className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                          <span>L&amp;D Charter &amp; NDA</span>
                        </button>
                      </div>
                    </div>

                    {/* Clean Horizontal Repository Summary Strip */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 pt-4 border-t border-slate-200 dark:border-slate-800">
                      <div className="py-2 sm:py-0 sm:pr-4">
                        <div className="text-xs text-slate-500 dark:text-slate-400">Station Checklists</div>
                        <div className="text-lg font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
                          {checklistsCount} Active
                        </div>
                      </div>
                      <div className="py-2 sm:py-0 sm:px-4">
                        <div className="text-xs text-slate-500 dark:text-slate-400">QA Policies</div>
                        <div className="text-lg font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
                          {policiesCount} Active
                        </div>
                      </div>
                      <div className="py-2 sm:py-0 sm:px-4">
                        <div className="text-xs text-slate-500 dark:text-slate-400">SOPs &amp; Guides</div>
                        <div className="text-lg font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
                          {sopsCount + guidesCount} Controlled
                        </div>
                      </div>
                      <div className="py-2 sm:py-0 sm:pl-4">
                        <div className="text-xs text-slate-500 dark:text-slate-400">Reviewed by You</div>
                        <div className="text-lg font-bold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums mt-0.5">
                          {readDocIds.length} / {documents.length}
                        </div>
                      </div>
                    </div>

                    {/* Formal Interactive Training Modules Row */}
                    {itConfig.featureFlags.enableTrainingGamesTab && (
                      <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Interactive Competency Modules
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setFocusedGameDoc(null);
                              setActiveGameMode('fullgame');
                              setIsFullGameViewport(true);
                              setActiveTab('game');
                            }}
                            className="text-left p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-red-700/60 dark:hover:border-amber-500/60 bg-slate-50/70 dark:bg-slate-950/60 transition-colors flex items-center justify-between gap-3 cursor-pointer group"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-mono text-red-700 dark:text-amber-400 font-semibold">
                                BOH Assessment · 3 Tiers
                              </div>
                              <div className="text-sm font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                                Food Safety Spin Assessment
                              </div>
                            </div>
                            <span className="text-xs font-semibold text-red-700 dark:text-amber-400 group-hover:underline whitespace-nowrap shrink-0">
                              Launch →
                            </span>
                          </button>

                          {itConfig.featureFlags.enableReceptionistSimulator && (
                            <button
                              type="button"
                              onClick={() => {
                                setFocusedGameDoc(null);
                                setActiveGameMode('receptionist');
                                setActiveTab('game');
                              }}
                              className="text-left p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-red-700/60 dark:hover:border-amber-500/60 bg-slate-50/70 dark:bg-slate-950/60 transition-colors flex items-center justify-between gap-3 cursor-pointer group"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-mono text-slate-500 dark:text-slate-400 font-semibold">
                                  FOH &amp; Station Drill
                                </div>
                                <div className="text-sm font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                                  Station Checklist Simulator
                                </div>
                              </div>
                              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 group-hover:underline whitespace-nowrap shrink-0">
                                Launch →
                              </span>
                            </button>
                          )}

                          {itConfig.featureFlags.enableHazardArcadeGame && (
                            <button
                              type="button"
                              onClick={() => {
                                setFocusedGameDoc(null);
                                setActiveGameMode('hazard');
                                setActiveTab('game');
                              }}
                              className="text-left p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-red-700/60 dark:hover:border-amber-500/60 bg-slate-50/70 dark:bg-slate-950/60 transition-colors flex items-center justify-between gap-3 cursor-pointer group"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-mono text-slate-500 dark:text-slate-400 font-semibold">
                                  Visual QA Audit
                                </div>
                                <div className="text-sm font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                                  BOH Hazard Inspection Drill
                                </div>
                              </div>
                              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 group-hover:underline whitespace-nowrap shrink-0">
                                Launch →
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Custom Modules Deployed via IT Administration */}
                    {(itConfig.customFeatures || []).filter((f) => f.enabled).length > 0 && (
                      <div className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {(itConfig.customFeatures || [])
                          .filter((f) => f.enabled)
                          .map((feat) => {
                            const mapTargetTab = (target?: string): TabType => {
                              if (target === 'quick-ref') return 'quickref';
                              if (target === 'games') return 'game';
                              if (target === 'audio') return 'audio';
                              if (target === 'quiz') return 'audit';
                              if (target === 'ai') return 'assistant';
                              return 'library';
                            };
                            return (
                              <div
                                key={feat.id}
                                className="flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950/60 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800"
                              >
                                <div className="min-w-0 space-y-0.5">
                                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                                    {feat.badge}
                                  </div>
                                  <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                    {feat.title}
                                  </div>
                                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                                    {feat.description}
                                  </p>
                                </div>
                                {feat.actionLabel && (
                                  <button
                                    type="button"
                                    onClick={() => setActiveTab(mapTargetTab(feat.targetTab))}
                                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold shrink-0 cursor-pointer whitespace-nowrap"
                                  >
                                    {feat.actionLabel}
                                  </button>
                                )}
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </section>

                  {/* Formal Segmented Document Type Filter Bar */}
                  <div className="space-y-2.5">
                    <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto max-w-full no-scrollbar text-xs">
                      <button
                        type="button"
                        onClick={() => setSelectedType('all')}
                        className={`px-3 py-1.5 rounded-md font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                          selectedType === 'all'
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        All Standards ({documents.length})
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedType('checklist')}
                        className={`px-3 py-1.5 rounded-md font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                          selectedType === 'checklist'
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Station Checklists ({checklistsCount})
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedType('policy')}
                        className={`px-3 py-1.5 rounded-md font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                          selectedType === 'policy'
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Policies ({policiesCount})
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedType('sop')}
                        className={`px-3 py-1.5 rounded-md font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                          selectedType === 'sop'
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        SOPs ({sopsCount})
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedType('guide')}
                        className={`px-3 py-1.5 rounded-md font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                          selectedType === 'guide'
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Guides ({guidesCount})
                      </button>
                    </div>

                    {/* Clean Category Filter Row with Reviewed Progress Counters */}
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
                      {[
                        'All',
                        'Station Checklists',
                        'Temperature & Cold Chain',
                        'Sanitation & Pest',
                        'Allergens & Health',
                        'Receiving & Storage',
                        'Operations & Maintenance',
                        'Uniform & Visitor',
                        'Corporate & Quality',
                      ].map((cat) => {
                        const catStat =
                          cat === 'All'
                            ? { read: catalogMetrics.readCount, total: catalogMetrics.total }
                            : catalogMetrics.byCategory[cat];
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setSelectedCategory(cat as DepartmentCategory)}
                            className={`px-2.5 py-1 rounded-md whitespace-nowrap text-xs font-medium transition-colors cursor-pointer border inline-flex items-center gap-1.5 ${
                              selectedCategory === cat
                                ? 'bg-red-700 text-white border-red-700'
                                : 'bg-white text-slate-600 hover:text-slate-900 border-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:hover:text-slate-200 dark:border-slate-800'
                            }`}
                          >
                            <span>{cat}</span>
                            {catStat && catStat.total > 0 && (
                              <span
                                className={`font-mono text-[10px] tabular-nums ${
                                  selectedCategory === cat
                                    ? 'text-red-100'
                                    : 'text-slate-400 dark:text-slate-500'
                                }`}
                              >
                                {catStat.read}/{catStat.total}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Active Filters Bar */}
                  {(showOnlyBookmarks || showOnlyUnread) && (
                    <div className="flex items-center gap-2 p-2 rounded-xl bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-xs">
                      <span className="text-slate-600 dark:text-slate-400">Active Filters:</span>
                      {showOnlyBookmarks && (
                        <span className="flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/40">
                          <Bookmark className="w-3 h-3 fill-amber-500 dark:fill-amber-300" /> Bookmarked Only
                          <button onClick={() => setShowOnlyBookmarks(false)}>
                            <X className="w-3 h-3 ml-1" />
                          </button>
                        </span>
                      )}
                      {showOnlyUnread && (
                        <span className="flex items-center gap-1 px-2 py-0.5 rounded bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800/40">
                          Unreviewed Only
                          <button onClick={() => setShowOnlyUnread(false)}>
                            <X className="w-3 h-3 ml-1" />
                          </button>
                        </span>
                      )}
                    </div>
                  )}

                  {/* Document Grid / List */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 px-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span>
                          Showing <strong className="text-slate-900 dark:text-white">{filteredDocuments.length}</strong> of {documents.length} compliance documents
                        </span>
                        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                        <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                          {catalogMetrics.completionPercent}% Current ({catalogMetrics.readCount}/{catalogMetrics.total})
                        </span>
                        {outdatedDocIds.length > 0 && (
                          <>
                            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                            <button
                              type="button"
                              onClick={() => setShowOnlyUnread(true)}
                              className="font-mono text-[11px] text-amber-700 dark:text-amber-400 font-bold hover:underline cursor-pointer"
                            >
                              {outdatedDocIds.length} Need Re-sign
                            </button>
                          </>
                        )}
                        {progressSyncError && (
                          <span className="text-[11px] text-red-700 dark:text-red-400 font-medium">
                            ({progressSyncError})
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <label className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                          <ArrowUpDown className="w-3 h-3 text-slate-400" />
                          <select
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value as SopSortOption)}
                            aria-label="Sort compliance documents"
                            className="bg-transparent focus:outline-none cursor-pointer text-[11px] font-semibold text-slate-800 dark:text-slate-200"
                          >
                            <option value="smart" className="dark:bg-slate-900">Sort: Smart / Relevance</option>
                            <option value="code_asc" className="dark:bg-slate-900">Sort: Code (A–Z)</option>
                            <option value="effective_desc" className="dark:bg-slate-900">Sort: Newest Effective</option>
                            <option value="revision_desc" className="dark:bg-slate-900">Sort: Highest Revision</option>
                            <option value="unread_first" className="dark:bg-slate-900">Sort: Unread First</option>
                            <option value="title_asc" className="dark:bg-slate-900">Sort: Title (A–Z)</option>
                          </select>
                        </label>

                        <button
                          type="button"
                          onClick={() => setShowOnlyUnread((p) => !p)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                            showOnlyUnread
                              ? 'bg-red-50 border-red-300 text-red-700 dark:bg-red-950/60 dark:border-red-800 dark:text-red-300'
                              : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {showOnlyUnread ? 'Show All Docs' : 'Filter Unread'}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            exportSopRegisterCsv(filteredDocuments, readDocIds, bookmarkedIds, {
                              staffName,
                              branch: staffBranch,
                              acknowledgments: userAcknowledgments,
                            })
                          }
                          disabled={filteredDocuments.length === 0}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                          title="Export the currently filtered SOP register as a QA audit CSV spreadsheet"
                        >
                          <Download className="w-3 h-3 text-red-700 dark:text-red-400" />
                          <span>Export CSV</span>
                        </button>
                      </div>
                    </div>

                    {filteredResults.length > 0 ? (
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {filteredResults.map(({ doc, matchSource, matchSnippet }) => {
                            const ackInfo = getSopAckStatus(doc, userAcknowledgments);
                            return (
                              <DocumentCard
                                key={doc.id}
                                doc={doc}
                                onSelect={(d) => handleInitiateViewDoc(d)}
                                isBookmarked={bookmarkedIds.includes(doc.id)}
                                onToggleBookmark={handleToggleBookmark}
                                isRead={ackInfo.status === 'current'}
                                ackStatus={ackInfo.status}
                                ackRecord={ackInfo.record}
                                onQuickTTS={handleQuickTTS}
                                onOpenPdf={handleInitiateViewPdf}
                                matchSource={matchSource}
                                matchSnippet={matchSnippet}
                              />
                            );
                          })}
                        </div>

                        {/* Related Documents in Same Category when searching */}
                        {searchQuery.trim() && (() => {
                          const matchedIds = new Set(filteredDocuments.map((d) => d.id));
                          const matchedCategories = new Set(filteredDocuments.map((d) => d.category));
                          const relatedInCat = documents
                            .filter((d) => !matchedIds.has(d.id) && matchedCategories.has(d.category))
                            .slice(0, 4);
                          if (relatedInCat.length === 0) return null;
                          return (
                            <div className="bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2.5">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-slate-900 dark:text-slate-200">
                                  Related Documents in Same Category
                                </span>
                                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                                  Based on your search results
                                </span>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {relatedInCat.map((rel) => (
                                  <button
                                    key={rel.id}
                                    onClick={() => handleInitiateViewDoc(rel)}
                                    className="text-left p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-950/80 dark:hover:bg-slate-800/80 border border-slate-200 dark:border-slate-800 hover:border-red-400 dark:hover:border-red-500/40 transition-all flex items-center justify-between gap-2"
                                  >
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-[10px] font-mono font-bold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 px-1.5 py-0.5 rounded border border-red-200 dark:border-red-800/50">
                                          {rel.code}
                                        </span>
                                        <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                          {rel.category}
                                        </span>
                                      </div>
                                      <p className="text-xs font-bold text-slate-900 dark:text-slate-200 truncate mt-1">
                                        {rel.title}
                                      </p>
                                    </div>
                                    <FileText className="w-4 h-4 text-slate-400 dark:text-slate-500 flex-shrink-0" />
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    ) : (
                      <div className="text-center py-12 bg-white dark:bg-slate-900/40 border border-dashed border-slate-300 dark:border-slate-800 rounded-3xl p-6 space-y-3">
                        <BookOpen className="w-10 h-10 text-slate-400 dark:text-slate-600 mx-auto" />
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">No documents matched your search</h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                          Try adjusting your search terms or clearing category filters.
                        </p>
                        <button
                          onClick={() => {
                            setSearchQuery('');
                            setSelectedType('all');
                            setSelectedCategory('All');
                            setShowOnlyBookmarks(false);
                            setShowOnlyUnread(false);
                          }}
                          className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs dark:text-slate-200 font-semibold"
                        >
                          Reset Filters
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: QUICK REFERENCE */}
              {activeTab === 'quickref' && <QuickReferenceView />}

              {/* TAB: TRAINING GAMES (ALL-DATA FSCO SHIFT COMMANDER + STATION CHECKLIST GAME + 8-BIT SPOT THE HAZARD) */}
              {activeTab === 'game' && (
                <div className="space-y-4">
                  {/* Formal Training Drills Switcher Bar */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveGameMode('fullgame');
                        setIsFullGameViewport(true);
                      }}
                      className={`flex-1 py-2.5 px-3.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                        activeGameMode === 'fullgame'
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <img
                        src="./assets/aistudio/JN_HOTPOT_LOGO_d76d212e.webp"
                        alt="Jiangnan Hotpot Logo"
                        className="w-4 h-4 rounded object-contain shrink-0"
                      />
                      <span>BOH Food Safety Spin Assessment</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveGameMode('receptionist')}
                      className={`flex-1 py-2.5 px-3.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                        activeGameMode === 'receptionist'
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <ClipboardCheck className="w-4 h-4 shrink-0" />
                      <span>
                        Station Checklist Simulator{customUploadedCount > 0 ? ` (+${customUploadedCount})` : ''}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveGameMode('hazard')}
                      className={`flex-1 py-2.5 px-3.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                        activeGameMode === 'hazard'
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Gamepad2 className="w-4 h-4 shrink-0" />
                      <span>
                        BOH Hazard Inspection Drill ({customUploadedCount > 0 ? '5 Rooms' : 'BOH'})
                      </span>
                    </button>
                  </div>

                  {activeGameMode === 'fullgame' ? (
                    <FullDataComplianceGame
                      documents={documents}
                      staffName={staffName}
                      staffPosition={staffPosition}
                      staffBranch={staffBranch}
                      onOpenDoc={(d) => handleInitiateViewDoc(d)}
                      onExitShell={() => {
                        setIsFullGameViewport(false);
                        setActiveTab('library');
                      }}
                      isFullViewport={isFullGameViewport}
                      onToggleFullViewport={(full) => setIsFullGameViewport(full)}
                    />
                  ) : activeGameMode === 'receptionist' ? (
                    <ReceptionistChecklistGame
                      documents={documents}
                      staffName={staffName}
                      staffPosition={staffPosition}
                      staffBranch={staffBranch}
                      onOpenDoc={(d) => handleInitiateViewDoc(d)}
                      initialFocusDoc={focusedGameDoc}
                    />
                  ) : (
                    <SpotTheHazardGame
                      documents={documents}
                      staffName={staffName}
                      staffPosition={staffPosition}
                      staffBranch={staffBranch}
                      onOpenDoc={(d) => handleInitiateViewDoc(d)}
                      initialFocusDoc={focusedGameDoc}
                    />
                  )}
                </div>
              )}

              {/* TAB 3: AUDIO READER (GEMINI 3.8 FLASH TTS) */}
              {activeTab === 'audio' && (
                <AudioReaderPanel
                  documents={documents}
                  selectedDoc={selectedDoc}
                  onSelectDoc={(d) => setSelectedDoc(d)}
                />
              )}

              {/* TAB 4: 50-QUESTION ALL-SOP REVIEW QUIZ */}
              {activeTab === 'audit' && (
                <StaffQuizAudit
                  documents={documents}
                  readDocIds={readDocIds}
                  staffName={staffName}
                  staffEmail={currentUser?.email}
                  staffPosition={staffPosition}
                  staffBranch={staffBranch}
                  currentUser={currentUser}
                  onOpenDoc={(d) => handleInitiateViewDoc(d)}
                  onOpenWelcomeModal={() => setIsWelcomeOpen(true)}
                  isMasterAccount={isMasterAccount}
                  onOpenMasterHub={() => setActiveTab('master')}
                  onReviewQuizCompleted={(updated) => setCurrentUser(updated)}
                />
              )}

              {/* TAB 5: AI COMPLIANCE ASSISTANT */}
              {activeTab === 'assistant' && (
                <ComplianceAssistantView
                  activeDoc={aiFocusDoc || selectedDoc}
                  documents={documents}
                  onOpenDoc={(id) => {
                    const found = documents.find((d) => d.id === id);
                    if (found) handleInitiateViewDoc(found);
                  }}
                />
              )}

              {/* TAB 6: MASTER ACCOUNT HUB (UPLOAD SOPs/POLICIES/GUIDES/CHECKLISTS + APPROVE STAFF) */}
              {activeTab === 'master' && currentUser && (
                <MasterAdminHubView
                  currentUser={currentUser}
                  documents={documents}
                  onAddOrUpdateCustomDoc={handleDocumentUploaded}
                  onDeleteCustomDoc={handleDocumentDeleted}
                  initialSection={initialMasterSection}
                  onClearInitialSection={() => setInitialMasterSection(null)}
                  itConfig={itConfig}
                  onOpenItHub={() => setActiveTab('it')}
                  onOpenDoc={(d) => handleInitiateViewDoc(d)}
                  onLaunchGameWithDoc={(mode, doc) => {
                    setFocusedGameDoc(doc);
                    setActiveGameMode(mode);
                    setActiveTab('game');
                  }}
                  onLaunchAIWithDoc={(doc) => {
                    setAiFocusDoc(doc);
                    setActiveTab('assistant');
                  }}
                  onAccountsChanged={(pendingCount) => setPendingApprovalsCount(pendingCount)}
                  onAccountProfileUpdated={(updatedAcc) => {
                    if (
                      currentUser &&
                      (updatedAcc.uid === currentUser.uid ||
                        updatedAcc.email.toLowerCase() === currentUser.email.toLowerCase())
                    ) {
                      setCurrentUser((prev) =>
                        prev
                          ? normalizePortalUser({
                              ...prev,
                              displayName: updatedAcc.displayName,
                              position: updatedAcc.position,
                              branch: updatedAcc.branch,
                            })
                          : prev
                      );
                      setStaffName(updatedAcc.displayName);
                      setStaffPosition(updatedAcc.position);
                      setStaffBranch(updatedAcc.branch);
                    }
                  }}
                />
              )}

              {/* TAB 7: IT HUB CONSOLE (ADD/REMOVE FEATURES, EDIT BRANCHES & POSITIONS, TROUBLESHOOTING) */}
              {activeTab === 'it' && currentUser && (
                <ItAdminHubView
                  currentUser={currentUser}
                  itConfig={itConfig}
                  onItConfigChanged={(nextCfg) => setItConfig(nextCfg)}
                  initialSection={initialItSection}
                />
              )}
            </div>
          )}
          </main>
        </div>

        {/* Bottom Navigation (Hidden on Desktop when Sidebar is active; visible on Mobile & Phone Preview) */}
        <div className="print:hidden">
        <AndroidBottomNav
          activeTab={activeTab}
          onTabChange={(tab) => {
            setSelectedDoc(null);
            setActiveTab(tab);
          }}
          totalDocsCount={documents.length}
          isMasterAccount={isMasterAccount}
          isItAccount={isItAccount}
          pendingApprovalsCount={pendingApprovalsCount}
          featureFlags={itConfig.featureFlags}
          hideOnDesktop={!isPhoneFrame}
        />
        </div>

        {/* AI Compliance Assistant Modal */}
        <ComplianceAssistantModal
          isOpen={isAssistantOpen}
          onClose={() => setIsAssistantOpen(false)}
          activeDoc={aiFocusDoc || selectedDoc}
          documents={documents}
          onOpenDoc={(id) => {
            const found = documents.find((d) => d.id === id);
            if (found) handleInitiateViewDoc(found);
          }}
        />

        {/* Source PDF Preview Modal (Maintained for emergency admin fallback) */}
        {pdfModalDoc && (
          <PdfViewerModal
            doc={pdfModalDoc}
            onClose={() => setPdfModalDoc(null)}
          />
        )}

        {/* Store Document Lock Modal: "Actual document viewing is via store documents" */}
        <StoreDocumentLockModal
          isOpen={!!storeLockDoc}
          doc={storeLockDoc}
          onClose={() => setStoreLockDoc(null)}
          onReadDigitalText={() => {
            if (storeLockDoc) {
              handleInitiateViewDoc(storeLockDoc);
            }
            setStoreLockDoc(null);
          }}
        />

        {/* Confidentiality Agreement Gatekeeper Popup on every page viewed */}
        <ConfidentialityPopup
          doc={pendingDocToView}
          isOpen={isConfidentialityOpen}
          onAgree={handleAgreeConfidentiality}
          onCancel={handleCancelConfidentiality}
        />

        {/* Welcome to Learning and Development Training Hub Modal (Agreement required before entering) */}
        <WelcomeTrainingHubModal
          isOpen={isWelcomeOpen || !hasAgreedNDA}
          onClose={() => {
            if (hasAgreedNDA) {
              setIsWelcomeOpen(false);
            }
          }}
          hasAgreedNDA={hasAgreedNDA}
          onAgreeNDA={handleAgreeNDA}
          onSwitchAccount={() => {
            setIsWelcomeOpen(false);
            setIsAuthModalOpen(true);
          }}
          onSignOut={handleSignOut}
        />

        {/* Account Switch / Re-Auth Modal when opened from header */}
        {isAuthModalOpen && (
          <AuthGateModal
            currentUser={currentUser}
            onAuthenticated={handleAuthenticated}
            onSignOut={handleSignOut}
            onClose={() => setIsAuthModalOpen(false)}
            itConfig={itConfig}
            themeMode={themeMode}
            onToggleTheme={handleToggleTheme}
          />
        )}
      </div>
    </div>
  );
}

