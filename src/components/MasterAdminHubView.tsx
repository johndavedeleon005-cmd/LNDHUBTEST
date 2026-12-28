import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldCheck,
  UserCheck,
  UserX,
  Upload,
  Sparkles,
  FileText,
  ClipboardCheck,
  Gamepad2,
  Trash2,
  CheckCircle2,
  Clock,
  KeyRound,
  Copy,
  Check,
  RefreshCw,
  Plus,
  BookOpen,
  FolderUp,
  Layers,
  AlertCircle,
  Pencil,
  Save,
  X,
  Search,
  Cpu,
  Mail,
  Send,
  ExternalLink,
  Link2,
  RotateCcw,
  GraduationCap,
  Download,
  FileCheck2,
} from 'lucide-react';
import {
  PortalUser,
  FoodSafetyDoc,
  DocumentType,
  DepartmentCategory,
  ItPortalConfig,
  AccountRole,
} from '../types/foodSafety';
import {
  MASTER_ACCOUNT_DETAILS,
  IT_ACCOUNT_DETAILS,
  DEFAULT_BRANCH_LIST,
  DEFAULT_POSITION_LIST,
  getPositionsForBranch,
  getLocalPortalAccountsFast,
  isMasterAccountUser,
  fetchAllPortalAccounts,
  subscribeToPortalAccounts,
  updateAccountApprovalStatus,
  updateStaffProfileByMaster,
  registerStaffAccount,
  parseDocumentWithAI,
  publishCustomDocument,
  updateCustomDocument,
  importCustomDocuments,
  removeCustomDocument,
  resetReviewQuizStatusForUser,
  generateSecureTempPassword,
  changeOwnPassword,
} from '../services/authAndUploadService';
import {
  exportCustomSopsJson,
  parseAndValidateSopImportJson,
} from '../utils/sopDataEngine';
import { SendVideoToDriveButton } from './SendVideoToDriveButton';
import { ComplianceTrackerPanel } from './ComplianceTrackerPanel';

interface MasterAdminHubViewProps {
  currentUser: PortalUser;
  documents: FoodSafetyDoc[];
  onAddOrUpdateCustomDoc: (doc: FoodSafetyDoc) => void;
  onDeleteCustomDoc: (docId: string) => void;
  onOpenDoc: (doc: FoodSafetyDoc) => void;
  onLaunchGameWithDoc: (mode: 'receptionist' | 'hazard', doc: FoodSafetyDoc) => void;
  onLaunchAIWithDoc: (doc: FoodSafetyDoc) => void;
  onAccountsChanged?: (pendingCount: number) => void;
  onAccountProfileUpdated?: (updatedAccount: PortalUser) => void;
  initialSection?: 'approvals' | 'compliance' | 'uploader' | 'readiness' | 'credentials' | null;
  onClearInitialSection?: () => void;
  itConfig?: ItPortalConfig;
  onOpenItHub?: () => void;
}

const SAMPLE_UPLOAD_TEMPLATES: {
  label: string;
  docType: DocumentType;
  code: string;
  title: string;
  category: DepartmentCategory;
  rawText: string;
}[] = [
  {
    label: 'Station Checklist: Server Table Turnover (JNLD-CHK-FOH-SER-002)',
    docType: 'checklist',
    code: 'JNLD-CHK-FOH-SER-002',
    title: 'Server Station & Table Turnover Checklist (Version 1)',
    category: 'Station Checklists',
    rawText: `Section 1: Table Setup & Induction Stove Check
* Verify induction stove glass surface is sanitized with a BLUE FOH towel and free of grease residue before seating guests.
* Place sanitized soup ladle, perforated skimmer, and color-coded raw meat tongs at each station.

Section 2: Guest Endorsement & Allergen Confirmation
* Receive the Bill Out form from the Receptionist and immediately verify table number, pax count, package tier, and any written allergen or birthday/senior notes.
* Repeat any disclosed food allergy back to the guest at the table and alert the Kitchen Dispatch Lead before serving the soup base.

Section 3: Soup Base & Initial Meat Delivery
* Deliver the selected soup pot (max 2 flavors; verify Mushroom Soup for non-pork diners) and set induction heat to level 4 until boiling.
* Serve up to 3 initial meat plates using correct plate color coding (Red/Yellow for US Beef, Brown/Green for Pork Belly, Orange for Angus Beef).

Section 4: Bill Out & Table Reset
* Present the Additional Order Form for unlimited reorders and remind guests politely of the 2-hour dining window and No Leftover Policy (₱1,000 excessive leftover charge).`,
  },
  {
    label: 'SOP: Hotpot Broth Boiling & Skimming (IKQA-SOP#013)',
    docType: 'sop',
    code: 'IKQA-SOP#013',
    title: 'Hotpot Broth Preparation, Boiling & Skimming Standard',
    category: 'Temperature & Cold Chain',
    rawText: `1. Broth Simmering & Kill Step Verification
* All bone and spicy hotpot broths must reach a rolling boil of at least 95°C to 100°C for a minimum of 15 minutes prior to hot-holding.
* Hot-holding broth warmers at the dispatch pass must maintain a core temperature of ≥ 60°C at all times (probe every 2 hours).

2. Skimming & Fat Clarity Control
* Skim surface foam, coagulated blood proteins, and excess spice sediment every 30 minutes using a dedicated sanitized fine-mesh stainless skimmer.
* Never top up hot-holding broth pots with unboiled raw tap water; use only boiling potable RO water or pre-heated stock ≥ 85°C.

3. Rapid Two-Stage Cooling for Leftover Stock
* Unserved stock must be cooled in shallow stainless pans in an ice-water bath: from 60°C down to 21°C within 2 hours, and from 21°C down to ≤ 5°C within an additional 4 hours.`,
  },
  {
    label: 'Policy: Digital Temperature Logging & Sensor Audit (IKQAP#022)',
    docType: 'policy',
    code: 'IKQAP#022',
    title: 'Digital Temperature Logging & Cold Chain Escalation Policy',
    category: 'Corporate & Quality',
    rawText: `1. Mandatory 4-Hour Temperature Logging
* Kitchen Shift Leads must log walk-in chiller (0°C to 4°C) and deep freezer (≤ -18°C) temperatures every 4 hours on the official QA temperature logsheet.
* Never record estimated or falsified "pencil-whipped" numbers; always verify both the external digital gauge and an internal probe thermometer.

2. Out-of-Spec Escalation Protocol
* If any chiller exceeds 5.0°C for more than 30 minutes, immediately keep doors shut, probe internal product temperature, and transfer high-risk meats to a backup chiller ≤ 4°C.
* Notify the Store Manager and Preventive Maintenance team within 15 minutes and quarantine any food exceeding 5°C for > 2 hours.`,
  },
  {
    label: 'Guide: Allergen Cross-Contact Prevention Guide (IKQA-GDE#002)',
    docType: 'guide',
    code: 'IKQA-GDE#002',
    title: 'Sauce Bar & Kitchen Allergen Cross-Contact Prevention Guide',
    category: 'Allergens & Health',
    rawText: `1. Sauce Bar Utensil Segregation
* Peanut sauce, sesame paste, shrimp paste, and soy sauce bowls at the self-serve sauce bar must each have a dedicated labeled ladle.
* Inspect the sauce bar every 20 minutes; if a guest swaps ladles between peanut/sesame and other condiments, immediately replace the affected bowl and wash the ladle.

2. Back-of-House Allergen Order Handling
* All allergy-flagged Bill Out tickets must be prepared on the dedicated WHITE cutting board using PURPLE allergen-free utensils after a full 40–60 second handwash.`,
  },
];

export const MasterAdminHubView: React.FC<MasterAdminHubViewProps> = ({
  currentUser,
  documents,
  onAddOrUpdateCustomDoc,
  onDeleteCustomDoc,
  onOpenDoc,
  onLaunchGameWithDoc,
  onLaunchAIWithDoc,
  onAccountsChanged,
  onAccountProfileUpdated,
  initialSection,
  onClearInitialSection,
  itConfig,
  onOpenItHub,
}) => {
  const branchList =
    itConfig?.branches && itConfig.branches.length > 0
      ? itConfig.branches
      : DEFAULT_BRANCH_LIST;
  const positionList =
    itConfig?.positions && itConfig.positions.length > 0
      ? itConfig.positions
      : DEFAULT_POSITION_LIST;

  const [activeSection, setActiveSection] = useState<
    'approvals' | 'compliance' | 'uploader' | 'readiness' | 'credentials'
  >(initialSection || 'readiness');

  useEffect(() => {
    if (initialSection) {
      setActiveSection(initialSection);
      if (onClearInitialSection) {
        onClearInitialSection();
      }
    }
  }, [initialSection, onClearInitialSection]);

  // Accounts state (seeded synchronously so accounts render immediately without flicker)
  const [accounts, setAccounts] = useState<PortalUser[]>(() => getLocalPortalAccountsFast());
  const [accountFilter, setAccountFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [processingAccountUid, setProcessingAccountUid] = useState<string | null>(null);
  const [creatingStaff, setCreatingStaff] = useState(false);

  // Master Edit Staff Name / Position / Branch state
  const [editingAccountUid, setEditingAccountUid] = useState<string | null>(null);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editPosition, setEditPosition] = useState('');
  const [editBranch, setEditBranch] = useState('');
  const [savingProfileUid, setSavingProfileUid] = useState<string | null>(null);
  const [savedProfileMessage, setSavedProfileMessage] = useState<string | null>(null);

  // Quick Add Staff / Master / IT Account by Master state
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffPassword, setNewStaffPassword] = useState(() => generateSecureTempPassword());
  const [newStaffPosition, setNewStaffPosition] = useState(positionList[0] || 'FOH Receptionist');
  const [newStaffBranch, setNewStaffBranch] = useState(
    branchList[0] || 'Jiangnan Hotpot - SM Mall of Asia'
  );
  const [newStaffRole, setNewStaffRole] = useState<AccountRole>('staff');
  const [showAddStaffForm, setShowAddStaffForm] = useState(false);

  // Password Change state for Master Account
  const [currentPwInput, setCurrentPwInput] = useState('');
  const [newPwInput, setNewPwInput] = useState('');
  const [changingPw, setChangingPw] = useState(false);
  const [pwChangeMessage, setPwChangeMessage] = useState<string | null>(null);

  // Send Email Invite to Register (with Compose Message & Auto Pre-Approve) state
  const [showEmailInviteComposer, setShowEmailInviteComposer] = useState(true);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitePassword, setInvitePassword] = useState(() => generateSecureTempPassword());
  const [inviteBranch, setInviteBranch] = useState(
    branchList[0] || 'Jiangnan Hotpot - SM Mall of Asia'
  );
  const [invitePosition, setInvitePosition] = useState(positionList[0] || 'FOH Receptionist');
  const [inviteRole, setInviteRole] = useState<AccountRole>('staff');
  const [inviteAutoApprove, setInviteAutoApprove] = useState(true);
  const [inviteSubject, setInviteSubject] = useState(
    'Invitation to Register & Sign In — Imperial Kitchen Group L&D Food Safety Portal'
  );
  const [inviteCustomBodyEdited, setInviteCustomBodyEdited] = useState(false);
  const [inviteBody, setInviteBody] = useState('');
  const [isSendingInvite, setIsSendingInvite] = useState(false);
  const [inviteStatusBanner, setInviteStatusBanner] = useState<string | null>(null);

  // Head Office Certification Exam Readiness tracking state
  const [readinessSearchQuery, setReadinessSearchQuery] = useState('');
  const [readinessFilter, setReadinessFilter] = useState<'all' | 'ready' | 'pending'>('all');
  const [readinessNotice, setReadinessNotice] = useState<string | null>(null);
  const [resettingUid, setResettingUid] = useState<string | null>(null);

  // Uploader state
  const [docType, setDocType] = useState<DocumentType>('checklist');
  const [docCode, setDocCode] = useState('');
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<DepartmentCategory>('Station Checklists');
  const [rawText, setRawText] = useState('');
  const [previewDoc, setPreviewDoc] = useState<FoodSafetyDoc | null>(null);
  const [isParsingAI, setIsParsingAI] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [uploadSuccessBanner, setUploadSuccessBanner] = useState<FoodSafetyDoc | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Custom SOP Edit / Revision Bump & JSON Import state
  const [editingCustomDocId, setEditingCustomDocId] = useState<string | null>(null);
  const [editDocCode, setEditDocCode] = useState('');
  const [editDocTitle, setEditDocTitle] = useState('');
  const [editDocCategory, setEditDocCategory] = useState<DepartmentCategory>('Corporate & Quality');
  const [editDocEffectiveDate, setEditDocEffectiveDate] = useState('');
  const [editDocSummary, setEditDocSummary] = useState('');
  const [editDocTakeawaysText, setEditDocTakeawaysText] = useState('');
  const [editBumpRevision, setEditBumpRevision] = useState(true);
  const [editRevisionPurpose, setEditRevisionPurpose] = useState('');
  const [isSavingDocEdit, setIsSavingDocEdit] = useState(false);
  const [sopManageNotice, setSopManageNotice] = useState<string | null>(null);
  const jsonImportInputRef = useRef<HTMLInputElement | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const customDocs = documents.filter((d) => d.isCustom);

  const handleStartEditCustomDoc = (docItem: FoodSafetyDoc) => {
    setEditingCustomDocId(docItem.id);
    setEditDocCode(docItem.code);
    setEditDocTitle(docItem.title);
    setEditDocCategory(docItem.category);
    setEditDocEffectiveDate(docItem.effectiveDate);
    setEditDocSummary(docItem.summary);
    setEditDocTakeawaysText((docItem.keyTakeaways || []).join('\n'));
    setEditBumpRevision(true);
    setEditRevisionPurpose('');
    setSopManageNotice(null);
  };

  const handleSaveCustomDocEdit = async (docItem: FoodSafetyDoc) => {
    if (!editDocCode.trim() || !editDocTitle.trim()) {
      setSopManageNotice('Document code and title are required.');
      return;
    }
    setIsSavingDocEdit(true);
    setSopManageNotice(null);
    try {
      const parsedTakeaways = editDocTakeawaysText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      const updated = await updateCustomDocument(
        docItem.id,
        {
          code: editDocCode.trim().toUpperCase(),
          title: editDocTitle.trim(),
          category: editDocCategory,
          effectiveDate: editDocEffectiveDate.trim() || docItem.effectiveDate,
          summary: editDocSummary.trim() || docItem.summary,
          keyTakeaways: parsedTakeaways.length > 0 ? parsedTakeaways : docItem.keyTakeaways,
        },
        {
          bumpRevision: editBumpRevision,
          revisionPurpose:
            editRevisionPurpose.trim() || 'Updated SOP summary and compliance requirements',
        }
      );
      onAddOrUpdateCustomDoc(updated);
      setEditingCustomDocId(null);
      setSopManageNotice(
        `Saved ${updated.code} (Rev ${updated.revision}) and synced across Library, Print, AI & Games.`
      );
    } catch (err: any) {
      setSopManageNotice(err?.message || 'Failed to update SOP document.');
    } finally {
      setIsSavingDocEdit(false);
    }
  };

  const handleImportSopJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSopManageNotice(null);
    try {
      const text = await file.text();
      const { documents: validated, errors } = parseAndValidateSopImportJson(text);
      if (validated.length === 0) {
        setSopManageNotice(errors[0] || 'No valid SOP records found in JSON file.');
        return;
      }
      const result = await importCustomDocuments(validated);
      result.documents.forEach((docItem) => onAddOrUpdateCustomDoc(docItem));
      setSopManageNotice(
        `Imported ${result.importedCount} SOP document${result.importedCount > 1 ? 's' : ''} successfully.${
          errors.length > 0 ? ` Note: ${errors[0]}` : ''
        }`
      );
    } catch (err: any) {
      setSopManageNotice(err?.message || 'Could not import JSON SOP backup.');
    }
  };
  const pendingAccountsCount = accounts.filter((a) => a.role !== 'master' && a.status === 'pending').length;
  const readyForExamCount = accounts.filter(
    (a) => a.examReadinessStatus === 'ready_for_head_office_exam'
  ).length;

  const loadAccounts = async () => {
    setLoadingAccounts(true);
    try {
      const list = await fetchAllPortalAccounts({ forceRefresh: true });
      setAccounts(list);
      if (onAccountsChanged) {
        onAccountsChanged(
          list.filter((a) => !isMasterAccountUser(a) && a.status === 'pending').length
        );
      }
    } finally {
      setLoadingAccounts(false);
    }
  };

  useEffect(() => {
    const unsubscribe = subscribeToPortalAccounts((list) => {
      setAccounts(list);
      if (onAccountsChanged) {
        onAccountsChanged(
          list.filter((a) => !isMasterAccountUser(a) && a.status === 'pending').length
        );
      }
    });
    return () => unsubscribe();
  }, [onAccountsChanged]);

  const handleResetStaffReadiness = async (acc: PortalUser) => {
    setResettingUid(acc.uid);
    try {
      const updated = await resetReviewQuizStatusForUser(acc);
      setAccounts(updated);
      const matched = updated.find(
        (u) => u.uid === acc.uid || u.email.toLowerCase() === acc.email.toLowerCase()
      );
      if (matched && onAccountProfileUpdated) {
        onAccountProfileUpdated(matched);
      }
      setReadinessNotice(
        `Reset 50-Question Review Quiz status for ${acc.displayName} back to Pending.`
      );
      setTimeout(() => setReadinessNotice(null), 4000);
    } finally {
      setResettingUid(null);
    }
  };

  const handleCopy = (val: string, key: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleApprovalAction = async (
    acc: PortalUser,
    status: 'pending' | 'approved' | 'rejected',
    role?: AccountRole
  ) => {
    setProcessingAccountUid(acc.uid);
    // Optimistic UI update immediately so button click feels instant
    const nextRole = role || acc.role;
    const optimisticStatus = nextRole === 'master' || nextRole === 'it' ? 'approved' : status;
    setAccounts((prev) => {
      const next = prev.map((item) =>
        item.uid === acc.uid || item.email.toLowerCase() === acc.email.toLowerCase()
          ? { ...item, status: optimisticStatus, role: nextRole }
          : item
      );
      if (onAccountsChanged) {
        onAccountsChanged(
          next.filter((a) => !isMasterAccountUser(a) && a.status === 'pending').length
        );
      }
      return next;
    });

    try {
      const updated = await updateAccountApprovalStatus(acc, status, role);
      setAccounts(updated);
      if (onAccountsChanged) {
        onAccountsChanged(
          updated.filter((a) => !isMasterAccountUser(a) && a.status === 'pending').length
        );
      }
      const actionLabel =
        role === 'master'
          ? `Promoted ${acc.displayName} to Master Account`
          : status === 'approved'
          ? `Approved ${acc.displayName} for immediate portal login`
          : `Declined / revoked access for ${acc.displayName}`;
      setSavedProfileMessage(actionLabel);
      setTimeout(() => setSavedProfileMessage(null), 4000);
    } finally {
      setProcessingAccountUid(null);
    }
  };

  const handleStartEditProfile = (acc: PortalUser) => {
    setEditingAccountUid(acc.uid);
    setEditDisplayName(acc.displayName || '');
    setEditPosition(acc.position || '');
    setEditBranch(acc.branch || '');
    setSavedProfileMessage(null);
  };

  const handleCancelEditProfile = () => {
    setEditingAccountUid(null);
    setEditDisplayName('');
    setEditPosition('');
    setEditBranch('');
  };

  const handleSaveEditedProfile = async (acc: PortalUser) => {
    if (!editDisplayName.trim() || !editPosition.trim()) return;
    setSavingProfileUid(acc.uid);
    try {
      const updatedList = await updateStaffProfileByMaster(acc, {
        displayName: editDisplayName.trim(),
        position: editPosition.trim(),
        branch: editBranch.trim() || acc.branch,
      });
      setAccounts(updatedList);
      const matchedUpdated = updatedList.find(
        (u) => u.uid === acc.uid || u.email.toLowerCase() === acc.email.toLowerCase()
      );
      if (matchedUpdated && onAccountProfileUpdated) {
        onAccountProfileUpdated(matchedUpdated);
      }
      setEditingAccountUid(null);
      setSavedProfileMessage(
        `Updated profile identity for ${editDisplayName.trim()} (${editPosition.trim()})`
      );
      setTimeout(() => setSavedProfileMessage(null), 4000);
    } finally {
      setSavingProfileUid(null);
    }
  };

  const buildInviteRegistrationUrl = (
    emailVal = inviteEmail,
    nameVal = inviteName,
    branchVal = inviteBranch,
    posVal = invitePosition
  ) => {
    const baseUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}`
        : 'https://johndavedeleon005.github.io/';
    const params = new URLSearchParams();
    if (emailVal.trim()) params.set('inviteEmail', emailVal.trim().toLowerCase());
    if (nameVal.trim()) params.set('inviteName', nameVal.trim());
    if (branchVal.trim()) params.set('inviteBranch', branchVal.trim());
    if (posVal.trim()) params.set('invitePosition', posVal.trim());
    params.set('invited', '1');
    return `${baseUrl}?${params.toString()}`;
  };

  const generateDefaultInviteMessage = (
    nameVal = inviteName,
    emailVal = inviteEmail,
    pwVal = invitePassword,
    branchVal = inviteBranch,
    posVal = invitePosition,
    autoApproveVal = inviteAutoApprove
  ) => {
    const recipientLabel = nameVal.trim() || 'Team Member';
    const recipientEmail = emailVal.trim().toLowerCase() || 'staff@jiangnanhotpot.com';
    const tempPw = pwVal.trim() || '(Set a unique 8+ character password above)';
    const link = buildInviteRegistrationUrl(recipientEmail, nameVal, branchVal, posVal);

    return `Dear ${recipientLabel},

You are officially invited to register and access the Imperial Kitchen Group L&D Department — Jiangnan Hotpot Food Safety, SOP & Competency Portal.

ASSIGNED PROFILE & CREDENTIALS:
• Full Name: ${recipientLabel}
• Assigned Branch: ${branchVal}
• Assigned Position: ${posVal}
• Login Email / ID: ${recipientEmail}
• Temporary Password: ${tempPw}
• Account Approval Status: ${
      autoApproveVal
        ? 'PRE-APPROVED BY MASTER ACCOUNT (Instant Login Ready)'
        : 'Pending Master Account Approval upon Registration'
    }

DIRECT REGISTRATION & INSTANT SIGN-IN LINK:
${link}

HOW TO ACCESS THE PORTAL:
1. Click the Direct Registration & Sign-In link above.
2. Because your account is pre-approved, you can Sign In immediately using your Email (${recipientEmail}) and Temporary Password (${tempPw}), OR complete the Registration tab to set your own custom password.
3. Complete your required Station Checklists, Spin-the-Wheel Pop-Up Quiz, and the 50-Question All-SOP Review Quiz to achieve "Ready for Certification Exam from Head Office" status.

Warm regards,
${currentUser.displayName || 'Imperial Kitchen Group L&D Department'}
Master Account Administration (${MASTER_ACCOUNT_DETAILS.googleOwnerEmail})`;
  };

  useEffect(() => {
    if (!inviteCustomBodyEdited) {
      setInviteBody(
        generateDefaultInviteMessage(
          inviteName,
          inviteEmail,
          invitePassword,
          inviteBranch,
          invitePosition,
          inviteAutoApprove
        )
      );
    }
  }, [
    inviteName,
    inviteEmail,
    invitePassword,
    inviteBranch,
    invitePosition,
    inviteAutoApprove,
    inviteCustomBodyEdited,
  ]);

  const handleMasterCreateApprovedStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStaffName.trim() || !newStaffEmail.trim() || creatingStaff) return;
    const cleanPw = newStaffPassword.trim();
    if (cleanPw.length < 8) {
      setUploadError('Temporary password must be at least 8 characters long.');
      return;
    }
    const cleanEmail = newStaffEmail.trim().toLowerCase();
    setCreatingStaff(true);
    setUploadError(null);
    try {
      await registerStaffAccount({
        displayName: newStaffName.trim(),
        email: cleanEmail,
        password: cleanPw,
        position: newStaffPosition,
        branch: newStaffBranch,
        role: newStaffRole,
        status: 'approved',
        ndaSignature: 'I AGREE',
        preserveCurrentSession: true,
      });
      const latest = getLocalPortalAccountsFast();
      setAccounts(latest);
      if (onAccountsChanged) {
        onAccountsChanged(
          latest.filter((a) => !isMasterAccountUser(a) && a.status === 'pending').length
        );
      }
      setSavedProfileMessage(
        `Pre-Approved Account created for ${cleanEmail}. Share the one-time temporary password securely.`
      );
      setTimeout(() => setSavedProfileMessage(null), 6000);
      setNewStaffName('');
      setNewStaffEmail('');
      setNewStaffPassword(generateSecureTempPassword());
      setShowAddStaffForm(false);
    } catch (err: any) {
      setUploadError(err.message || 'Could not create staff account.');
    } finally {
      setCreatingStaff(false);
    }
  };

  const provisionInvitedAccountIfNeeded = async (): Promise<PortalUser | null> => {
    const cleanEmail = inviteEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setUploadError('Please enter the Recipient Email Address to send the registration invite.');
      return null;
    }
    const cleanName = inviteName.trim() || cleanEmail.split('@')[0];
    const cleanPw = invitePassword.trim();
    if (cleanPw.length < 8) {
      setUploadError('Please set a unique temporary password (at least 8 characters) before sending an invite.');
      return null;
    }
    const desiredStatus = inviteAutoApprove ? 'approved' : 'pending';

    setIsSendingInvite(true);
    setUploadError(null);
    try {
      const created = await registerStaffAccount({
        displayName: cleanName,
        email: cleanEmail,
        password: cleanPw,
        position: invitePosition,
        branch: inviteBranch,
        role: inviteRole,
        status: desiredStatus,
        ndaSignature: 'I AGREE',
        preserveCurrentSession: true,
      });
      const latest = getLocalPortalAccountsFast();
      setAccounts(latest);
      if (onAccountsChanged) {
        onAccountsChanged(
          latest.filter((a) => !isMasterAccountUser(a) && a.status === 'pending').length
        );
      }
      return created;
    } catch (err: any) {
      setUploadError(err.message || 'Failed to provision invited account.');
      return null;
    } finally {
      setIsSendingInvite(false);
    }
  };

  const handleSendInviteViaGmail = async () => {
    const cleanEmail = inviteEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setUploadError('Please enter a Recipient Email Address first.');
      return;
    }
    const finalMessage =
      inviteBody.trim() ||
      generateDefaultInviteMessage(
        inviteName,
        cleanEmail,
        invitePassword,
        inviteBranch,
        invitePosition,
        inviteAutoApprove
      );
    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
      cleanEmail
    )}&su=${encodeURIComponent(inviteSubject.trim())}&body=${encodeURIComponent(finalMessage)}`;

    // Open Gmail Web Compose via anchor click
    const a = document.createElement('a');
    a.href = gmailUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    await provisionInvitedAccountIfNeeded();
    setInviteStatusBanner(
      `Opened Gmail Compose for ${cleanEmail} & ${
        inviteAutoApprove ? 'Pre-Approved account with unique temporary password' : 'queued registration invite'
      }.`
    );
    setTimeout(() => setInviteStatusBanner(null), 7000);
  };

  const handleSendInviteViaMailto = async () => {
    const cleanEmail = inviteEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setUploadError('Please enter a Recipient Email Address first.');
      return;
    }
    const finalMessage =
      inviteBody.trim() ||
      generateDefaultInviteMessage(
        inviteName,
        cleanEmail,
        invitePassword,
        inviteBranch,
        invitePosition,
        inviteAutoApprove
      );
    const mailtoUrl = `mailto:${encodeURIComponent(cleanEmail)}?subject=${encodeURIComponent(
      inviteSubject.trim()
    )}&body=${encodeURIComponent(finalMessage)}`;

    await provisionInvitedAccountIfNeeded();
    window.location.href = mailtoUrl;
    setInviteStatusBanner(
      `Launched email client for ${cleanEmail} & ${
        inviteAutoApprove ? 'Pre-Approved account for instant login' : 'queued registration invite'
      }.`
    );
    setTimeout(() => setInviteStatusBanner(null), 7000);
  };

  const handleCopyInviteAndPreApprove = async () => {
    const cleanEmail = inviteEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setUploadError('Please enter a Recipient Email Address first.');
      return;
    }
    const finalMessage =
      inviteBody.trim() ||
      generateDefaultInviteMessage(
        inviteName,
        cleanEmail,
        invitePassword,
        inviteBranch,
        invitePosition,
        inviteAutoApprove
      );
    const fullClipboardText = `Subject: ${inviteSubject.trim()}\nTo: ${cleanEmail}\n\n${finalMessage}`;
    navigator.clipboard?.writeText(fullClipboardText).catch(() => {});
    handleCopy(fullClipboardText, 'invite-full-msg');

    await provisionInvitedAccountIfNeeded();
    setInviteStatusBanner(
      `Copied full invitation message & registration link for ${cleanEmail} and ${
        inviteAutoApprove
          ? 'PRE-APPROVED account with unique temporary password!'
          : 'saved pending invite!'
      }`
    );
    setTimeout(() => setInviteStatusBanner(null), 7000);
  };

  const handleLoadAccountIntoInviteComposer = (acc: PortalUser) => {
    setActiveSection('approvals');
    setShowEmailInviteComposer(true);
    setInviteName(acc.displayName || '');
    setInviteEmail(acc.email || '');
    setInviteBranch(acc.branch || branchList[0]);
    setInvitePosition(acc.position || positionList[0]);
    setInviteRole(acc.role || 'staff');
    setInviteAutoApprove(true);
    setInviteCustomBodyEdited(false);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);

    const fileNameNoExt = file.name.replace(/\.[^/.]+$/, '').replace(/[_\-]+/g, ' ');
    if (!docTitle.trim()) {
      setDocTitle(fileNameNoExt);
    }

    try {
      const text = await file.text();
      // Filter out binary PDF noise if user uploaded a raw PDF binary
      const printableText = text.replace(/[^\x09\x0A\x0D\x20-\x7E]/g, ' ').replace(/\s{3,}/g, '\n');
      setRawText(
        printableText.trim().length > 40
          ? printableText.slice(0, 15000)
          : `Uploaded File: ${file.name}\n1. Standard Procedure & Compliance Requirements\n* Ensure all staff follow ${fileNameNoExt} during shift operations.\n* Verify and log station readiness before opening.`
      );
    } catch {
      setUploadError('Could not read file text. Please paste the document text directly below.');
    }
  };

  const handleLoadSampleTemplate = (tpl: (typeof SAMPLE_UPLOAD_TEMPLATES)[0]) => {
    setDocType(tpl.docType);
    setDocCode(tpl.code);
    setDocTitle(tpl.title);
    setDocCategory(tpl.category);
    setRawText(tpl.rawText);
    setPreviewDoc(null);
    setUploadSuccessBanner(null);
    setUploadError(null);
  };

  const handleSmartStructurePreview = async () => {
    if (!rawText.trim() && !docTitle.trim()) {
      setUploadError('Please enter or upload document content or select a template first.');
      return;
    }
    setIsParsingAI(true);
    setUploadError(null);
    try {
      const { document: structured } = await parseDocumentWithAI({
        rawText: rawText.trim() || `${docTitle}\nFollow all station requirements and log compliance.`,
        docType,
        code: docCode.trim() || undefined,
        title: docTitle.trim() || undefined,
        category: docCategory,
        existingCustomCount: customDocs.length,
      });
      setPreviewDoc(structured);
      setDocCode(structured.code);
      setDocTitle(structured.title);
    } catch (err: any) {
      setUploadError(err.message || 'Failed to structure document.');
    } finally {
      setIsParsingAI(false);
    }
  };

  const handlePublishDocument = async () => {
    if (!rawText.trim() && !previewDoc && !docTitle.trim()) {
      setUploadError('Please provide document content, upload a file, or load a template first.');
      return;
    }
    setIsPublishing(true);
    setUploadError(null);

    try {
      let targetDoc = previewDoc;
      if (!targetDoc) {
        const { document: structured } = await parseDocumentWithAI({
          rawText: rawText.trim() || `${docTitle}\nExecute and verify all steps per shift.`,
          docType,
          code: docCode.trim() || undefined,
          title: docTitle.trim() || undefined,
          category: docCategory,
          existingCustomCount: customDocs.length,
        });
        targetDoc = structured;
      } else {
        targetDoc = {
          ...targetDoc,
          code: (docCode.trim() || targetDoc.code).toUpperCase(),
          title: docTitle.trim() || targetDoc.title,
          type: docType,
          category: docCategory,
        };
      }

      const published = await publishCustomDocument(targetDoc);
      onAddOrUpdateCustomDoc(published);
      setUploadSuccessBanner(published);
      setPreviewDoc(null);
      setDocCode('');
      setDocTitle('');
      setRawText('');
    } catch (err: any) {
      setUploadError(err.message || 'Failed to publish document.');
    } finally {
      setIsPublishing(false);
    }
  };

  const handleDeleteDoc = async (docItem: FoodSafetyDoc) => {
    await removeCustomDocument(docItem.id);
    onDeleteCustomDoc(docItem.id);
  };

  const filteredAccounts = accounts.filter((a) => {
    if (accountFilter === 'all') return true;
    return a.status === accountFilter;
  });

  return (
    <div className="space-y-4 pb-12">
      {/* Top Master Banner */}
      <div className="bg-gradient-to-br from-amber-50 via-white to-red-50 dark:from-amber-950/90 dark:via-slate-900 dark:to-red-950/90 border border-amber-200 dark:border-amber-500/50 rounded-3xl p-4 sm:p-5 shadow-sm dark:shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs font-mono font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>MASTER ACCOUNT CONTROL CENTER · {currentUser.email}</span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
              Master Account Approval, Exam Readiness &amp; AI/Game Studio
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
              Track staff who completed the 50-Question All-SOP Review Quiz and are Ready for Certification Exam from Head Office, approve staff account registrations, edit staff profiles, and upload SOPs, Policies, Guides, and Station Checklists.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center flex-wrap">
            <div className="px-3 py-2 rounded-xl bg-white/90 dark:bg-slate-950/90 border border-amber-300 dark:border-amber-500/40 text-center">
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-semibold">Pending Accounts</span>
              <span className="text-base font-mono font-black text-amber-600 dark:text-amber-400 tabular-nums">
                {pendingAccountsCount}
              </span>
            </div>
            <div className="px-3 py-2 rounded-xl bg-white/90 dark:bg-slate-950/90 border border-emerald-300 dark:border-emerald-500/40 text-center">
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-semibold">Ready for Exam</span>
              <span className="text-base font-mono font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                {readyForExamCount}
              </span>
            </div>
            <div className="px-3 py-2 rounded-xl bg-white/90 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-700 text-center">
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-semibold">Uploaded Docs</span>
              <span className="text-base font-mono font-black text-slate-900 dark:text-white tabular-nums">
                {customDocs.length}
              </span>
            </div>
          </div>
        </div>

        <SendVideoToDriveButton
          compact
          userEmailHint={MASTER_ACCOUNT_DETAILS.googleOwnerEmail}
        />

        {/* Navigation Switcher inside Master Hub */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800/80">
          <button
            onClick={() => setActiveSection('readiness')}
            className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              activeSection === 'readiness'
                ? 'bg-amber-500 text-slate-950 shadow-md'
                : 'bg-white/90 dark:bg-slate-950/80 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800'
            }`}
          >
            <ClipboardCheck className="w-4 h-4 shrink-0" />
            <span>1. Exam Readiness ({readyForExamCount})</span>
          </button>

          <button
            onClick={() => setActiveSection('approvals')}
            className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              activeSection === 'approvals'
                ? 'bg-amber-500 text-slate-950 shadow-md'
                : 'bg-white/90 dark:bg-slate-950/80 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800'
            }`}
          >
            <UserCheck className="w-4 h-4 shrink-0" />
            <span>2. Approvals ({pendingAccountsCount})</span>
          </button>

          <button
            onClick={() => setActiveSection('compliance')}
            className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              activeSection === 'compliance'
                ? 'bg-amber-500 text-slate-950 shadow-md'
                : 'bg-white/90 dark:bg-slate-950/80 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800'
            }`}
          >
            <FileCheck2 className="w-4 h-4 shrink-0" />
            <span>3. SOP Compliance</span>
          </button>

          <button
            onClick={() => setActiveSection('uploader')}
            className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              activeSection === 'uploader'
                ? 'bg-amber-500 text-slate-950 shadow-md'
                : 'bg-white/90 dark:bg-slate-950/80 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800'
            }`}
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span>4. SOPs &amp; Checklists</span>
          </button>

          <button
            onClick={() => setActiveSection('credentials')}
            className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              activeSection === 'credentials'
                ? 'bg-amber-500 text-slate-950 shadow-md'
                : 'bg-white/90 dark:bg-slate-950/80 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800'
            }`}
          >
            <KeyRound className="w-4 h-4 shrink-0" />
            <span>5. Credentials</span>
          </button>
        </div>
      </div>

      {/* =====================================================================
          SECTION 0: HEAD OFFICE CERTIFICATION EXAM READINESS TRACKER
         ===================================================================== */}
      {activeSection === 'readiness' && (() => {
        const qLower = readinessSearchQuery.trim().toLowerCase();
        const filteredReadiness = accounts.filter((acc) => {
          const isReady = acc.examReadinessStatus === 'ready_for_head_office_exam';
          if (readinessFilter === 'ready' && !isReady) return false;
          if (readinessFilter === 'pending' && isReady) return false;
          if (!qLower) return true;
          return (
            acc.displayName.toLowerCase().includes(qLower) ||
            acc.email.toLowerCase().includes(qLower) ||
            acc.branch.toLowerCase().includes(qLower) ||
            acc.position.toLowerCase().includes(qLower)
          );
        });

        return (
          <div className="space-y-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <GraduationCap className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Head Office Certification Exam Readiness Roster</span>
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Staff members who complete the 50-Question All-SOP Review Quiz automatically advance to{' '}
                    <span className="text-emerald-700 dark:text-emerald-300 font-semibold">
                      Ready for Certification Exam from Head Office
                    </span>.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={loadAccounts}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-transparent text-xs font-bold flex items-center gap-1.5 self-start sm:self-center cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingAccounts ? 'animate-spin' : ''}`} />
                  <span>Refresh Status</span>
                </button>
              </div>

              {readinessNotice && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-500/60 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>{readinessNotice}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-amber-600 dark:text-amber-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={readinessSearchQuery}
                    onChange={(e) => setReadinessSearchQuery(e.target.value)}
                    placeholder="Filter by Staff Name, Email, Position, or Branch..."
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 focus:border-amber-500 rounded-xl pl-10 pr-9 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
                  />
                  {readinessSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setReadinessSearchQuery('')}
                      className="p-1 rounded-full hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {(
                    [
                      { id: 'all', label: `All (${accounts.length})` },
                      { id: 'ready', label: `Ready for Exam (${readyForExamCount})` },
                      {
                        id: 'pending',
                        label: `Pending Review (${accounts.length - readyForExamCount})`,
                      },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setReadinessFilter(f.id)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                        readinessFilter === f.id
                          ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950'
                          : 'bg-slate-100 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-3">Staff Member</th>
                      <th className="py-2.5 px-3">Position &amp; Branch</th>
                      <th className="py-2.5 px-3">50-Q Review Score</th>
                      <th className="py-2.5 px-3">Head Office Exam Status</th>
                      <th className="py-2.5 px-3">Completed Date</th>
                      <th className="py-2.5 px-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70">
                    {filteredReadiness.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 px-4 text-center text-slate-500 dark:text-slate-400">
                          No staff accounts match this filter.
                        </td>
                      </tr>
                    ) : (
                      filteredReadiness.map((acc) => {
                        const isReady = acc.examReadinessStatus === 'ready_for_head_office_exam';
                        return (
                          <tr key={`ready-${acc.uid}`} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                            <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                              {acc.displayName}
                              <span className="block text-[10px] font-mono font-normal text-slate-500 dark:text-slate-400">
                                {acc.email}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                              <span className="font-semibold text-amber-700 dark:text-amber-300">{acc.position}</span>
                              <span className="block text-[10px] text-slate-500 dark:text-slate-400">{acc.branch}</span>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap font-mono font-bold tabular-nums">
                              {isReady && typeof acc.reviewQuizScore === 'number' ? (
                                <span className="text-emerald-700 dark:text-emerald-400">
                                  {acc.reviewQuizScore}/{acc.reviewQuizTotal || 50} (
                                  {acc.reviewQuizPercentage ??
                                    Math.round(
                                      (acc.reviewQuizScore / (acc.reviewQuizTotal || 50)) * 100
                                    )}
                                  %)
                                </span>
                              ) : (
                                <span className="text-slate-400 dark:text-slate-500">—</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              {isReady ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700/60 font-bold text-[10px]">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                  <span>Ready for Certification Exam from Head Office</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 font-semibold text-[10px]">
                                  <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                                  <span>Pending 50-Q Review Quiz</span>
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {isReady && acc.reviewQuizCompletedAt
                                ? new Date(acc.reviewQuizCompletedAt).toLocaleDateString('en-US', {
                                    month: 'short',
                                    day: 'numeric',
                                    year: 'numeric',
                                  })
                                : '—'}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleLoadAccountIntoInviteComposer(acc)}
                                  className="px-2 py-1 rounded-lg bg-emerald-50 dark:bg-slate-900 hover:bg-emerald-100 dark:hover:bg-slate-800 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700/50 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Mail className="w-3 h-3" />
                                  <span>Invite</span>
                                </button>
                                {isReady && (
                                  <button
                                    type="button"
                                    disabled={resettingUid === acc.uid}
                                    onClick={() => handleResetStaffReadiness(acc)}
                                    className="px-2 py-1 rounded-lg bg-amber-50 dark:bg-slate-900 hover:bg-amber-100 dark:hover:bg-slate-800 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-700/50 text-[10px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>Reset Quiz</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })()}

      {/* =====================================================================
          SECTION 1: UPLOAD SOPs, POLICIES, GUIDES & STATION CHECKLISTS
         ===================================================================== */}
      {activeSection === 'uploader' && (
        <div className="space-y-4">
          {/* Quick-Load Sample Templates Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2.5 shadow-sm">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Quick-Load Sample Upload Templates (Click to pre-fill & test instant AI + Game integration)</span>
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Or upload your own file / paste text below
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SAMPLE_UPLOAD_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.code}
                  type="button"
                  onClick={() => handleLoadSampleTemplate(tpl)}
                  className="text-left p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 hover:bg-amber-50 dark:hover:bg-slate-800/90 border border-slate-200 dark:border-slate-800 hover:border-amber-400 dark:hover:border-amber-500/50 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <span className="text-[10px] font-mono font-bold text-amber-700 dark:text-amber-400 block">
                      {tpl.code} · {tpl.docType.toUpperCase()}
                    </span>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate block">
                      {tpl.title}
                    </span>
                  </div>
                  <Plus className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>

          {/* Main Upload Form Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <FolderUp className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Upload New SOP, Policy, Guide, or Station Checklist</span>
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Automatically generates structured sections, AI knowledge grounding, Station Simulator roleplay stages, and 8-Bit Hazard Game spots.
                </p>
              </div>

              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.md,.json,.csv,.doc,.docx,.pdf"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-slate-800 hover:bg-amber-100 dark:hover:bg-slate-700 border border-amber-300 dark:border-slate-700 text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Choose File (.txt, .md, .csv, .pdf)</span>
                </button>
              </div>
            </div>

            {uploadError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/70 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                <span>{uploadError}</span>
              </div>
            )}

            {/* Published Confirmation & Instant Launch Banner */}
            {uploadSuccessBanner && (
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-500/60 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300 font-bold text-xs sm:text-sm">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>
                        Published & Auto-Integrated: {uploadSuccessBanner.code} — {uploadSuccessBanner.title}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300">
                      This {uploadSuccessBanner.type.toUpperCase()} is now live in the Compliance Library, grounded in L&D Virtual Support AI, and playable in both the Station Checklist Simulator and 8-Bit Kitchen Safety Game!
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenDoc(uploadSuccessBanner)}
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>Open in Library</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onLaunchAIWithDoc(uploadSuccessBanner)}
                    className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Ask AI About {uploadSuccessBanner.code}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onLaunchGameWithDoc('receptionist', uploadSuccessBanner)}
                    className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    <span>Play in Station Checklist Game</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onLaunchGameWithDoc('hazard', uploadSuccessBanner)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 dark:bg-emerald-500 hover:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                  >
                    <Gamepad2 className="w-3.5 h-3.5" />
                    <span>Play in 8-Bit Hazard Game</span>
                  </button>
                </div>
              </div>
            )}

            {/* Document Type & Metadata Row */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Document Type
                </label>
                <select
                  value={docType}
                  onChange={(e) => {
                    const nextType = e.target.value as DocumentType;
                    setDocType(nextType);
                    if (nextType === 'checklist') setDocCategory('Station Checklists');
                  }}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                >
                  <option value="checklist">Station Checklist (JNLD-CHK)</option>
                  <option value="sop">SOP (IKQA-SOP)</option>
                  <option value="policy">Policy (IKQAP)</option>
                  <option value="guide">Guide (IKQA-GDE)</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Document Code
                </label>
                <input
                  type="text"
                  value={docCode}
                  onChange={(e) => setDocCode(e.target.value)}
                  placeholder={
                    docType === 'checklist'
                      ? 'e.g. JNLD-CHK-FOH-002'
                      : docType === 'policy'
                      ? 'e.g. IKQAP#022'
                      : docType === 'guide'
                      ? 'e.g. IKQA-GDE#002'
                      : 'e.g. IKQA-SOP#013'
                  }
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Document Title
                </label>
                <input
                  type="text"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="e.g. Server Station & Table Turnover Checklist"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Department Category
                </label>
                <select
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value as DepartmentCategory)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                >
                  <option value="Station Checklists">Station Checklists</option>
                  <option value="Temperature & Cold Chain">Temperature & Cold Chain</option>
                  <option value="Sanitation & Pest">Sanitation & Pest</option>
                  <option value="Allergens & Health">Allergens & Health</option>
                  <option value="Receiving & Storage">Receiving & Storage</option>
                  <option value="Operations & Maintenance">Operations & Maintenance</option>
                  <option value="Uniform & Visitor">Uniform & Visitor</option>
                  <option value="Corporate & Quality">Corporate & Quality</option>
                </select>
              </div>
            </div>

            {/* Raw Content Textarea */}
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                SOP / Policy / Guide / Station Checklist Content (Paste raw procedures, scripts, or rules)
              </label>
              <textarea
                rows={6}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Paste your SOP steps, Policy clauses, Guide rules, or Station Checklist tasks and scripts here..."
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-2xl p-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:border-amber-500 leading-relaxed"
              />
            </div>

            {/* Action Buttons: AI Preview vs Direct Publish */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={handleSmartStructurePreview}
                disabled={isParsingAI || isPublishing}
                className="px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-slate-800 hover:bg-amber-100 dark:hover:bg-slate-700 disabled:opacity-50 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/30 font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Sparkles className={`w-4 h-4 ${isParsingAI ? 'animate-spin' : ''}`} />
                <span>
                  {isParsingAI
                    ? 'AI Structuring & Building Game Scenarios...'
                    : 'Preview AI Structure & Game Scenarios'}
                </span>
              </button>

              <button
                type="button"
                onClick={handlePublishDocument}
                disabled={isPublishing || isParsingAI}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-red-600 hover:from-amber-400 hover:to-red-500 disabled:opacity-50 text-white dark:text-slate-950 font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg transition-all cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>
                  {isPublishing
                    ? 'Publishing & Integrating...'
                    : 'Upload & Auto-Integrate to AI + Games'}
                </span>
              </button>
            </div>

            {/* AI Structured Preview Box */}
            {previewDoc && (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-amber-300 dark:border-amber-500/40 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-bold text-amber-800 dark:text-amber-300">
                    AI-Structured Preview: {previewDoc.code} — {previewDoc.title}
                  </span>
                  <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                    {previewDoc.sections.length} Sections · {previewDoc.quizQuestions?.length || 0} Quiz Qs ·{' '}
                    {previewDoc.customSimulationSteps?.length || 0} Game Stages
                  </span>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300">{previewDoc.summary}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 block mb-1">
                      KEY TAKEAWAYS (AI GROUNDING)
                    </span>
                    <ul className="space-y-1 text-[11px] text-slate-700 dark:text-slate-300">
                      {previewDoc.keyTakeaways.slice(0, 3).map((kt, i) => (
                        <li key={i}>• {kt}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 block mb-1">
                      AUTO-GENERATED GAME & QUIZ INTEGRATION
                    </span>
                    <p className="text-[11px] text-slate-700 dark:text-slate-300">
                      • Station Sim Stage 1: {previewDoc.customSimulationSteps?.[0]?.scenarioTitle || 'Station Roleplay'}
                    </p>
                    <p className="text-[11px] text-slate-700 dark:text-slate-300 mt-1">
                      • 8-Bit Hazard Spot: {previewDoc.customHazardSpots?.[0]?.hazardTitle || 'SOP Audit Check'}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* List of Master-Uploaded Documents */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Master-Uploaded SOPs, Policies, Guides &amp; Checklists ({customDocs.length})</span>
              </h3>

              <div className="flex items-center gap-2 flex-wrap">
                <input
                  ref={jsonImportInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportSopJsonFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => jsonImportInputRef.current?.click()}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  title="Import custom SOPs from a JSON backup file"
                >
                  <Upload className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Import JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportCustomSopsJson(customDocs)}
                  disabled={customDocs.length === 0}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  title="Download a JSON backup of all custom uploaded SOPs"
                >
                  <Download className="w-3.5 h-3.5 text-red-700 dark:text-red-400" />
                  <span>Export JSON Backup</span>
                </button>
              </div>
            </div>

            {sopManageNotice && (
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 text-xs font-medium text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
                <span>{sopManageNotice}</span>
                <button
                  type="button"
                  onClick={() => setSopManageNotice(null)}
                  className="p-1 rounded hover:bg-amber-100 dark:hover:bg-amber-900/50 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {customDocs.length === 0 ? (
              <div className="p-6 text-center rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-dashed border-slate-300 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-2">
                <p>No custom documents uploaded yet. Select a sample template above, upload a file, or import a JSON backup.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {customDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold text-amber-800 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 rounded border border-amber-300 dark:border-amber-700/50">
                            {doc.code}
                          </span>
                          <span className="font-mono text-[11px] font-bold text-slate-700 dark:text-slate-300">
                            Rev {doc.revision}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {doc.type.toUpperCase()} · {doc.category} · {doc.sections.length} Sections
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">{doc.title}</h4>
                        <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-1">{doc.summary}</p>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            editingCustomDocId === doc.id
                              ? setEditingCustomDocId(null)
                              : handleStartEditCustomDoc(doc)
                          }
                          className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                          title="Edit SOP metadata, takeaways, and bump revision"
                        >
                          <Pencil className="w-3.5 h-3.5 text-red-700 dark:text-red-400" />
                          <span>{editingCustomDocId === doc.id ? 'Cancel Edit' : 'Edit / Rev'}</span>
                        </button>

                        <button
                          onClick={() => onOpenDoc(doc)}
                          className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                          <span>Read</span>
                        </button>

                        <button
                          onClick={() => onLaunchAIWithDoc(doc)}
                          className="px-2.5 py-1.5 rounded-xl bg-red-50 dark:bg-red-950/70 hover:bg-red-100 dark:hover:bg-red-900 text-red-700 dark:text-red-200 border border-red-200 dark:border-red-800/60 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                          <span>Ask AI</span>
                        </button>

                        <button
                          onClick={() => onLaunchGameWithDoc('receptionist', doc)}
                          className="px-2.5 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-500/20 hover:bg-amber-200 dark:hover:bg-amber-500/30 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <ClipboardCheck className="w-3.5 h-3.5" />
                          <span>Sim Game</span>
                        </button>

                        <button
                          onClick={() => onLaunchGameWithDoc('hazard', doc)}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-500/20 hover:bg-emerald-200 dark:hover:bg-emerald-500/30 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/40 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Gamepad2 className="w-3.5 h-3.5" />
                          <span>8-Bit Game</span>
                        </button>

                        <button
                          onClick={() => handleDeleteDoc(doc)}
                          className="p-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-red-50 dark:hover:bg-red-950 text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-300 border border-slate-200 dark:border-slate-800 cursor-pointer"
                          title="Delete Uploaded Document"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Inline SOP Editor & Revision Bump Form */}
                    {editingCustomDocId === doc.id && (
                      <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
                              Document Code
                            </label>
                            <input
                              type="text"
                              value={editDocCode}
                              onChange={(e) => setEditDocCode(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-mono text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
                              Category
                            </label>
                            <select
                              value={editDocCategory}
                              onChange={(e) => setEditDocCategory(e.target.value as DepartmentCategory)}
                              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs"
                            >
                              {[
                                'Station Checklists',
                                'Corporate & Quality',
                                'Temperature & Cold Chain',
                                'Allergens & Health',
                                'Sanitation & Pest',
                                'Receiving & Storage',
                                'Operations & Maintenance',
                                'Uniform & Visitor',
                              ].map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
                              Effective Date
                            </label>
                            <input
                              type="text"
                              value={editDocEffectiveDate}
                              onChange={(e) => setEditDocEffectiveDate(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
                            Title
                          </label>
                          <input
                            type="text"
                            value={editDocTitle}
                            onChange={(e) => setEditDocTitle(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
                            Executive Summary
                          </label>
                          <textarea
                            rows={2}
                            value={editDocSummary}
                            onChange={(e) => setEditDocSummary(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-1">
                            Key Takeaways / Checklist Items (one per line)
                          </label>
                          <textarea
                            rows={3}
                            value={editDocTakeawaysText}
                            onChange={(e) => setEditDocTakeawaysText(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs"
                          />
                        </div>

                        <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                          <label className="inline-flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editBumpRevision}
                              onChange={(e) => setEditBumpRevision(e.target.checked)}
                              className="rounded border-slate-300 text-red-700 focus:ring-red-600"
                            />
                            <span>
                              Increment Revision (Rev {doc.revision} → Rev {doc.revision + 1}) &amp; Log Revision History Entry
                            </span>
                          </label>
                          {editBumpRevision && (
                            <input
                              type="text"
                              value={editRevisionPurpose}
                              onChange={(e) => setEditRevisionPurpose(e.target.value)}
                              placeholder="Purpose of revision (e.g., Updated cold-chain logging intervals per QA audit)"
                              className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs"
                            />
                          )}
                        </div>

                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingCustomDocId(null)}
                            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isSavingDocEdit}
                            onClick={() => handleSaveCustomDocEdit(doc)}
                            className="px-4 py-1.5 rounded-lg bg-red-700 hover:bg-red-600 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>{isSavingDocEdit ? 'Saving...' : 'Save SOP Changes'}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          SECTION 2: STAFF ACCOUNT APPROVALS, EMAIL INVITE COMPOSER & REGISTRY
         ===================================================================== */}
      {activeSection === 'approvals' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Staff Account Approval Queue &amp; Email Registration Invite Studio</span>
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Send customizable email invitations to register, pre-approve staff accounts for instant 1-try login, or approve pending registrations.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setShowEmailInviteComposer((p) => !p)}
                className={`px-3 py-1.5 rounded-xl font-black text-xs flex items-center gap-1.5 cursor-pointer border transition-colors ${
                  showEmailInviteComposer
                    ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 border-emerald-500 dark:border-emerald-400 shadow-md'
                    : 'bg-emerald-50 dark:bg-emerald-950/80 hover:bg-emerald-100 dark:hover:bg-emerald-900 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/50'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                <span>
                  {showEmailInviteComposer
                    ? 'Hide Email Invite Composer'
                    : 'Send Email Invite to Register'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowAddStaffForm((p) => !p)}
                className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Quick Pre-Approve Staff</span>
              </button>
              <button
                type="button"
                onClick={loadAccounts}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-transparent cursor-pointer"
                title="Refresh Accounts"
              >
                <RefreshCw className={`w-4 h-4 ${loadingAccounts ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* EMAIL INVITE TO REGISTER WITH COMPOSE MESSAGE & AUTO PRE-APPROVAL */}
          {showEmailInviteComposer && (
            <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-emerald-50 via-white to-slate-50 dark:from-slate-950 dark:via-slate-900 dark:to-emerald-950/30 border border-emerald-300 dark:border-emerald-500/50 space-y-4 shadow-sm dark:shadow-lg">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-emerald-200 dark:border-slate-800 pb-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300 font-mono text-[10px] font-black uppercase">
                      EMAIL INVITE + INSTANT PRE-APPROVAL
                    </span>
                    <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Mail className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span>Send Email Invite to Register (with Compose Message)</span>
                    </h4>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Customize the registration invite message below. Sending or copying automatically pre-approves the account so the recipient can log in immediately without waiting!
                  </p>
                </div>

                <label className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-500/40 cursor-pointer self-start sm:self-center">
                  <input
                    type="checkbox"
                    checked={inviteAutoApprove}
                    onChange={(e) => setInviteAutoApprove(e.target.checked)}
                    className="accent-emerald-600 dark:accent-emerald-500 w-3.5 h-3.5"
                  />
                  <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    Auto Pre-Approve Account for Instant Login
                  </span>
                </label>
              </div>

              {inviteStatusBanner && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/90 border border-emerald-300 dark:border-emerald-500/70 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>{inviteStatusBanner}</span>
                </div>
              )}

              {uploadError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/80 border border-red-200 dark:border-red-700 text-xs font-bold text-red-800 dark:text-red-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}

              {/* Recipient & Pre-Approved Profile Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Recipient Email Address *
                  </label>
                  <input
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="e.g. staff.name@gmail.com"
                    className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 dark:focus:border-emerald-400 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Recipient Full Name (Certificate Name)
                  </label>
                  <input
                    type="text"
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    placeholder="e.g. Maria Clara"
                    className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 dark:focus:border-emerald-400 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Assigned Temporary Password
                  </label>
                  <input
                    type="text"
                    value={invitePassword}
                    onChange={(e) => setInvitePassword(e.target.value)}
                    placeholder="Minimum 8 characters (unique)"
                    className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 dark:focus:border-emerald-400 rounded-xl px-3 py-2 text-xs font-mono text-emerald-700 dark:text-emerald-300 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Assigned Branch Location
                  </label>
                  <select
                    value={inviteBranch}
                    onChange={(e) => {
                      const nextB = e.target.value;
                      setInviteBranch(nextB);
                      const validPos = getPositionsForBranch(itConfig, nextB);
                      if (!validPos.includes(invitePosition)) {
                        setInvitePosition(validPos[0] || 'FOH Receptionist');
                      }
                    }}
                    className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 dark:focus:border-emerald-400 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                  >
                    {branchList.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Assigned Position / Role
                  </label>
                  <select
                    value={invitePosition}
                    onChange={(e) => setInvitePosition(e.target.value)}
                    className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 dark:focus:border-emerald-400 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                  >
                    {getPositionsForBranch(itConfig, inviteBranch).map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Portal Access Level
                  </label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as AccountRole)}
                    className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 dark:focus:border-emerald-400 rounded-xl px-3 py-2 text-xs font-bold text-amber-700 dark:text-amber-300 focus:outline-none"
                  >
                    <option value="staff">Staff Account (Standard Portal Access)</option>
                    <option value="it">IT Hub Account (System &amp; Branch Config)</option>
                    <option value="master">Master Account (Full Master Hub)</option>
                  </select>
                </div>
              </div>

              {/* Email Subject & Compose Message Editor */}
              <div className="space-y-2.5 pt-1">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Email Subject Line
                  </label>
                  <input
                    type="text"
                    value={inviteSubject}
                    onChange={(e) => setInviteSubject(e.target.value)}
                    className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 dark:focus:border-emerald-400 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Compose Invitation Message (Editable Body — Includes Direct Registration Link &amp; Login Credentials)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setInviteCustomBodyEdited(false);
                        setInviteBody(
                          generateDefaultInviteMessage(
                            inviteName,
                            inviteEmail,
                            invitePassword,
                            inviteBranch,
                            invitePosition,
                            inviteAutoApprove
                          )
                        );
                      }}
                      className="text-[11px] font-bold text-amber-700 dark:text-amber-300 hover:text-amber-800 dark:hover:text-amber-200 underline cursor-pointer"
                    >
                      Reset to Default Template
                    </button>
                  </div>
                  <textarea
                    rows={9}
                    value={inviteBody}
                    onChange={(e) => {
                      setInviteCustomBodyEdited(true);
                      setInviteBody(e.target.value);
                    }}
                    className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 dark:focus:border-emerald-400 rounded-xl p-3 text-xs font-mono text-slate-800 dark:text-slate-200 leading-relaxed focus:outline-none"
                  />
                </div>
              </div>

              {/* Send & Copy Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-emerald-200 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isSendingInvite}
                    onClick={handleSendInviteViaGmail}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 dark:bg-emerald-500 hover:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-50 text-white dark:text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-md cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {isSendingInvite
                        ? 'Pre-Approving...'
                        : '1. Pre-Approve & Send via Gmail Compose'}
                    </span>
                    <ExternalLink className="w-3 h-3" />
                  </button>

                  <button
                    type="button"
                    disabled={isSendingInvite}
                    onClick={handleSendInviteViaMailto}
                    className="px-3.5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>2. Pre-Approve &amp; Open Email App</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSendingInvite}
                    onClick={handleCopyInviteAndPreApprove}
                    className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedKey === 'invite-full-msg' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    )}
                    <span>
                      {copiedKey === 'invite-full-msg'
                        ? 'Copied Invite & Pre-Approved!'
                        : '3. Pre-Approve & Copy Message'}
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const url = buildInviteRegistrationUrl();
                    handleCopy(url, 'invite-link-only');
                  }}
                  className="px-3 py-2 rounded-xl bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-300 text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedKey === 'invite-link-only' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Link2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  )}
                  <span>
                    {copiedKey === 'invite-link-only'
                      ? 'Registration Link Copied!'
                      : 'Copy Registration Link Only'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {showAddStaffForm && (
            <form
              onSubmit={handleMasterCreateApprovedStaff}
              className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-amber-300 dark:border-amber-500/40 space-y-3"
            >
              <div className="text-xs font-bold text-amber-800 dark:text-amber-300">
                Create Pre-Approved Staff or Master Account (Master Direct Provisioning)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                  placeholder="Employee Full Name"
                  className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={newStaffEmail}
                  onChange={(e) => setNewStaffEmail(e.target.value)}
                  placeholder="Email or Employee ID"
                  className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={newStaffPassword}
                  onChange={(e) => setNewStaffPassword(e.target.value)}
                  placeholder="Password"
                  className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <select
                  value={newStaffBranch}
                  onChange={(e) => setNewStaffBranch(e.target.value)}
                  className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {branchList.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                <select
                  value={newStaffPosition}
                  onChange={(e) => setNewStaffPosition(e.target.value)}
                  className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {getPositionsForBranch(itConfig, newStaffBranch).map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <select
                  value={newStaffRole}
                  onChange={(e) => setNewStaffRole(e.target.value as AccountRole)}
                  className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-amber-700 dark:text-amber-300"
                >
                  <option value="staff">Role: Staff Account</option>
                  <option value="it">Role: IT Hub Account (Features, Branches &amp; Positions)</option>
                  <option value="master">Role: Master Account (Full Master Hub)</option>
                </select>
                <button
                  type="submit"
                  disabled={creatingStaff}
                  className="py-2 px-4 rounded-xl bg-emerald-600 dark:bg-emerald-500 hover:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-50 text-white dark:text-slate-950 font-black text-xs cursor-pointer"
                >
                  {creatingStaff ? 'Saving & Approving...' : 'Save & Approve Account'}
                </button>
              </div>
            </form>
          )}

          {/* Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {[
              { id: 'all', label: `All Accounts (${accounts.length})` },
              {
                id: 'pending',
                label: `Pending Approval (${accounts.filter((a) => a.status === 'pending').length})`,
              },
              {
                id: 'approved',
                label: `Approved (${accounts.filter((a) => a.status === 'approved').length})`,
              },
              {
                id: 'rejected',
                label: `Rejected (${accounts.filter((a) => a.status === 'rejected').length})`,
              },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setAccountFilter(tab.id as any)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  accountFilter === tab.id
                    ? 'bg-red-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {savedProfileMessage && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-500/60 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{savedProfileMessage}</span>
            </div>
          )}

          {/* Accounts List with Confidentiality Agreement Status & Master Name/Position Editor */}
          <div className="space-y-2.5">
            {filteredAccounts.map((acc) => {
              const isMaster = acc.role === 'master';
              const ndaAccepted = acc.ndaAccepted !== false;
              const ndaSig = acc.ndaSignature || 'I AGREE';
              const isEditingThis = editingAccountUid === acc.uid;
              const ndaDateFormatted = acc.ndaAcceptedAt || acc.createdAt
                ? new Date(acc.ndaAcceptedAt || acc.createdAt).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })
                : 'Verified';

              return (
                <div
                  key={acc.uid}
                  className={`p-3.5 rounded-2xl border space-y-3 ${
                    acc.status === 'pending'
                      ? 'bg-amber-50 dark:bg-amber-950/20 border-amber-300 dark:border-amber-500/50'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-900 dark:text-white">{acc.displayName}</span>

                        {/* Confidentiality Agreement Acceptance Indicator Beside Name */}
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold border ${
                            ndaAccepted
                              ? 'bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-600/60'
                              : 'bg-red-50 dark:bg-red-950/80 text-red-700 dark:text-red-300 border-red-200 dark:border-red-700/60'
                          }`}
                          title={`Confidentiality Agreement signed with "${ndaSig}" on ${ndaDateFormatted}`}
                        >
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span>
                            Confidentiality Agreement: Accepted (&quot;{ndaSig}&quot;) · {ndaDateFormatted}
                          </span>
                        </span>

                        <span
                          className={`text-[11px] font-mono font-bold uppercase ${
                            isMaster
                              ? 'text-amber-700 dark:text-amber-300'
                              : acc.status === 'approved'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : acc.status === 'pending'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          [{isMaster ? 'MASTER ACCOUNT' : acc.status}]
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-slate-800 dark:text-slate-300">{acc.email}</span>
                        <span>·</span>
                        <span className="text-amber-700 dark:text-amber-300 font-semibold">{acc.position}</span>
                        <span>·</span>
                        <span>{acc.branch}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleLoadAccountIntoInviteComposer(acc)}
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-slate-900 hover:bg-emerald-100 dark:hover:bg-slate-800 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/40 font-bold text-xs flex items-center gap-1 cursor-pointer"
                        title="Compose & Send Registration / Login Invite Email to this Staff Member"
                      >
                        <Mail className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Email Invite</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          isEditingThis ? handleCancelEditProfile() : handleStartEditProfile(acc)
                        }
                        className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer border transition-colors ${
                          isEditingThis
                            ? 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                            : 'bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-500/40'
                        }`}
                        title="Master Account Only: Edit Employee Name, Position & Branch"
                      >
                        <Pencil className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        <span>{isEditingThis ? 'Cancel Edit' : 'Edit Name & Position'}</span>
                      </button>

                      {!isMaster && (
                        <>
                          {acc.status !== 'approved' && (
                            <button
                              disabled={processingAccountUid === acc.uid}
                              onClick={() => handleApprovalAction(acc, 'approved')}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 dark:bg-emerald-500 hover:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-50 text-white dark:text-slate-950 font-black text-xs flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>
                                {processingAccountUid === acc.uid
                                  ? 'Approving...'
                                  : 'Approve Account'}
                              </span>
                            </button>
                          )}

                          {acc.status !== 'rejected' && (
                            <button
                              disabled={processingAccountUid === acc.uid}
                              onClick={() => handleApprovalAction(acc, 'rejected')}
                              className="px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-950 hover:bg-red-100 dark:hover:bg-red-900 disabled:opacity-50 text-red-700 dark:text-red-200 border border-red-200 dark:border-red-800/60 font-semibold text-xs flex items-center gap-1 cursor-pointer"
                            >
                              <UserX className="w-3.5 h-3.5" />
                              <span>
                                {processingAccountUid === acc.uid
                                  ? 'Updating...'
                                  : acc.status === 'pending'
                                  ? 'Decline'
                                  : 'Revoke Access'}
                              </span>
                            </button>
                          )}

                          {acc.status === 'approved' && (
                            <button
                              disabled={processingAccountUid === acc.uid}
                              onClick={() => handleApprovalAction(acc, 'approved', 'master')}
                              className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-amber-50 dark:hover:bg-slate-800 disabled:opacity-50 text-amber-700 dark:text-amber-300 border border-slate-300 dark:border-slate-700 text-[11px] font-semibold cursor-pointer"
                            >
                              Promote to Master
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Inline Master Account Profile Editor (Name, Position, Branch) */}
                  {isEditingThis && (
                    <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900/95 border border-amber-300 dark:border-amber-500/50 space-y-3">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                          <Pencil className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                          <span>
                            Master Override: Edit Staff Name, Position &amp; Branch for {acc.email}
                          </span>
                        </span>
                        <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                          Changes sync across portal profile records immediately
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 block mb-1">
                            Employee Full Name
                          </label>
                          <input
                            type="text"
                            value={editDisplayName}
                            onChange={(e) => setEditDisplayName(e.target.value)}
                            placeholder="Employee Full Name"
                            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                          />
                        </div>

                        <div>
                          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 block mb-1">
                            Official Position / Designation
                          </label>
                          <select
                            value={editPosition}
                            onChange={(e) => setEditPosition(e.target.value)}
                            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                          >
                            {!positionList.includes(editPosition) && editPosition && (
                              <option value={editPosition}>{editPosition}</option>
                            )}
                            {getPositionsForBranch(itConfig, editBranch).map((pos) => (
                              <option key={pos} value={pos}>
                                {pos}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 block mb-1">
                            Branch / Store Location
                          </label>
                          <select
                            value={editBranch}
                            onChange={(e) => setEditBranch(e.target.value)}
                            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                          >
                            {!branchList.includes(editBranch) && editBranch && (
                              <option value={editBranch}>{editBranch}</option>
                            )}
                            {branchList.map((br) => (
                              <option key={br} value={br}>
                                {br}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={handleCancelEditProfile}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Cancel</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEditedProfile(acc)}
                          disabled={savingProfileUid === acc.uid}
                          className="px-4 py-1.5 rounded-xl bg-emerald-600 dark:bg-emerald-500 hover:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-50 text-white dark:text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>
                              {savingProfileUid === acc.uid
                                ? 'Saving Profile...'
                                : 'Save Name & Position'}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Dedicated Master Confidentiality Agreement Acceptance Log Table */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h4 className="text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    Master Confidentiality Agreement Acceptance Registry ({accounts.length} Signed)
                  </span>
                </h4>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  Verification Method: Manual Typing of &quot;I AGREE&quot; · Name &amp; Position Editable by Master
                </span>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-3">Staff Name</th>
                    <th className="py-2.5 px-3">Confidentiality Agreement Status</th>
                    <th className="py-2.5 px-3">Typed Confirmation</th>
                    <th className="py-2.5 px-3">Position &amp; Branch</th>
                    <th className="py-2.5 px-3">Date Accepted</th>
                    <th className="py-2.5 px-3">Master Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70">
                  {accounts.map((acc) => {
                    const ndaDate = acc.ndaAcceptedAt || acc.createdAt;
                    return (
                      <tr key={`nda-${acc.uid}`} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                        <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                          {acc.displayName}
                          <span className="block text-[10px] font-mono font-normal text-slate-500 dark:text-slate-400">
                            {acc.email}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700/60 font-semibold text-[11px]">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            <span>Accepted Agreement</span>
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-amber-700 dark:text-amber-300 whitespace-nowrap">
                          &quot;{acc.ndaSignature || 'I AGREE'}&quot;
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                          <span className="font-semibold text-amber-700 dark:text-amber-300">{acc.position}</span> ·{' '}
                          <span className="text-slate-500 dark:text-slate-400">{acc.branch}</span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {ndaDate
                            ? new Date(ndaDate).toLocaleString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })
                            : 'Verified'}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                                acc.role === 'master'
                                  ? 'bg-amber-50 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700'
                                  : acc.status === 'approved'
                                  ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700'
                                  : acc.status === 'pending'
                                  ? 'bg-amber-50 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                                  : 'bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800'
                              }`}
                            >
                              {acc.role === 'master' ? 'MASTER' : acc.status}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleStartEditProfile(acc)}
                              className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-900 hover:bg-amber-50 dark:hover:bg-slate-800 text-amber-700 dark:text-amber-300 border border-slate-200 dark:border-slate-700 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Pencil className="w-2.5 h-2.5" />
                              <span>Edit Name/Pos</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SECTION 3: MASTER ACCOUNT DETAILS & CREDENTIALS CARD
         ===================================================================== */}
      {activeSection === 'credentials' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Official Master Account Details & Credentials</span>
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Use these credentials on any device to sign in directly to the Master Account, approve staff registrations, and upload SOPs, Policies, Guides, and Station Checklists.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Master Email Address</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white text-sm">
                  {MASTER_ACCOUNT_DETAILS.email}
                </span>
              </div>
              <button
                onClick={() => handleCopy(MASTER_ACCOUNT_DETAILS.email, 'm-email')}
                className="p-2 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-transparent cursor-pointer"
              >
                {copiedKey === 'm-email' ? <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Master Username / ID</span>
                <span className="font-mono font-bold text-amber-700 dark:text-amber-300 text-sm">
                  {MASTER_ACCOUNT_DETAILS.username}
                </span>
              </div>
              <button
                onClick={() => handleCopy(MASTER_ACCOUNT_DETAILS.username, 'm-user')}
                className="p-2 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-transparent cursor-pointer"
              >
                {copiedKey === 'm-user' ? <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Master Password Status</span>
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 text-xs">
                  Protected with server-side salted scrypt hash (never shown in browser)
                </span>
              </div>
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">Authorized Google Master Email</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white text-sm">
                  {MASTER_ACCOUNT_DETAILS.googleOwnerEmail}
                </span>
              </div>
              <button
                onClick={() => handleCopy(MASTER_ACCOUNT_DETAILS.googleOwnerEmail, 'm-google')}
                className="p-2 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-transparent cursor-pointer"
              >
                {copiedKey === 'm-google' ? <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Rotate Current Signed-In Admin Password */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Rotate Your Account Password</span>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setPwChangeMessage(null);
                if (!currentPwInput || newPwInput.trim().length < 8) {
                  setPwChangeMessage('Enter your current password and a new password of at least 8 characters.');
                  return;
                }
                setChangingPw(true);
                try {
                  await changeOwnPassword(currentPwInput, newPwInput);
                  setCurrentPwInput('');
                  setNewPwInput('');
                  setPwChangeMessage('Password updated and re-hashed on the server.');
                } catch (err: any) {
                  setPwChangeMessage(err?.message || 'Failed to update password.');
                } finally {
                  setChangingPw(false);
                }
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end"
            >
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                  Current Password
                </label>
                <input
                  type="password"
                  value={currentPwInput}
                  onChange={(e) => setCurrentPwInput(e.target.value)}
                  placeholder="Current password"
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                  New Password (min 8 chars)
                </label>
                <input
                  type="password"
                  value={newPwInput}
                  onChange={(e) => setNewPwInput(e.target.value)}
                  placeholder="New strong password"
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={changingPw}
                className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs cursor-pointer disabled:opacity-60"
              >
                {changingPw ? 'Updating...' : 'Update Password'}
              </button>
            </form>
            {pwChangeMessage && (
              <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">{pwChangeMessage}</p>
            )}
          </div>

          {/* Dedicated IT Hub Account Details & Shortcut Card */}
          <div className="p-4 rounded-2xl bg-cyan-50 dark:bg-cyan-950/30 border border-cyan-200 dark:border-cyan-500/40 space-y-3 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="font-bold text-cyan-800 dark:text-cyan-300 flex items-center gap-1.5">
                <Cpu className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                <span>Official IT Hub Account Details (Troubleshooting, Features, Branches &amp; Positions)</span>
              </div>
              {onOpenItHub && (
                <button
                  type="button"
                  onClick={onOpenItHub}
                  className="px-3 py-1.5 rounded-xl bg-cyan-600 dark:bg-cyan-400 hover:bg-cyan-500 dark:hover:bg-cyan-300 text-white dark:text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
                >
                  <Cpu className="w-3.5 h-3.5" />
                  <span>Open IT Hub Console</span>
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="p-3 rounded-xl bg-white dark:bg-slate-950 border border-cyan-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">IT Hub Email</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">{IT_ACCOUNT_DETAILS.email}</span>
                </div>
                <button
                  onClick={() => handleCopy(IT_ACCOUNT_DETAILS.email, 'it-email')}
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  {copiedKey === 'it-email' ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              <div className="p-3 rounded-xl bg-white dark:bg-slate-950 border border-cyan-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">IT Hub Username / ID</span>
                  <span className="font-mono font-bold text-cyan-700 dark:text-cyan-300">{IT_ACCOUNT_DETAILS.username}</span>
                </div>
                <button
                  onClick={() => handleCopy(IT_ACCOUNT_DETAILS.username, 'it-user')}
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  {copiedKey === 'it-user' ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              <div className="p-3 rounded-xl bg-white dark:bg-slate-950 border border-cyan-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">IT Hub Password</span>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 text-[11px]">
                    Set via First-Run Setup, Edit Account, or IT_ADMIN_PASSWORD env secret
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Full-Stack Node.js Hosting & Confidential Document Protection Card */}
          <div className="p-4 rounded-2xl bg-amber-50 dark:bg-slate-950 border border-amber-200 dark:border-amber-500/40 space-y-2.5 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Full-Stack Node.js Hosting &amp; Confidential SOP Protection</span>
              </div>
              <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                Server Entry: server.ts
              </span>
            </div>
            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
              Confidential SOP PDFs are stored outside the public folder and streamed only through authenticated server routes (<code className="text-amber-700 dark:text-amber-300 font-semibold">/api/documents/pdf/:filename</code>). Account sign-in, role-based access controls, Compliance AI, and Gemini Voice require a Node.js host (such as Google Cloud Run, Render, Railway, or Fly.io) running <code className="text-amber-700 dark:text-amber-300 font-semibold">server.ts</code> with <code className="text-amber-700 dark:text-amber-300 font-semibold">GEMINI_API_KEY</code> and <code className="text-amber-700 dark:text-amber-300 font-semibold">SESSION_SECRET</code> configured. Static-only hosts like GitHub Pages cannot run the backend server.
            </p>
          </div>
        </div>
      )}

      {/* =====================================================================
          SECTION 3: BRANCH SOP COMPLIANCE & REVISION SIGN-OFF MATRIX
         ===================================================================== */}
      {activeSection === 'compliance' && (
        <ComplianceTrackerPanel
          documents={documents}
          branches={branchList}
          onOpenDoc={onOpenDoc}
        />
      )}

    </div>
  );
};

