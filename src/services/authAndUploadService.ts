import {
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import {
  PortalUser,
  FoodSafetyDoc,
  DocumentType,
  DepartmentCategory,
  ItPortalConfig,
  ItFeatureFlags,
  CustomAppFeature,
  AccountRole,
} from '../types/foodSafety';

// Public non-secret account identifiers (NO passwords are ever stored in client code)
export const MASTER_ACCOUNT_DETAILS = {
  email: 'master@jiangnanhotpot.com',
  username: 'IKQA-MASTER',
  googleOwnerEmail: 'johndavedeleon005@gmail.com',
  displayName: 'John Dave De Leon (Master Admin)',
  position: 'L&D Specialist & FSCO (Master Account)',
  branch: 'Imperial Kitchen Group HQ - L&D Department',
};

export const IT_ACCOUNT_DETAILS = {
  email: 'it@jiangnanhotpot.com',
  username: 'IKQA-IT',
  displayName: 'Imperial Kitchen Group IT Hub Admin',
  position: 'IT Systems & Portal Administrator (IT Hub Account)',
  branch: 'Imperial Kitchen Group HQ - IT & Systems Department',
};

const LOCAL_IT_CONFIG_KEY = 'ikqa_it_portal_config_v2';
const SYNC_CHANNEL_NAME = 'ikqa_portal_sync_v2';

// Optional configured Node.js backend origin (empty = same-origin server.ts)
const CONFIGURED_API_BASE = (
  (import.meta as any).env?.VITE_API_BASE_URL || ''
)
  .trim()
  .replace(/\/+$/, '');

// Session token & user live strictly in JavaScript memory (NEVER localStorage or sessionStorage)
let activeSessionToken: string | null = null;
let activeSessionUser: PortalUser | null = null;
let cachedAccountsList: PortalUser[] = [];
const accountSyncListeners = new Set<(accounts: PortalUser[]) => void>();
const itConfigListeners = new Set<(config: ItPortalConfig) => void>();

// Wipe legacy insecure client-side account/password caches if present from earlier versions
if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem('ikqa_portal_accounts_v1');
    localStorage.removeItem('ikqa_active_session_v1');
  } catch {
    // ignore
  }
}

export function buildApiUrl(apiPath: string): string {
  const cleanPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  return CONFIGURED_API_BASE ? `${CONFIGURED_API_BASE}${cleanPath}` : cleanPath;
}

export function getSessionToken(): string | null {
  return activeSessionToken;
}

export function getAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra || {}) };
  if (activeSessionToken) {
    headers['Authorization'] = `Bearer ${activeSessionToken}`;
  }
  return headers;
}

export function setSessionState(user: PortalUser | null, token?: string | null) {
  activeSessionUser = user ? normalizePortalUser(user) : null;
  if (token !== undefined) {
    activeSessionToken = token || null;
  } else if (!user) {
    activeSessionToken = null;
  }
}

export function getSavedSessionUser(): PortalUser | null {
  return activeSessionUser;
}

export function saveSessionUser(user: PortalUser | null) {
  activeSessionUser = user ? normalizePortalUser(user) : null;
  if (!user) {
    activeSessionToken = null;
  }
}

export function toDeterministicUid(email: string): string {
  return `user-${email.trim().toLowerCase().replace(/[^a-z0-9]/g, '-').slice(0, 90)}`;
}

// Strict role checks based ONLY on server-assigned role (never untrusted position/branch strings)
export function isMasterAccountUser(user?: Partial<PortalUser> | null): boolean {
  return user?.role === 'master';
}

export function isItAccountUser(user?: Partial<PortalUser> | null): boolean {
  return user?.role === 'it';
}

export function normalizePortalUser<T extends PortalUser>(user: T): PortalUser {
  const role: AccountRole =
    user.role === 'master' ? 'master' : user.role === 'it' ? 'it' : 'staff';
  const status: 'pending' | 'approved' | 'rejected' =
    role === 'master' || role === 'it'
      ? 'approved'
      : user.status === 'approved' || user.status === 'rejected'
      ? user.status
      : 'pending';

  return {
    uid: user.uid,
    email: String(user.email || '').trim().toLowerCase(),
    displayName: String(user.displayName || '').trim() || 'Staff Member',
    position: String(user.position || 'Restaurant Staff').trim(),
    branch: String(user.branch || 'Jiangnan Hotpot - SM Mall of Asia').trim(),
    role,
    status,
    ndaAccepted: user.ndaAccepted ?? true,
    ndaSignature: user.ndaSignature || 'I AGREE',
    ndaAcceptedAt: user.ndaAcceptedAt || user.createdAt || new Date().toISOString(),
    createdAt: user.createdAt || new Date().toISOString(),
    updatedAt: user.updatedAt || new Date().toISOString(),
    authProvider: user.authProvider || 'staff_credentials',
    examReadinessStatus: user.examReadinessStatus,
    reviewQuizScore: user.reviewQuizScore,
    reviewQuizTotal: user.reviewQuizTotal,
    reviewQuizPercentage: user.reviewQuizPercentage,
    reviewQuizCompletedAt: user.reviewQuizCompletedAt,
  };
}

function broadcastAccountSync() {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(SYNC_CHANNEL_NAME);
      bc.postMessage({ type: 'ACCOUNTS_UPDATED', timestamp: Date.now() });
      bc.close();
    }
  } catch {
    // ignore
  }
}

function notifyAccountSyncListeners(accounts: PortalUser[]) {
  cachedAccountsList = accounts;
  accountSyncListeners.forEach((listener) => {
    try {
      listener(accounts);
    } catch {
      // ignore
    }
  });
}

async function apiRequest(
  path: string,
  init?: RequestInit,
  timeoutMs = 10000
): Promise<{ ok: boolean; status: number; data: any; networkError?: boolean }> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  const headers: Record<string, string> = {
    ...getAuthHeaders(),
    ...(init?.headers ? (init.headers as Record<string, string>) : {}),
  };

  try {
    const res = await fetch(buildApiUrl(path), {
      ...init,
      headers,
      signal: init?.signal || controller?.signal,
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      // Static-only host (such as GitHub Pages) returns HTML 404/index instead of JSON API response
      return {
        ok: false,
        status: res.status || 503,
        data: {
          error:
            'Node.js backend server is not running on this host. Deploy this app to a Node.js host (such as Cloud Run) rather than static-only hosting like GitHub Pages.',
        },
        networkError: true,
      };
    }
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch {
    return {
      ok: false,
      status: 0,
      data: {
        error:
          'Unable to reach the Node.js training server. Ensure server.ts is running (static hosts like GitHub Pages do not support server authentication, protected PDFs, or Gemini AI).',
      },
      networkError: true,
    };
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

// ============================================================================
// BACKEND HEALTH, PROTECTED BLOB FETCHER & FIRST-RUN BOOTSTRAP
// ============================================================================

export async function checkBackendHealth(): Promise<{
  reachable: boolean;
  geminiConfigured: boolean;
}> {
  const res = await apiRequest('/api/health', { method: 'GET' }, 4000);
  if (!res.ok || !res.data?.ok) {
    return { reachable: false, geminiConfigured: false };
  }
  return {
    reachable: true,
    geminiConfigured: Boolean(res.data.geminiConfigured),
  };
}

export interface BootstrapStatus {
  needsMasterSetup: boolean;
  needsItSetup: boolean;
  masterEmail: string;
  masterUsername: string;
  itEmail: string;
  itUsername: string;
  serverReachable: boolean;
}

export async function getBootstrapStatus(): Promise<BootstrapStatus> {
  const res = await apiRequest('/api/auth/bootstrap-status', { method: 'GET' }, 5000);
  if (!res.ok || res.networkError) {
    return {
      needsMasterSetup: false,
      needsItSetup: false,
      masterEmail: MASTER_ACCOUNT_DETAILS.email,
      masterUsername: MASTER_ACCOUNT_DETAILS.username,
      itEmail: IT_ACCOUNT_DETAILS.email,
      itUsername: IT_ACCOUNT_DETAILS.username,
      serverReachable: false,
    };
  }
  return {
    needsMasterSetup: Boolean(res.data?.needsMasterSetup),
    needsItSetup: Boolean(res.data?.needsItSetup),
    masterEmail: res.data?.masterEmail || MASTER_ACCOUNT_DETAILS.email,
    masterUsername: res.data?.masterUsername || MASTER_ACCOUNT_DETAILS.username,
    itEmail: res.data?.itEmail || IT_ACCOUNT_DETAILS.email,
    itUsername: res.data?.itUsername || IT_ACCOUNT_DETAILS.username,
    serverReachable: true,
  };
}

export async function claimInitialAdminPasswords(params: {
  masterPassword: string;
  itPassword?: string;
}): Promise<PortalUser> {
  const res = await apiRequest('/api/auth/bootstrap-claim', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok || !res.data?.user || !res.data?.token) {
    throw new Error(res.data?.error || 'Could not initialize administrator credentials.');
  }
  const normalized = normalizePortalUser(res.data.user);
  setSessionState(normalized, res.data.token);
  return normalized;
}

export async function changeOwnPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const res = await apiRequest('/api/auth/change-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  if (!res.ok) {
    throw new Error(res.data?.error || 'Failed to update password.');
  }
}

export async function fetchAuthenticatedBlobUrl(pdfUrl: string): Promise<string> {
  const targetUrl = pdfUrl.startsWith('http') ? pdfUrl : buildApiUrl(pdfUrl);
  const res = await fetch(targetUrl, {
    method: 'GET',
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new Error('Sign in with an approved staff account to view this confidential document.');
    }
    throw new Error(`Unable to load protected PDF document (HTTP ${res.status}).`);
  }
  const blob = await res.blob();
  if (!blob.type.includes('pdf') && blob.size < 100) {
    throw new Error('Protected PDF endpoint did not return a valid PDF file. Verify Node.js server hosting.');
  }
  return URL.createObjectURL(blob);
}

// ============================================================================
// AUTHENTICATION FLOWS (100% SERVER-AUTHORITATIVE)
// ============================================================================

export async function signInWithCredentials(
  identifier: string,
  password: string
): Promise<PortalUser> {
  const cleanId = identifier.trim();
  const cleanPw = password.trim();
  if (!cleanId || !cleanPw) {
    throw new Error('Please enter both your Email / ID and Password.');
  }

  const res = await apiRequest('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: cleanId, password: cleanPw }),
  });

  if (!res.ok || !res.data?.user || !res.data?.token) {
    throw new Error(
      res.data?.error || 'Invalid credentials. Verify your Email/ID and password.'
    );
  }

  const normalized = normalizePortalUser(res.data.user);
  setSessionState(normalized, res.data.token);
  return normalized;
}

export async function registerStaffAccount(params: {
  email: string;
  password: string;
  displayName: string;
  position: string;
  branch: string;
  ndaSignature?: string;
  role?: AccountRole;
  status?: 'pending' | 'approved' | 'rejected';
  preserveCurrentSession?: boolean;
}): Promise<PortalUser> {
  const cleanPw = (params.password || '').trim();
  if (cleanPw.length < 8) {
    throw new Error('Password must be at least 8 characters long.');
  }

  // Admin provisioning (when Master or IT admin creates an account from the Hub)
  if (
    params.preserveCurrentSession &&
    activeSessionToken &&
    (activeSessionUser?.role === 'master' || activeSessionUser?.role === 'it')
  ) {
    const res = await apiRequest('/api/auth/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: params.email.trim().toLowerCase(),
        password: cleanPw,
        displayName: params.displayName.trim(),
        position: params.position.trim(),
        branch: params.branch.trim(),
        role: params.role || 'staff',
        status: params.status || 'approved',
        ndaSignature: 'I AGREE',
      }),
    });
    if (!res.ok || !res.data?.user) {
      throw new Error(res.data?.error || 'Could not provision account.');
    }
    if (Array.isArray(res.data.accounts)) {
      notifyAccountSyncListeners(res.data.accounts.map(normalizePortalUser));
    }
    broadcastAccountSync();
    return normalizePortalUser(res.data.user);
  }

  // Public self-registration (server strictly enforces role: 'staff', status: 'pending')
  const res = await apiRequest('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: params.email.trim().toLowerCase(),
      password: cleanPw,
      displayName: params.displayName.trim(),
      position: params.position.trim(),
      branch: params.branch.trim(),
      ndaSignature: params.ndaSignature || 'I AGREE',
    }),
  });

  if (!res.ok || !res.data?.user || !res.data?.token) {
    throw new Error(res.data?.error || 'Account registration failed.');
  }

  const normalized = normalizePortalUser(res.data.user);
  if (!params.preserveCurrentSession) {
    setSessionState(normalized, res.data.token);
  }
  return normalized;
}

export async function signInWithGoogleAccount(
  defaultPosition = 'Kitchen / Service Staff',
  defaultBranch = 'Jiangnan Hotpot - SM Mall of Asia'
): Promise<PortalUser> {
  const result = await signInWithPopup(auth, googleProvider);
  const idToken = await result.user.getIdToken(true);

  const res = await apiRequest('/api/auth/google-sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      idToken,
      position: defaultPosition,
      branch: defaultBranch,
    }),
  });

  if (!res.ok || !res.data?.user || !res.data?.token) {
    throw new Error(res.data?.error || 'Google Sign-In verification failed on server.');
  }

  const normalized = normalizePortalUser(res.data.user);
  setSessionState(normalized, res.data.token);
  return normalized;
}

export async function signOutPortalUser(): Promise<void> {
  if (activeSessionToken) {
    await apiRequest('/api/auth/logout', { method: 'POST' }, 3000).catch(() => {});
  }
  try {
    await firebaseSignOut(auth);
  } catch {
    // ignore
  }
  cachedAccountsList = [];
  setSessionState(null, null);
}

export async function checkCurrentAccountStatus(user: PortalUser): Promise<PortalUser> {
  if (!activeSessionToken) return user;
  const res = await apiRequest(
    `/api/auth/status/${encodeURIComponent(user.uid)}?email=${encodeURIComponent(user.email)}`,
    { method: 'GET' },
    5000
  );
  if (res.ok && res.data?.user) {
    const normalized = normalizePortalUser(res.data.user);
    activeSessionUser = normalized;
    return normalized;
  }
  return user;
}

// ============================================================================
// MASTER & IT ACCOUNT MANAGEMENT (SERVER-ENFORCED RBAC)
// ============================================================================

export function generateSecureTempPassword(length = 12): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

export function getLocalPortalAccountsFast(): PortalUser[] {
  return cachedAccountsList;
}

export async function fetchAllPortalAccounts(_options?: {
  forceRefresh?: boolean;
}): Promise<PortalUser[]> {
  if (
    !activeSessionToken ||
    (activeSessionUser?.role !== 'master' && activeSessionUser?.role !== 'it')
  ) {
    return [];
  }
  const res = await apiRequest('/api/auth/accounts', { method: 'GET' }, 6000);
  if (res.ok && Array.isArray(res.data?.accounts)) {
    const normalized = res.data.accounts.map(normalizePortalUser);
    cachedAccountsList = normalized;
    return normalized;
  }
  return cachedAccountsList;
}

export function subscribeToPortalAccounts(
  callback: (accounts: PortalUser[]) => void
): () => void {
  accountSyncListeners.add(callback);

  const poll = async () => {
    if (!activeSessionToken || !activeSessionUser) return;
    if (activeSessionUser.role === 'master' || activeSessionUser.role === 'it') {
      const list = await fetchAllPortalAccounts();
      callback(list);
    } else {
      const updated = await checkCurrentAccountStatus(activeSessionUser);
      callback([updated]);
    }
  };

  poll();
  const timer = setInterval(poll, 8000);

  let bc: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(SYNC_CHANNEL_NAME);
      bc.onmessage = () => {
        poll();
      };
    }
  } catch {
    // ignore
  }

  return () => {
    accountSyncListeners.delete(callback);
    clearInterval(timer);
    if (bc) bc.close();
  };
}

export async function updateAccountApprovalStatus(
  target: PortalUser | string,
  status: 'approved' | 'rejected' | 'pending',
  role?: AccountRole,
  targetUser?: PortalUser
): Promise<PortalUser[]> {
  const targetUid = typeof target === 'string' ? target : target.uid;
  const targetEmail = typeof target === 'string' ? targetUser?.email : target.email;

  const res = await apiRequest('/api/auth/approve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      targetUid,
      targetEmail,
      status,
      role,
    }),
  });
  if (!res.ok) {
    throw new Error(res.data?.error || 'Failed to update account approval status.');
  }
  const accounts = Array.isArray(res.data?.accounts)
    ? res.data.accounts.map(normalizePortalUser)
    : await fetchAllPortalAccounts();
  notifyAccountSyncListeners(accounts);
  broadcastAccountSync();
  return accounts;
}

export async function updateStaffProfileByMaster(
  target: PortalUser,
  updates: {
    displayName?: string;
    position?: string;
    branch?: string;
    role?: AccountRole;
    status?: 'pending' | 'approved' | 'rejected';
    password?: string;
  }
): Promise<PortalUser[]> {
  const res = await apiRequest('/api/auth/update-profile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      targetUid: target.uid,
      targetEmail: target.email,
      displayName: updates.displayName,
      position: updates.position,
      branch: updates.branch,
      role: updates.role,
      status: updates.status,
      ...(updates.password && updates.password.trim()
        ? { password: updates.password.trim() }
        : {}),
    }),
  });
  if (!res.ok) {
    throw new Error(res.data?.error || 'Failed to update account profile.');
  }
  const accounts = Array.isArray(res.data?.accounts)
    ? res.data.accounts.map(normalizePortalUser)
    : await fetchAllPortalAccounts();
  notifyAccountSyncListeners(accounts);
  broadcastAccountSync();
  return accounts;
}

export async function deletePortalAccountByMaster(targetUid: string): Promise<PortalUser[]> {
  const res = await apiRequest(`/api/auth/accounts/${encodeURIComponent(targetUid)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    throw new Error(res.data?.error || 'Failed to delete account.');
  }
  const accounts = Array.isArray(res.data?.accounts)
    ? res.data.accounts.map(normalizePortalUser)
    : await fetchAllPortalAccounts();
  notifyAccountSyncListeners(accounts);
  broadcastAccountSync();
  return accounts;
}

export async function runItAccountRepairAndSync(): Promise<{
  totalSynced: number;
  repairedCount: number;
  accounts: PortalUser[];
}> {
  const accounts = await fetchAllPortalAccounts();
  notifyAccountSyncListeners(accounts);
  return {
    totalSynced: accounts.length,
    repairedCount: 0,
    accounts,
  };
}

// ============================================================================
// 50-QUESTION SOP REVIEW QUIZ READINESS
// ============================================================================

export async function saveReviewQuizCompletion(params: {
  user?: PortalUser;
  uid?: string;
  email?: string;
  displayName?: string;
  position?: string;
  branch?: string;
  score: number;
  totalQuestions: number;
  percentage?: number;
  completedAt?: string;
}): Promise<PortalUser> {
  const completedAt = params.completedAt || new Date().toISOString();
  const safePct =
    typeof params.percentage === 'number'
      ? params.percentage
      : Math.round((params.score / Math.max(1, params.totalQuestions)) * 100);
  const res = await apiRequest('/api/review-quiz/complete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      uid: params.uid || params.user?.uid || activeSessionUser?.uid,
      email: params.email || params.user?.email || activeSessionUser?.email,
      score: params.score,
      totalQuestions: params.totalQuestions,
      percentage: safePct,
      completedAt,
    }),
  });
  if (!res.ok || !res.data?.user) {
    throw new Error(res.data?.error || 'Could not record Review Quiz completion.');
  }
  const updated = normalizePortalUser(res.data.user);
  if (activeSessionUser && activeSessionUser.uid === updated.uid) {
    activeSessionUser = updated;
  }
  broadcastAccountSync();
  return updated;
}

export async function resetReviewQuizStatusForUser(
  targetUser: PortalUser
): Promise<PortalUser[]> {
  const res = await apiRequest('/api/review-quiz/reset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid: targetUser.uid, email: targetUser.email }),
  });
  if (!res.ok) {
    throw new Error(res.data?.error || 'Could not reset Review Quiz readiness status.');
  }
  const accounts = Array.isArray(res.data?.accounts)
    ? res.data.accounts.map(normalizePortalUser)
    : await fetchAllPortalAccounts();
  notifyAccountSyncListeners(accounts);
  broadcastAccountSync();
  return accounts;
}

// ============================================================================
// CUSTOM DOCUMENTS (MASTER UPLOAD & APPROVED READ)
// ============================================================================

export function saveDocumentsToLocalStorage(docs: FoodSafetyDoc[]) {
  try {
    const customOnly = docs.filter((d) => d.isCustom);
    localStorage.setItem('ikqa_custom_docs_v3', JSON.stringify(customOnly));
  } catch {
    // ignore
  }
}

export async function fetchServerCustomDocuments(): Promise<FoodSafetyDoc[]> {
  if (!activeSessionToken) return [];
  const res = await apiRequest('/api/custom-documents', { method: 'GET' }, 6000);
  if (res.ok && Array.isArray(res.data?.documents)) {
    return res.data.documents;
  }
  return [];
}

export async function parseDocumentWithAI(params: {
  rawText: string;
  docType: DocumentType;
  code?: string;
  title?: string;
  category?: DepartmentCategory;
  existingCustomCount?: number;
}): Promise<{ document: FoodSafetyDoc; aiStructured: boolean }> {
  const res = await apiRequest(
    '/api/documents/ai-parse',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    },
    30000
  );
  if (!res.ok || !res.data?.document) {
    throw new Error(res.data?.error || 'Could not parse document on server.');
  }
  return {
    document: res.data.document,
    aiStructured: Boolean(res.data.aiStructured),
  };
}

export async function publishCustomDocument(doc: FoodSafetyDoc): Promise<FoodSafetyDoc> {
  const res = await apiRequest('/api/custom-documents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document: doc }),
  });
  if (!res.ok) {
    throw new Error(res.data?.error || 'Could not publish custom document.');
  }
  return (res.data?.document || doc) as FoodSafetyDoc;
}

export async function updateCustomDocument(
  docId: string,
  updates: Partial<FoodSafetyDoc>,
  options?: { bumpRevision?: boolean; revisionPurpose?: string }
): Promise<FoodSafetyDoc> {
  const res = await apiRequest(`/api/custom-documents/${encodeURIComponent(docId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      updates,
      bumpRevision: !!options?.bumpRevision,
      revisionPurpose: options?.revisionPurpose || '',
    }),
  });
  if (!res.ok || !res.data?.document) {
    throw new Error(res.data?.error || 'Could not update custom document.');
  }
  return res.data.document as FoodSafetyDoc;
}

export async function importCustomDocuments(
  documents: FoodSafetyDoc[]
): Promise<{ importedCount: number; documents: FoodSafetyDoc[] }> {
  const res = await apiRequest('/api/custom-documents/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ documents }),
  });
  if (!res.ok || !Array.isArray(res.data?.documents)) {
    throw new Error(res.data?.error || 'Could not import custom SOP documents.');
  }
  return {
    importedCount: Number(res.data.importedCount) || 0,
    documents: res.data.documents as FoodSafetyDoc[],
  };
}

export async function removeCustomDocument(docId: string): Promise<FoodSafetyDoc[]> {
  const res = await apiRequest(`/api/custom-documents/${encodeURIComponent(docId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    throw new Error(res.data?.error || 'Could not delete custom document.');
  }
  return Array.isArray(res.data?.documents) ? res.data.documents : [];
}

// ============================================================================
// SERVER-SYNCED PER-USER SOP SIGN-OFFS, BOOKMARKS & BRANCH COMPLIANCE TRACKER
// ============================================================================

export async function fetchMyUserProgress(): Promise<{
  uid: string;
  acknowledgments: Record<string, { docId: string; docCode?: string; revision: number; acknowledgedAt: string }>;
  bookmarks: string[];
  updatedAt: string;
}> {
  const res = await apiRequest('/api/user-progress/me', { method: 'GET' }, 8000);
  if (!res.ok) {
    throw new Error(res.data?.error || 'Could not load your SOP sign-off progress.');
  }
  return {
    uid: String(res.data?.uid || ''),
    acknowledgments:
      res.data?.acknowledgments && typeof res.data.acknowledgments === 'object'
        ? res.data.acknowledgments
        : {},
    bookmarks: Array.isArray(res.data?.bookmarks) ? res.data.bookmarks : [],
    updatedAt: String(res.data?.updatedAt || new Date().toISOString()),
  };
}

export async function setSopAcknowledgment(params: {
  docId: string;
  docCode?: string;
  revision: number;
  acknowledged: boolean;
}): Promise<{
  acknowledgments: Record<string, { docId: string; docCode?: string; revision: number; acknowledgedAt: string }>;
  bookmarks: string[];
  updatedAt: string;
}> {
  const res = await apiRequest('/api/user-progress/acknowledge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(res.data?.error || 'Could not save SOP sign-off on the server.');
  }
  return {
    acknowledgments:
      res.data?.acknowledgments && typeof res.data.acknowledgments === 'object'
        ? res.data.acknowledgments
        : {},
    bookmarks: Array.isArray(res.data?.bookmarks) ? res.data.bookmarks : [],
    updatedAt: String(res.data?.updatedAt || new Date().toISOString()),
  };
}

export async function setSopBookmark(params: {
  docId: string;
  bookmarked: boolean;
}): Promise<{
  acknowledgments: Record<string, { docId: string; docCode?: string; revision: number; acknowledgedAt: string }>;
  bookmarks: string[];
  updatedAt: string;
}> {
  const res = await apiRequest('/api/user-progress/bookmark', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(res.data?.error || 'Could not update bookmark on the server.');
  }
  return {
    acknowledgments:
      res.data?.acknowledgments && typeof res.data.acknowledgments === 'object'
        ? res.data.acknowledgments
        : {},
    bookmarks: Array.isArray(res.data?.bookmarks) ? res.data.bookmarks : [],
    updatedAt: String(res.data?.updatedAt || new Date().toISOString()),
  };
}

export async function fetchComplianceOverview(): Promise<{
  records: {
    uid: string;
    email: string;
    displayName: string;
    position: string;
    branch: string;
    role: 'master' | 'it' | 'staff';
    status: 'pending' | 'approved' | 'rejected';
    acknowledgments: Record<string, { docId: string; docCode?: string; revision: number; acknowledgedAt: string }>;
    updatedAt?: string;
  }[];
  generatedAt: string;
}> {
  const res = await apiRequest('/api/compliance/overview', { method: 'GET' }, 10000);
  if (!res.ok || !Array.isArray(res.data?.records)) {
    throw new Error(res.data?.error || 'Could not load branch compliance overview.');
  }
  return {
    records: res.data.records,
    generatedAt: String(res.data?.generatedAt || new Date().toISOString()),
  };
}

// ============================================================================
// IT HUB CONFIGURATION, FEATURE MANAGER, BRANCHES & POSITIONS
// ============================================================================

export const DEFAULT_BRANCH_LIST: string[] = [
  'Jiangnan Hotpot - SM Mall of Asia',
  'Jiangnan Hotpot - BGC High Street',
  'Jiangnan Hotpot - Banawe QC',
  'Jiangnan Hotpot - Makati Paseo',
  'Jiangnan Hotpot - Greenhills',
  'Jiangnan Hotpot - Alabang Town Center',
  'Imperial Kitchen Group - Central Commissary',
  'Imperial Kitchen Group HQ - L&D / QA / SCM',
  'Imperial Kitchen Group HQ - IT & Systems Department',
];

export const DEFAULT_POSITION_LIST: string[] = [
  'FOH Receptionist',
  'FOH Server / Dining Attendant',
  'Cashier / Billing Specialist',
  'Kitchen Shift Lead',
  'Hotpot & Broth Station Cook',
  'Meat Slicing & Grill Specialist',
  'Dishwashing & Stewarding Staff',
  'Branch Supervisor / Store Manager',
  'Quality Assurance (QA) Auditor',
  'Commissary Production / Logistics Staff',
  'L&D Specialist & FSCO (Master Account)',
  'IT Systems & Portal Administrator (IT Hub Account)',
];

export const DEFAULT_IT_FEATURE_FLAGS: ItFeatureFlags = {
  enableQuickSearch: true,
  enableQuickReferenceTab: true,
  enableTrainingGamesTab: true,
  enableReceptionistSimulator: true,
  enableHazardArcadeGame: true,
  enableAudioTtsTab: true,
  enableTrainingQuizTab: true,
  enableAiAssistant: true,
  enableBookmarks: true,
  enableConfidentialityGatePopup: true,
  enablePhoneFrameToggle: true,
};

export const DEFAULT_IT_PORTAL_CONFIG: ItPortalConfig = {
  branches: [...DEFAULT_BRANCH_LIST],
  positions: [...DEFAULT_POSITION_LIST],
  branchPositionsMap: {},
  featureFlags: { ...DEFAULT_IT_FEATURE_FLAGS },
  customFeatures: [],
  maintenanceBanner: '',
  updatedAt: '2026-01-01T00:00:00.000Z',
  updatedBy: IT_ACCOUNT_DETAILS.displayName,
};

export function normalizeItPortalConfig(raw?: Partial<ItPortalConfig> | null): ItPortalConfig {
  if (!raw || typeof raw !== 'object') {
    return JSON.parse(JSON.stringify(DEFAULT_IT_PORTAL_CONFIG));
  }

  const branches =
    Array.isArray(raw.branches) && raw.branches.length > 0
      ? Array.from(new Set(raw.branches.map((b) => String(b || '').trim()).filter(Boolean)))
      : [...DEFAULT_BRANCH_LIST];

  const positions =
    Array.isArray(raw.positions) && raw.positions.length > 0
      ? Array.from(new Set(raw.positions.map((p) => String(p || '').trim()).filter(Boolean)))
      : [...DEFAULT_POSITION_LIST];

  const branchPositionsMap: Record<string, string[]> = {};
  if (raw.branchPositionsMap && typeof raw.branchPositionsMap === 'object') {
    for (const [bKey, pList] of Object.entries(raw.branchPositionsMap)) {
      if (Array.isArray(pList)) {
        const cleaned = Array.from(
          new Set(pList.map((p) => String(p || '').trim()).filter(Boolean))
        );
        if (cleaned.length > 0) {
          branchPositionsMap[bKey] = cleaned;
        }
      }
    }
  }

  const featureFlags: ItFeatureFlags = {
    ...DEFAULT_IT_FEATURE_FLAGS,
    ...(raw.featureFlags && typeof raw.featureFlags === 'object' ? raw.featureFlags : {}),
  };

  const customFeatures: CustomAppFeature[] = Array.isArray(raw.customFeatures)
    ? raw.customFeatures
        .filter(
          (f) =>
            f &&
            f.title &&
            f.id !== 'feat-it-support-hotline' &&
            !String(f.title).toLowerCase().includes('it & pos systems support')
        )
        .map((f, idx) => ({
          id: f.id || `custom-feat-${idx + 1}`,
          title: String(f.title).trim(),
          description: String(f.description || '').trim(),
          badge: String(f.badge || 'Active Module').trim(),
          category: (['Operations', 'Training', 'Compliance', 'Announcement'].includes(f.category)
            ? f.category
            : 'Operations') as CustomAppFeature['category'],
          enabled: f.enabled !== false,
          actionLabel: f.actionLabel ? String(f.actionLabel).trim() : undefined,
          targetTab: f.targetTab,
          createdAt: f.createdAt || new Date().toISOString(),
        }))
    : [];

  return {
    branches,
    positions,
    branchPositionsMap,
    featureFlags,
    customFeatures,
    maintenanceBanner: typeof raw.maintenanceBanner === 'string' ? raw.maintenanceBanner : '',
    updatedAt: raw.updatedAt || new Date().toISOString(),
    updatedBy: raw.updatedBy || IT_ACCOUNT_DETAILS.displayName,
  };
}

export function getPositionsForBranch(
  config: ItPortalConfig | null | undefined,
  branchName?: string
): string[] {
  const safeConfig = normalizeItPortalConfig(config);
  if (!branchName) return safeConfig.positions;
  const branchSpecific = safeConfig.branchPositionsMap?.[branchName];
  if (Array.isArray(branchSpecific) && branchSpecific.length > 0) {
    return branchSpecific;
  }
  return safeConfig.positions;
}

export function getLocalItPortalConfig(): ItPortalConfig {
  try {
    const raw = localStorage.getItem(LOCAL_IT_CONFIG_KEY);
    if (raw) {
      return normalizeItPortalConfig(JSON.parse(raw));
    }
  } catch {
    // ignore
  }
  return normalizeItPortalConfig(DEFAULT_IT_PORTAL_CONFIG);
}

export function saveLocalItPortalConfig(config: ItPortalConfig): ItPortalConfig {
  const normalized = normalizeItPortalConfig(config);
  try {
    localStorage.setItem(LOCAL_IT_CONFIG_KEY, JSON.stringify(normalized));
  } catch {
    // ignore
  }
  itConfigListeners.forEach((cb) => {
    try {
      cb(normalized);
    } catch {
      // ignore
    }
  });
  return normalized;
}

export async function fetchItPortalConfig(): Promise<ItPortalConfig> {
  const res = await apiRequest('/api/it-config', { method: 'GET' }, 4000);
  if (res.ok && res.data?.config) {
    return saveLocalItPortalConfig(res.data.config);
  }
  return getLocalItPortalConfig();
}

export function subscribeToItPortalConfig(
  callback: (config: ItPortalConfig) => void
): () => void {
  itConfigListeners.add(callback);
  fetchItPortalConfig().then(callback).catch(() => {});
  return () => {
    itConfigListeners.delete(callback);
  };
}

export async function saveItPortalConfig(
  nextPartial: Partial<ItPortalConfig>,
  updatedBy?: string
): Promise<ItPortalConfig> {
  const current = getLocalItPortalConfig();
  const merged = normalizeItPortalConfig({
    ...current,
    ...nextPartial,
    featureFlags: {
      ...current.featureFlags,
      ...(nextPartial.featureFlags || {}),
    },
    updatedAt: new Date().toISOString(),
    updatedBy: updatedBy || activeSessionUser?.displayName || IT_ACCOUNT_DETAILS.displayName,
  });

  const res = await apiRequest('/api/it-config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ config: merged }),
  });

  if (!res.ok) {
    throw new Error(res.data?.error || 'Failed to save IT portal configuration.');
  }

  return saveLocalItPortalConfig(res.data?.config || merged);
}
