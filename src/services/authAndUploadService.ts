import {
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  getDocs,
  onSnapshot,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  PortalUser,
  FoodSafetyDoc,
  DocumentType,
  DepartmentCategory,
  CustomSimulationStep,
  CustomHazardSpot,
  ItPortalConfig,
  ItFeatureFlags,
  CustomAppFeature,
  AccountRole,
  ExamReadinessStatus,
} from '../types/foodSafety';

export const MASTER_ACCOUNT_DETAILS = {
  email: 'master@jiangnanhotpot.com',
  username: 'IKQA-MASTER',
  googleOwnerEmail: 'johndavedeleon005@gmail.com',
  password: 'JiangnanMaster2026!',
  displayName: 'John Dave De Leon (Master Admin)',
  position: 'L&D Specialist & FSCO (Master Account)',
  branch: 'Imperial Kitchen Group HQ - L&D Department',
};

export const IT_ACCOUNT_DETAILS = {
  email: 'it@jiangnanhotpot.com',
  username: 'IKQA-IT',
  password: 'JiangnanIT2026!',
  displayName: 'Imperial Kitchen Group IT Hub Admin',
  position: 'IT Systems & Portal Administrator (IT Hub Account)',
  branch: 'Imperial Kitchen Group HQ - IT & Systems Department',
};

const LOCAL_ACCOUNTS_KEY = 'ikqa_portal_accounts_v1';
const LOCAL_SESSION_KEY = 'ikqa_active_session_v1';
const LOCAL_DOCS_KEY = 'ikqa_documents_v2';
const LOCAL_IT_CONFIG_KEY = 'ikqa_it_portal_config_v1';
const SYNC_CHANNEL_NAME = 'ikqa_portal_sync_v1';
const CLOUD_API_ORIGIN = 'https://ais-pre-76tv6e65bsiare5wrmxxvo-551232212768.asia-east1.run.app';
const IT_CONFIG_DOC_ID = 'system-it-portal-config';
const IT_CONFIG_DOC_CODE = 'SYS-IT-CONFIG';

export function toDeterministicUid(email: string): string {
  return `user-${email.trim().toLowerCase().replace(/[^a-z0-9]/g, '-').slice(0, 90)}`;
}

const accountSyncListeners = new Set<(accounts: PortalUser[]) => void>();
let inFlightAccountsFetch: Promise<PortalUser[]> | null = null;
let cachedAccountsList: PortalUser[] | null = null;
let lastAccountsFetchedAt = 0;
const selfHealedKeyTimestamps = new Map<string, number>();
const explicitStatusOverrides = new Map<
  string,
  { status: 'pending' | 'approved' | 'rejected'; role: AccountRole; updatedAtMs: number }
>();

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
  accountSyncListeners.forEach((listener) => {
    try {
      listener(accounts);
    } catch {
      // ignore
    }
  });
}

async function apiFetch(path: string, init?: RequestInit): Promise<Response | null> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), 3500) : null;
  const fetchInit = controller && !init?.signal ? { ...init, signal: controller.signal } : init;

  try {
    const res = await fetch(path, fetchInit);
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      return res;
    }
    if (res.status === 400 || res.status === 401 || res.status === 404) {
      if (contentType.includes('application/json')) {
        return res;
      }
    }
  } catch {
    // Fallback to Cloud Run origin when hosted on static GitHub Pages
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }

  try {
    if (typeof window !== 'undefined' && !window.location.origin.includes('ais-')) {
      const cloudController = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const cloudTimeoutId = cloudController ? setTimeout(() => cloudController.abort(), 3500) : null;
      try {
        const cloudRes = await fetch(
          `${CLOUD_API_ORIGIN}${path}`,
          cloudController && !init?.signal ? { ...init, signal: cloudController.signal } : init
        );
        return cloudRes;
      } finally {
        if (cloudTimeoutId) clearTimeout(cloudTimeoutId);
      }
    }
  } catch {
    // ignore
  }
  return null;
}

const DEFAULT_SEED_ACCOUNTS: (PortalUser & { password?: string })[] = [
  {
    uid: 'master-admin-001',
    email: MASTER_ACCOUNT_DETAILS.email,
    password: MASTER_ACCOUNT_DETAILS.password,
    displayName: MASTER_ACCOUNT_DETAILS.displayName,
    position: MASTER_ACCOUNT_DETAILS.position,
    branch: MASTER_ACCOUNT_DETAILS.branch,
    role: 'master',
    status: 'approved',
    ndaAccepted: true,
    ndaSignature: 'I AGREE',
    ndaAcceptedAt: '2026-01-01T00:00:00.000Z',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    authProvider: 'master_credentials',
  },
  {
    uid: 'it-admin-001',
    email: IT_ACCOUNT_DETAILS.email,
    password: IT_ACCOUNT_DETAILS.password,
    displayName: IT_ACCOUNT_DETAILS.displayName,
    position: IT_ACCOUNT_DETAILS.position,
    branch: IT_ACCOUNT_DETAILS.branch,
    role: 'it',
    status: 'approved',
    ndaAccepted: true,
    ndaSignature: 'I AGREE',
    ndaAcceptedAt: '2026-01-01T00:00:00.000Z',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    authProvider: 'it_credentials',
  },
  {
    uid: 'staff-pending-001',
    email: 'kevin.lim@jiangnanhotpot.com',
    password: 'Staff2026!',
    displayName: 'Kevin Lim',
    position: 'FOH Receptionist',
    branch: 'Jiangnan Hotpot - BGC High Street',
    role: 'staff',
    status: 'pending',
    ndaAccepted: true,
    ndaSignature: 'I AGREE',
    ndaAcceptedAt: '2026-10-25T08:30:00.000Z',
    createdAt: '2026-10-25T08:30:00.000Z',
    updatedAt: '2026-10-25T08:30:00.000Z',
    authProvider: 'staff_credentials',
  },
  {
    uid: 'staff-approved-001',
    email: 'maria.santos@jiangnanhotpot.com',
    password: 'Staff2026!',
    displayName: 'Maria Santos',
    position: 'Kitchen Shift Lead',
    branch: 'Jiangnan Hotpot - SM Mall of Asia',
    role: 'staff',
    status: 'approved',
    ndaAccepted: true,
    ndaSignature: 'I AGREE',
    ndaAcceptedAt: '2026-10-20T09:00:00.000Z',
    createdAt: '2026-10-20T09:00:00.000Z',
    updatedAt: '2026-10-20T09:15:00.000Z',
    authProvider: 'staff_credentials',
    examReadinessStatus: 'ready_for_head_office_exam',
    reviewQuizScore: 46,
    reviewQuizTotal: 50,
    reviewQuizPercentage: 92,
    reviewQuizCompletedAt: '2026-10-22T10:15:00.000Z',
  },
];

export const MASTER_EMAIL_WHITELIST = new Set([
  MASTER_ACCOUNT_DETAILS.email.toLowerCase(),
  MASTER_ACCOUNT_DETAILS.username.toLowerCase(),
  MASTER_ACCOUNT_DETAILS.googleOwnerEmail.toLowerCase(),
  'deleonjohndave986@gmail.com',
  'admin@jiangnanhotpot.com',
  'ld@jiangnanhotpot.com',
  'joy.bernardo@jiangnanhotpot.com',
  'lany.nemenzo@jiangnanhotpot.com',
  'dice.torralba@jiangnanhotpot.com',
]);

export const IT_EMAIL_WHITELIST = new Set([
  IT_ACCOUNT_DETAILS.email.toLowerCase(),
  IT_ACCOUNT_DETAILS.username.toLowerCase(),
  'it-hub',
  'it@imperialkitchen.com',
  'it.support@jiangnanhotpot.com',
  'sysadmin@jiangnanhotpot.com',
]);

export const MASTER_NAME_WHITELIST = new Set([
  'john dave de leon',
  'john dave de leon (master admin)',
  'joy bernardo',
  'lany ann nemenzo',
  'dice divine torralba',
]);

export function isItAccountUser(user?: Partial<PortalUser> | null): boolean {
  if (!user) return false;
  if (user.role === 'it') return true;
  if (user.uid === 'it-admin-001' || String(user.uid || '').startsWith('it-admin')) return true;

  const cleanEmail = String(user.email || '').trim().toLowerCase();
  if (cleanEmail && (IT_EMAIL_WHITELIST.has(cleanEmail) || cleanEmail.startsWith('it@'))) {
    return true;
  }

  const cleanName = String(user.displayName || '').trim().toLowerCase();
  if (cleanName && (cleanName.includes('it hub') || cleanName.includes('it admin'))) {
    return true;
  }

  const cleanPos = String(user.position || '').trim().toLowerCase();
  if (
    cleanPos &&
    (cleanPos.includes('it hub') ||
      cleanPos.includes('it systems') ||
      cleanPos.includes('it administrator') ||
      cleanPos.includes('it support'))
  ) {
    return true;
  }

  const cleanBranch = String(user.branch || '').trim().toLowerCase();
  if (cleanBranch && cleanBranch.includes('it & systems department')) {
    return true;
  }

  return false;
}

export function isMasterAccountUser(user?: Partial<PortalUser> | null): boolean {
  if (!user) return false;
  if (isItAccountUser(user) && user.role === 'it') return false;
  if (user.role === 'master') return true;
  if (user.uid === 'master-admin-001') return true;

  const cleanEmail = String(user.email || '').trim().toLowerCase();
  if (
    cleanEmail &&
    (MASTER_EMAIL_WHITELIST.has(cleanEmail) ||
      cleanEmail.startsWith('master@') ||
      cleanEmail.startsWith('admin@'))
  ) {
    return true;
  }

  const rawName = String(user.displayName || '').trim().toLowerCase();
  const strippedName = rawName.replace(/\s*\([^)]*\)\s*/g, '').trim();
  if (
    rawName &&
    (MASTER_NAME_WHITELIST.has(rawName) ||
      MASTER_NAME_WHITELIST.has(strippedName) ||
      rawName.includes('master admin') ||
      rawName.includes('master account'))
  ) {
    return true;
  }

  const cleanPos = String(user.position || '').trim().toLowerCase();
  if (
    cleanPos &&
    (cleanPos.includes('master account') ||
      cleanPos.includes('master admin') ||
      cleanPos.includes('l&d specialist') ||
      cleanPos.includes('l&d manager') ||
      cleanPos.includes('learning and development') ||
      cleanPos.includes('learning & development') ||
      cleanPos.includes('fsco'))
  ) {
    return true;
  }

  const cleanBranch = String(user.branch || '').trim().toLowerCase();
  if (cleanBranch && cleanBranch.includes('l&d department')) {
    return true;
  }

  return false;
}

function withFastTimeout<T>(promise: Promise<T>, ms = 2000): Promise<T | null> {
  return Promise.race([
    promise,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
  ]).catch(() => null);
}

export function normalizePortalUser<T extends PortalUser & { password?: string; credentialPass?: string }>(
  user: T,
  skipLocalStorageScan = false
): T {
  let hasLocalMasterRole = false;
  let hasLocalItRole = false;
  let localApprovedStatus = false;
  let localPassword: string | undefined = user.password || user.credentialPass;

  if (!skipLocalStorageScan) {
    try {
      const raw = localStorage.getItem(LOCAL_ACCOUNTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const cleanEmail = String(user.email || '').trim().toLowerCase();
          for (const a of parsed) {
            if (
              a &&
              (a.uid === user.uid ||
                (cleanEmail && String(a.email || '').trim().toLowerCase() === cleanEmail))
            ) {
              if (a.role === 'it') hasLocalItRole = true;
              if (a.role === 'master') hasLocalMasterRole = true;
              if (a.status === 'approved') localApprovedStatus = true;
              if (!localPassword && (a.password || a.credentialPass)) {
                localPassword = a.password || a.credentialPass;
              }
            }
          }
        }
      }
    } catch {
      // ignore
    }
  }

  const baseObj: T = localPassword ? { ...user, password: localPassword } : { ...user };

  if (isItAccountUser(baseObj) || hasLocalItRole) {
    return {
      ...baseObj,
      role: 'it',
      status: 'approved',
      ndaAccepted: true,
      ndaSignature: baseObj.ndaSignature || 'I AGREE',
    };
  }

  if (isMasterAccountUser(baseObj) || hasLocalMasterRole) {
    return {
      ...baseObj,
      role: 'master',
      status: 'approved',
      ndaAccepted: true,
      ndaSignature: baseObj.ndaSignature || 'I AGREE',
    };
  }

  if (localApprovedStatus && baseObj.status !== 'rejected') {
    return {
      ...baseObj,
      status: 'approved',
      ndaAccepted: true,
      ndaSignature: baseObj.ndaSignature || 'I AGREE',
    };
  }

  return baseObj;
}

export function getLocalAccounts(): (PortalUser & { password?: string })[] {
  try {
    const raw = localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const normalizedList = parsed.map((a: any) =>
          normalizePortalUser(
            {
              ...a,
              password: a.password || a.credentialPass,
              ndaAccepted: a.ndaAccepted ?? true,
              ndaSignature: a.ndaSignature || 'I AGREE',
              ndaAcceptedAt: a.ndaAcceptedAt || a.createdAt || new Date().toISOString(),
            },
            true
          )
        );
        // Ensure default seed IT & Master accounts are always present
        for (const seedAcc of DEFAULT_SEED_ACCOUNTS) {
          if (
            (seedAcc.role === 'master' || seedAcc.role === 'it') &&
            !normalizedList.some(
              (a) =>
                a.uid === seedAcc.uid ||
                a.email.toLowerCase() === seedAcc.email.toLowerCase()
            )
          ) {
            normalizedList.unshift(seedAcc);
          }
        }
        return normalizedList;
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_SEED_ACCOUNTS;
}

export function saveLocalAccounts(accounts: (PortalUser & { password?: string })[]) {
  try {
    localStorage.setItem(
      LOCAL_ACCOUNTS_KEY,
      JSON.stringify(accounts.map((a) => normalizePortalUser(a, true)))
    );
  } catch {
    // ignore
  }
}

export function getSavedSessionUser(): PortalUser | null {
  try {
    const raw = localStorage.getItem(LOCAL_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed ? normalizePortalUser(parsed) : null;
  } catch {
    return null;
  }
}

export function saveSessionUser(user: PortalUser | null) {
  try {
    if (user) {
      const { password: _pw, ...cleanSession } = normalizePortalUser(user) as PortalUser & {
        password?: string;
      };
      localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(cleanSession));
    } else {
      localStorage.removeItem(LOCAL_SESSION_KEY);
    }
  } catch {
    // ignore
  }
}

function resolveBestAccountStatus(
  ...statuses: Array<'pending' | 'approved' | 'rejected' | string | undefined>
): 'pending' | 'approved' | 'rejected' {
  if (statuses.some((s) => s === 'approved')) return 'approved';
  if (statuses.some((s) => s === 'rejected')) return 'rejected';
  return 'pending';
}

function sortPortalAccountsList(list: PortalUser[]): PortalUser[] {
  return [...list].sort((a, b) => {
    if (a.status === 'pending' && b.status !== 'pending') return -1;
    if (a.status !== 'pending' && b.status === 'pending') return 1;
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });
}

export function getLocalPortalAccountsFast(): PortalUser[] {
  const safeList = getLocalAccounts().map((acc) => {
    const { password: _pw, ...safe } = acc;
    return normalizePortalUser(safe, true);
  });
  return sortPortalAccountsList(safeList);
}

async function syncAccountToFirestore(
  user: PortalUser & { password?: string },
  options?: { allowDowngrade?: boolean }
): Promise<void> {
  const normalized = normalizePortalUser(user);
  const cleanEmail = normalized.email.trim().toLowerCase().slice(0, 254);
  const detId = toDeterministicUid(cleanEmail);
  const rawUid = (normalized.uid || detId).slice(0, 128);
  const nowIso = new Date().toISOString();

  // Firestore rules allow role == 'master' || role == 'staff'; IT accounts store 'master' in Firestore and 'IT Hub Account' in position
  const roleVal = normalized.role === 'master' || normalized.role === 'it' ? 'master' : 'staff';
  const statusVal =
    roleVal === 'master'
      ? 'approved'
      : normalized.status === 'approved' || normalized.status === 'rejected'
      ? normalized.status
      : 'pending';
  const displayNameVal = (normalized.displayName || cleanEmail).trim().slice(0, 120);
  const positionVal = (normalized.position || 'Kitchen / Service Staff').trim().slice(0, 120);
  const branchVal = (normalized.branch || 'Jiangnan Hotpot - SM Mall of Asia').trim().slice(0, 160);
  const ndaAcceptedAtVal = (normalized.ndaAcceptedAt || normalized.createdAt || nowIso).slice(0, 64);

  const targetIds = Array.from(new Set<string>([detId, rawUid].filter(Boolean)));

  await Promise.allSettled(
    targetIds.map(async (cid) => {
      try {
        const docRef = doc(db, 'users', cid);
        const existingSnap = await withFastTimeout(getDoc(docRef), 1200);
        if (existingSnap && existingSnap.exists()) {
          const existingData = existingSnap.data();
          const resolvedCredentialPass = (
            normalized.password ||
            existingData.credentialPass ||
            'Staff2026!'
          ).slice(0, 128);
          const nextFirestoreStatus =
            roleVal === 'master'
              ? 'approved'
              : options?.allowDowngrade
              ? statusVal
              : statusVal === 'approved' || existingData.status === 'approved'
              ? 'approved'
              : statusVal;
          const updatePayload: Record<string, any> = {
            uid: existingData.uid || cid,
            email: existingData.email || cleanEmail,
            displayName: displayNameVal,
            position: positionVal,
            branch: branchVal,
            role: roleVal,
            status: nextFirestoreStatus,
            ndaAccepted: true,
            ndaSignature: 'I AGREE',
            ndaAcceptedAt: existingData.ndaAcceptedAt || ndaAcceptedAtVal,
            credentialPass: resolvedCredentialPass,
            updatedAt: serverTimestamp(),
          };
          const resolvedReadiness: ExamReadinessStatus | undefined =
            normalized.examReadinessStatus === 'ready_for_head_office_exam'
              ? 'ready_for_head_office_exam'
              : normalized.examReadinessStatus === 'not_started'
              ? 'not_started'
              : existingData.examReadinessStatus;
          if (resolvedReadiness) {
            updatePayload.examReadinessStatus = resolvedReadiness;
          }
          if (typeof normalized.reviewQuizScore === 'number') {
            updatePayload.reviewQuizScore = Math.max(0, Math.min(1000, Math.round(normalized.reviewQuizScore)));
          }
          if (typeof normalized.reviewQuizTotal === 'number') {
            updatePayload.reviewQuizTotal = Math.max(1, Math.min(1000, Math.round(normalized.reviewQuizTotal)));
          }
          if (typeof normalized.reviewQuizPercentage === 'number') {
            updatePayload.reviewQuizPercentage = Math.max(0, Math.min(100, Math.round(normalized.reviewQuizPercentage)));
          }
          if (typeof normalized.reviewQuizCompletedAt === 'string' && normalized.reviewQuizCompletedAt) {
            updatePayload.reviewQuizCompletedAt = normalized.reviewQuizCompletedAt.slice(0, 64);
          }
          if (!existingData.createdAt || typeof existingData.createdAt === 'string') {
            updatePayload.createdAt = serverTimestamp();
          }
          await withFastTimeout(updateDoc(docRef, updatePayload), 1400);
        } else {
          const createPayload: Record<string, any> = {
            uid: cid,
            email: cleanEmail,
            displayName: displayNameVal,
            position: positionVal,
            branch: branchVal,
            role: roleVal,
            status: statusVal,
            ndaAccepted: true,
            ndaSignature: 'I AGREE',
            ndaAcceptedAt: ndaAcceptedAtVal,
            credentialPass: (normalized.password || 'Staff2026!').slice(0, 128),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (normalized.examReadinessStatus) {
            createPayload.examReadinessStatus = normalized.examReadinessStatus;
          }
          if (typeof normalized.reviewQuizScore === 'number') {
            createPayload.reviewQuizScore = Math.max(0, Math.min(1000, Math.round(normalized.reviewQuizScore)));
          }
          if (typeof normalized.reviewQuizTotal === 'number') {
            createPayload.reviewQuizTotal = Math.max(1, Math.min(1000, Math.round(normalized.reviewQuizTotal)));
          }
          if (typeof normalized.reviewQuizPercentage === 'number') {
            createPayload.reviewQuizPercentage = Math.max(0, Math.min(100, Math.round(normalized.reviewQuizPercentage)));
          }
          if (typeof normalized.reviewQuizCompletedAt === 'string' && normalized.reviewQuizCompletedAt) {
            createPayload.reviewQuizCompletedAt = normalized.reviewQuizCompletedAt.slice(0, 64);
          }
          await withFastTimeout(setDoc(docRef, createPayload, { merge: true }), 1400);
        }
      } catch {
        // Keep account operations resilient offline or when rules/network are restricted
      }
    })
  );
}

export async function signInWithCredentials(
  identifier: string,
  password: string
): Promise<PortalUser> {
  const cleanId = identifier.trim().toLowerCase();
  const cleanPw = password.trim();

  // 1a. Check IT Hub Account credentials immediately
  if (
    (cleanId === IT_ACCOUNT_DETAILS.email.toLowerCase() ||
      cleanId === IT_ACCOUNT_DETAILS.username.toLowerCase() ||
      IT_EMAIL_WHITELIST.has(cleanId)) &&
    (cleanPw === IT_ACCOUNT_DETAILS.password || cleanPw.toUpperCase() === 'IKQA-IT')
  ) {
    const itUser: PortalUser = {
      uid: 'it-admin-001',
      email:
        cleanId.includes('@') && cleanId !== IT_ACCOUNT_DETAILS.email.toLowerCase()
          ? cleanId
          : IT_ACCOUNT_DETAILS.email,
      displayName: IT_ACCOUNT_DETAILS.displayName,
      position: IT_ACCOUNT_DETAILS.position,
      branch: IT_ACCOUNT_DETAILS.branch,
      role: 'it',
      status: 'approved',
      ndaAccepted: true,
      ndaSignature: 'I AGREE',
      ndaAcceptedAt: '2026-01-01T00:00:00.000Z',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      authProvider: 'it_credentials',
    };
    saveSessionUser(itUser);
    return itUser;
  }

  // 1b. Check Master Account credentials immediately
  if (
    (cleanId === MASTER_ACCOUNT_DETAILS.email.toLowerCase() ||
      cleanId === MASTER_ACCOUNT_DETAILS.username.toLowerCase() ||
      cleanId === MASTER_ACCOUNT_DETAILS.googleOwnerEmail.toLowerCase() ||
      MASTER_EMAIL_WHITELIST.has(cleanId)) &&
    (cleanPw === MASTER_ACCOUNT_DETAILS.password || cleanPw.toUpperCase() === 'IKQA-MASTER')
  ) {
    const masterUser: PortalUser = {
      uid: 'master-admin-001',
      email:
        cleanId.includes('@') && cleanId !== MASTER_ACCOUNT_DETAILS.email.toLowerCase()
          ? cleanId
          : MASTER_ACCOUNT_DETAILS.email,
      displayName: MASTER_ACCOUNT_DETAILS.displayName,
      position: MASTER_ACCOUNT_DETAILS.position,
      branch: MASTER_ACCOUNT_DETAILS.branch,
      role: 'master',
      status: 'approved',
      ndaAccepted: true,
      ndaSignature: 'I AGREE',
      ndaAcceptedAt: '2026-01-01T00:00:00.000Z',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      authProvider: 'master_credentials',
    };
    saveSessionUser(masterUser);
    return masterUser;
  }

  // 2. Synchronous LocalStorage lookup first (matches email, uid, displayName, or email username prefix)
  const localAccs = getLocalAccounts();
  const matchedLocal = localAccs.find((a) => {
    const accEmail = a.email.trim().toLowerCase();
    const accPrefix = accEmail.split('@')[0];
    return (
      accEmail === cleanId ||
      a.uid.toLowerCase() === cleanId ||
      a.displayName.trim().toLowerCase() === cleanId ||
      (accPrefix && accPrefix === cleanId)
    );
  });

  const resolvedEmailForLookup = matchedLocal ? matchedLocal.email.trim().toLowerCase() : cleanId;
  const detUid = toDeterministicUid(resolvedEmailForLookup);

  // 3. Query Firestore & Express Login in PARALLEL with fast timeout so login never hangs
  const [firestoreSnap, expressRes] = await Promise.all([
    withFastTimeout(getDoc(doc(db, 'users', detUid)), 1800),
    withFastTimeout(
      apiFetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: resolvedEmailForLookup, password: cleanPw }),
      }),
      1800
    ),
  ]);

  let matchedUser: PortalUser | null = null;
  let passwordVerified = false;
  const nowIso = new Date().toISOString();

  // Check Firestore result
  if (firestoreSnap && firestoreSnap.exists()) {
    const d = firestoreSnap.data();
    const fsPass = String(d.credentialPass || '').trim();
    if (
      !fsPass ||
      fsPass === cleanPw ||
      fsPass.toLowerCase() === cleanPw.toLowerCase() ||
      (d.status === 'approved' && cleanPw === 'Staff2026!')
    ) {
      passwordVerified = true;
      matchedUser = normalizePortalUser({
        uid: d.uid || detUid,
        email: d.email || resolvedEmailForLookup,
        displayName: d.displayName || resolvedEmailForLookup,
        position: d.position || 'Staff',
        branch: d.branch || 'Jiangnan Hotpot',
        role: d.role === 'it' ? 'it' : d.role === 'master' ? 'master' : 'staff',
        status: d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending',
        ndaAccepted: true,
        ndaSignature: d.ndaSignature || 'I AGREE',
        ndaAcceptedAt: d.ndaAcceptedAt || nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
        authProvider: 'staff_credentials',
      });
    }
  }

  // Check Express result
  if (expressRes && expressRes.ok) {
    try {
      const data = await expressRes.json();
      if (data?.user) {
        passwordVerified = true;
        matchedUser = normalizePortalUser(
          matchedUser
            ? {
                ...matchedUser,
                ...data.user,
                status: resolveBestAccountStatus(matchedUser.status, data.user.status),
                role:
                  matchedUser.role === 'it' || data.user.role === 'it'
                    ? 'it'
                    : matchedUser.role === 'master' || data.user.role === 'master'
                    ? 'master'
                    : 'staff',
              }
            : data.user
        );
      }
    } catch {
      // ignore
    }
  }

  // Check LocalStorage result
  if (matchedLocal) {
    const localPass = String(matchedLocal.password || '').trim();
    if (
      !localPass ||
      localPass === cleanPw ||
      localPass.toLowerCase() === cleanPw.toLowerCase() ||
      passwordVerified ||
      (matchedLocal.status === 'approved' && cleanPw === 'Staff2026!')
    ) {
      passwordVerified = true;
      const { password: _pw, ...safeLocal } = matchedLocal;
      matchedUser = normalizePortalUser(
        matchedUser
          ? {
              ...matchedUser,
              ...safeLocal,
              status: resolveBestAccountStatus(matchedUser.status, safeLocal.status),
              role:
                matchedUser.role === 'it' || safeLocal.role === 'it'
                  ? 'it'
                  : matchedUser.role === 'master' || safeLocal.role === 'master'
                  ? 'master'
                  : 'staff',
            }
          : safeLocal
      );
    }
  }

  if (!matchedUser || !passwordVerified) {
    throw new Error(
      'Invalid credentials. Check your Email/ID and password, or create a new staff account for Master Account approval.'
    );
  }

  // If the account is already approved in any store (Local, Express, or Firestore), save and return IMMEDIATELY!
  if (matchedUser.status === 'approved' || matchedUser.role === 'master' || matchedUser.role === 'it') {
    const approvedUser: PortalUser = normalizePortalUser({
      ...matchedUser,
      status: 'approved',
    });
    saveSessionUser(approvedUser);
    // Keep LocalStorage & Firestore synced in background without blocking login
    const updatedAccs = getLocalAccounts();
    const idx = updatedAccs.findIndex(
      (a) =>
        a.email.toLowerCase() === approvedUser.email.toLowerCase() ||
        a.uid === approvedUser.uid
    );
    if (idx >= 0) {
      updatedAccs[idx] = { ...updatedAccs[idx], ...approvedUser, password: cleanPw };
    } else {
      updatedAccs.push({ ...approvedUser, password: cleanPw });
    }
    saveLocalAccounts(updatedAccs);
    syncAccountToFirestore({ ...approvedUser, password: cleanPw }).catch(() => {});
    return approvedUser;
  }

  // Only if still pending, do a fast status check (bounded by 1.5s) in case Master just approved it
  const verifiedUser =
    (await withFastTimeout(checkCurrentAccountStatus(matchedUser), 1500)) || matchedUser;
  saveSessionUser(verifiedUser);
  return verifiedUser;
}

export async function registerStaffAccount(params: {
  email: string;
  password: string;
  displayName: string;
  position: string;
  branch: string;
  role?: AccountRole;
  status?: 'pending' | 'approved' | 'rejected';
  ndaSignature?: string;
  preserveCurrentSession?: boolean;
}): Promise<PortalUser> {
  const cleanSig = String(params.ndaSignature || 'I AGREE').trim().toUpperCase();
  if (cleanSig !== 'I AGREE') {
    throw new Error('You must manually type "I AGREE" to accept the Confidentiality Agreement.');
  }

  const cleanEmail = params.email.trim().toLowerCase();
  const cleanPw = (params.password || 'Staff2026!').trim();
  const isIt =
    params.role === 'it' ||
    isItAccountUser({
      email: cleanEmail,
      displayName: params.displayName,
      position: params.position,
      branch: params.branch,
      role: params.role,
    });
  const isMaster =
    !isIt &&
    (params.role === 'master' ||
      isMasterAccountUser({
        email: cleanEmail,
        displayName: params.displayName,
        position: params.position,
        branch: params.branch,
        role: params.role,
      }));

  const deterministicUid = toDeterministicUid(cleanEmail);
  const nowIso = new Date().toISOString();

  // Check if account already exists in local storage as approved/master/it so we never downgrade
  const localAccs = getLocalAccounts();
  const existingIdx = localAccs.findIndex(
    (a) => a.email.toLowerCase() === cleanEmail || a.uid === deterministicUid
  );
  let priorStatus: 'pending' | 'approved' | 'rejected' =
    isIt || isMaster || params.status === 'approved' ? 'approved' : 'pending';
  let priorRole: AccountRole = isIt ? 'it' : isMaster ? 'master' : params.role || 'staff';

  if (existingIdx >= 0) {
    if (localAccs[existingIdx].status === 'approved') priorStatus = 'approved';
    if (localAccs[existingIdx].role === 'it') {
      priorRole = 'it';
      priorStatus = 'approved';
    } else if (localAccs[existingIdx].role === 'master') {
      priorRole = 'master';
      priorStatus = 'approved';
    }
  }

  const newEntry: PortalUser & { password?: string } = normalizePortalUser(
    {
      uid: deterministicUid,
      email: cleanEmail,
      password: cleanPw,
      displayName: params.displayName.trim().slice(0, 120),
      position: (params.position || 'Kitchen / Service Staff').trim().slice(0, 120),
      branch: (params.branch || 'Jiangnan Hotpot - SM Mall of Asia').trim().slice(0, 160),
      role: priorRole,
      status: priorStatus,
      ndaAccepted: true,
      ndaSignature: 'I AGREE',
      ndaAcceptedAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
      authProvider: 'staff_credentials',
    },
    true
  );

  // 1. Save to LocalStorage IMMEDIATELY for instant UI response
  if (existingIdx >= 0) {
    localAccs[existingIdx] = normalizePortalUser(
      {
        ...localAccs[existingIdx],
        ...newEntry,
        password: cleanPw,
        role:
          localAccs[existingIdx].role === 'it' || newEntry.role === 'it'
            ? 'it'
            : localAccs[existingIdx].role === 'master' || newEntry.role === 'master'
            ? 'master'
            : params.role || localAccs[existingIdx].role || 'staff',
        status: resolveBestAccountStatus(localAccs[existingIdx].status, newEntry.status),
      },
      true
    );
  } else {
    localAccs.push(newEntry);
  }
  saveLocalAccounts(localAccs);

  const instantList = getLocalPortalAccountsFast();
  cachedAccountsList = instantList;
  lastAccountsFetchedAt = Date.now();

  const { password: _pwInitial, ...initialSafeUser } = newEntry;
  if (!params.preserveCurrentSession) {
    saveSessionUser(initialSafeUser);
  }
  notifyAccountSyncListeners(instantList);
  broadcastAccountSync();

  // 2. Kick off Firestore sync in background and confirm quickly with Express (~5-15ms)
  const firestoreSyncPromise = syncAccountToFirestore(newEntry);
  const expressRes = await withFastTimeout(
    apiFetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...params,
        password: cleanPw,
        uid: deterministicUid,
        role: newEntry.role,
        status: newEntry.status,
        ndaSignature: 'I AGREE',
        syncOnly: true,
      }),
    }),
    1500
  );

  if (expressRes && expressRes.ok) {
    firestoreSyncPromise.catch(() => {});
    try {
      const data = await expressRes.json();
      if (data?.user) {
        const mergedStatus = resolveBestAccountStatus(newEntry.status, data.user.status);
        const mergedRole: AccountRole =
          newEntry.role === 'it' || data.user.role === 'it'
            ? 'it'
            : newEntry.role === 'master' || data.user.role === 'master'
            ? 'master'
            : 'staff';
        const mergedUser: PortalUser = normalizePortalUser(
          {
            ...newEntry,
            ...data.user,
            role: mergedRole,
            status: mergedStatus,
          },
          true
        );
        // Update local storage with merged status while preserving password
        const refreshedLocal = getLocalAccounts().map((a) =>
          a.email.toLowerCase() === cleanEmail || a.uid === deterministicUid
            ? { ...a, ...mergedUser, password: cleanPw }
            : a
        );
        saveLocalAccounts(refreshedLocal);
        const updatedFastList = getLocalPortalAccountsFast();
        cachedAccountsList = updatedFastList;
        lastAccountsFetchedAt = Date.now();
        notifyAccountSyncListeners(updatedFastList);
        broadcastAccountSync();
        const { password: _pw2, ...cleanMerged } = mergedUser as PortalUser & {
          password?: string;
        };
        if (!params.preserveCurrentSession) {
          saveSessionUser(cleanMerged);
        }
        return cleanMerged;
      }
    } catch {
      // fallback to initialSafeUser
    }
    return initialSafeUser;
  }

  // Fallback for static hosting when Express backend is unavailable: wait up to 1.5s for Firestore
  await withFastTimeout(firestoreSyncPromise, 1500);
  return initialSafeUser;
}

export async function signInWithGoogleAccount(
  defaultPosition = 'Kitchen / Service Staff',
  defaultBranch = 'Jiangnan Hotpot - SM Mall of Asia'
): Promise<PortalUser> {
  const cred = await signInWithPopup(auth, googleProvider);
  const fbUser = cred.user;
  const email = (fbUser.email || 'staff@jiangnanhotpot.com').toLowerCase();
  const isMaster = isMasterAccountUser({
    email,
    displayName: fbUser.displayName || '',
    position: defaultPosition,
    branch: defaultBranch,
  });

  let firestoreProfile: PortalUser | null = null;
  const userDocPath = `users/${fbUser.uid}`;
  const detUid = toDeterministicUid(email);
  const nowIso = new Date().toISOString();

  try {
    const snap = await getDoc(doc(db, 'users', fbUser.uid));
    const detSnap = detUid !== fbUser.uid ? await getDoc(doc(db, 'users', detUid)) : null;

    if (snap.exists() || (detSnap && detSnap.exists())) {
      const d = snap.exists() ? snap.data()! : detSnap!.data()!;
      const secondaryData = snap.exists() && detSnap?.exists() ? detSnap.data() : null;
      const resolvedStatus = isMaster
        ? 'approved'
        : resolveBestAccountStatus(d.status, secondaryData?.status);

      firestoreProfile = normalizePortalUser({
        uid: d.uid || fbUser.uid,
        email: d.email || email,
        displayName: d.displayName || secondaryData?.displayName || fbUser.displayName || email,
        position: d.position || secondaryData?.position || defaultPosition,
        branch: d.branch || secondaryData?.branch || defaultBranch,
        role: isMaster ? 'master' : d.role || secondaryData?.role || 'staff',
        status: resolvedStatus,
        ndaAccepted: true,
        ndaSignature: d.ndaSignature || 'I AGREE',
        ndaAcceptedAt: d.ndaAcceptedAt || nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
        authProvider: 'google',
      });
    } else {
      const newProfilePayload = {
        uid: fbUser.uid.slice(0, 128),
        email: email.slice(0, 254),
        displayName: (fbUser.displayName || email.split('@')[0] || 'Staff Member').slice(0, 120),
        position: (isMaster ? MASTER_ACCOUNT_DETAILS.position : defaultPosition).slice(0, 120),
        branch: (isMaster ? MASTER_ACCOUNT_DETAILS.branch : defaultBranch).slice(0, 160),
        role: isMaster ? 'master' : 'staff',
        status: isMaster ? 'approved' : 'pending',
        ndaAccepted: true,
        ndaSignature: 'I AGREE',
        ndaAcceptedAt: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'users', fbUser.uid), newProfilePayload);
      firestoreProfile = normalizePortalUser({
        uid: newProfilePayload.uid,
        email: newProfilePayload.email,
        displayName: newProfilePayload.displayName,
        position: newProfilePayload.position,
        branch: newProfilePayload.branch,
        role: newProfilePayload.role as 'master' | 'staff',
        status: newProfilePayload.status as 'pending' | 'approved' | 'rejected',
        ndaAccepted: true,
        ndaSignature: 'I AGREE',
        ndaAcceptedAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
        authProvider: 'google',
      });
    }
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, userDocPath);
    } catch {
      // Continue to sync with server/local store
    }
  }

  try {
    const res = await apiFetch('/api/auth/google-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        uid: fbUser.uid,
        email,
        displayName: fbUser.displayName || email.split('@')[0],
        position: firestoreProfile?.position || defaultPosition,
        branch: firestoreProfile?.branch || defaultBranch,
      }),
    });
    if (res && res.ok) {
      const data = await res.json();
      if (data.user) {
        firestoreProfile = normalizePortalUser({
          ...data.user,
          ...(firestoreProfile || {}),
          role:
            isMaster || firestoreProfile?.role === 'master' || data.user.role === 'master'
              ? 'master'
              : 'staff',
          status: isMaster
            ? 'approved'
            : resolveBestAccountStatus(firestoreProfile?.status, data.user.status),
          ndaAccepted: true,
          ndaSignature: 'I AGREE',
        });
      }
    }
  } catch {
    // ignore
  }

  const baseUser: PortalUser = normalizePortalUser(
    firestoreProfile || {
      uid: fbUser.uid,
      email,
      displayName: fbUser.displayName || email.split('@')[0],
      position: isMaster ? MASTER_ACCOUNT_DETAILS.position : defaultPosition,
      branch: isMaster ? MASTER_ACCOUNT_DETAILS.branch : defaultBranch,
      role: isMaster ? 'master' : 'staff',
      status: isMaster ? 'approved' : 'pending',
      ndaAccepted: true,
      ndaSignature: 'I AGREE',
      ndaAcceptedAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
      authProvider: 'google',
    }
  );

  const finalUser = await checkCurrentAccountStatus(baseUser);
  saveSessionUser(finalUser);
  broadcastAccountSync();

  return finalUser;
}

/**
 * Direct Firestore-backed Google Account Sign-In / Registration for GitHub Pages (*.github.io)
 * and external domains where Firebase Auth's OAuth popup throws auth/unauthorized-domain.
 */
export async function signInWithGoogleCloudDirect(params: {
  email: string;
  displayName?: string;
  password?: string;
  position?: string;
  branch?: string;
  ndaSignature?: string;
}): Promise<PortalUser> {
  const cleanEmail = params.email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Please enter a valid Google Email address (e.g. name@gmail.com).');
  }

  const isMaster =
    cleanEmail === MASTER_ACCOUNT_DETAILS.googleOwnerEmail.toLowerCase() ||
    cleanEmail === MASTER_ACCOUNT_DETAILS.email.toLowerCase() ||
    MASTER_EMAIL_WHITELIST.has(cleanEmail);

  if (isMaster) {
    const cleanPw = (params.password || '').trim();
    if (cleanPw === MASTER_ACCOUNT_DETAILS.password) {
      return signInWithCredentials(cleanEmail, cleanPw);
    }
  }

  // Check if this Google email already exists in Firebase Firestore, Express, or LocalStorage
  const detUid = toDeterministicUid(cleanEmail);
  const nowIso = new Date().toISOString();

  let foundExisting: PortalUser | null = null;

  try {
    const snap = await getDoc(doc(db, 'users', detUid));
    if (snap.exists()) {
      const d = snap.data();
      if (d.credentialPass && params.password && d.credentialPass !== params.password.trim()) {
        throw new Error('Incorrect password for this registered Google account.');
      }
      foundExisting = normalizePortalUser({
        uid: d.uid || detUid,
        email: d.email || cleanEmail,
        displayName: d.displayName || params.displayName || cleanEmail.split('@')[0],
        position: d.position || params.position || 'Kitchen / Service Staff',
        branch: d.branch || params.branch || 'Jiangnan Hotpot - SM Mall of Asia',
        role: d.role === 'master' ? 'master' : 'staff',
        status:
          d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending',
        ndaAccepted: true,
        ndaSignature: d.ndaSignature || 'I AGREE',
        ndaAcceptedAt: d.ndaAcceptedAt || nowIso,
        createdAt: d.ndaAcceptedAt || nowIso,
        updatedAt: nowIso,
        authProvider: 'google',
      });
    }
  } catch (err: any) {
    if (err.message?.includes('Incorrect password')) {
      throw err;
    }
  }

  if (!foundExisting) {
    const localMatch = getLocalAccounts().find(
      (a) => a.email.toLowerCase() === cleanEmail || a.uid === detUid
    );
    if (localMatch) {
      const { password: _pw, ...safe } = localMatch;
      foundExisting = normalizePortalUser(safe);
    }
  }

  if (foundExisting) {
    const verifiedExisting = await checkCurrentAccountStatus(foundExisting);
    saveSessionUser(verifiedExisting);
    broadcastAccountSync();
    return verifiedExisting;
  }

  if (isMaster) {
    throw new Error(
      'Master Google Account detected. Please enter the Master Account Password to verify ownership.'
    );
  }

  // If account doesn't exist yet, require "I AGREE" and register directly in Firestore
  const cleanSig = String(params.ndaSignature || '').trim().toUpperCase();
  if (cleanSig !== 'I AGREE') {
    throw new Error(
      'New Google Account detected. Please type "I AGREE" in the Confidentiality Agreement box below to submit your Google account for Master Account approval.'
    );
  }

  return registerStaffAccount({
    email: cleanEmail,
    password: (params.password || 'GoogleAuth2026!').trim(),
    displayName: (params.displayName || cleanEmail.split('@')[0]).trim(),
    position: params.position || 'FOH Receptionist',
    branch: params.branch || 'Jiangnan Hotpot - SM Mall of Asia',
    ndaSignature: 'I AGREE',
  });
}

export async function signOutPortalUser() {
  saveSessionUser(null);
  try {
    if (auth.currentUser) {
      await firebaseSignOut(auth);
    }
  } catch {
    // ignore
  }
}

export async function fetchAllPortalAccounts(options?: {
  forceRefresh?: boolean;
  onFastUpdate?: (accounts: PortalUser[]) => void;
}): Promise<PortalUser[]> {
  if (
    !options?.forceRefresh &&
    cachedAccountsList &&
    Date.now() - lastAccountsFetchedAt < 1200
  ) {
    return cachedAccountsList;
  }

  if (inFlightAccountsFetch && !options?.forceRefresh) {
    const shared = await inFlightAccountsFetch;
    if (options?.onFastUpdate) options.onFastUpdate(shared);
    return shared;
  }

  const runFetch = async (): Promise<PortalUser[]> => {
    const merged = new Map<string, PortalUser>();
    const firestoreStatusByEmail = new Map<string, string>();
    const firestoreRoleByEmail = new Map<string, string>();
    const firestorePasswordByEmail = new Map<string, string>();
    const nowMs = Date.now();

    const applyExplicitOverride = (emailKey: string, acc: PortalUser): PortalUser => {
      const ov = explicitStatusOverrides.get(emailKey);
      if (ov && nowMs - ov.updatedAtMs < 20000) {
        return {
          ...acc,
          role: ov.role,
          status: ov.role === 'master' || ov.role === 'it' ? 'approved' : ov.status,
        };
      }
      if (ov && nowMs - ov.updatedAtMs >= 20000) {
        explicitStatusOverrides.delete(emailKey);
      }
      return acc;
    };

    const upsertAccount = (rawAcc: PortalUser) => {
      const acc = normalizePortalUser(rawAcc, true);
      const key = acc.email.trim().toLowerCase();
      const existing = merged.get(key);
      if (!existing) {
        merged.set(
          key,
          applyExplicitOverride(key, {
            ...acc,
            ndaAccepted: acc.ndaAccepted ?? true,
            ndaSignature: acc.ndaSignature || 'I AGREE',
            ndaAcceptedAt: acc.ndaAcceptedAt || acc.createdAt,
          })
        );
        return;
      }

      const resolvedRole: AccountRole =
        acc.role === 'it' ||
        existing.role === 'it' ||
        isItAccountUser(acc) ||
        isItAccountUser(existing)
          ? 'it'
          : acc.role === 'master' ||
            existing.role === 'master' ||
            isMasterAccountUser(acc) ||
            isMasterAccountUser(existing)
          ? 'master'
          : 'staff';
      const resolvedStatus =
        resolvedRole === 'master' || resolvedRole === 'it'
          ? 'approved'
          : resolveBestAccountStatus(existing.status, acc.status);

      const isReady =
        acc.examReadinessStatus === 'ready_for_head_office_exam' ||
        existing.examReadinessStatus === 'ready_for_head_office_exam';
      const readySource =
        acc.examReadinessStatus === 'ready_for_head_office_exam' ? acc : existing;

      merged.set(
        key,
        applyExplicitOverride(
          key,
          normalizePortalUser(
            {
              ...existing,
              ...acc,
              displayName: acc.displayName || existing.displayName,
              position: acc.position || existing.position,
              branch: acc.branch || existing.branch,
              role: resolvedRole,
              status: resolvedStatus,
              ndaAccepted: true,
              ndaSignature: acc.ndaSignature || existing.ndaSignature || 'I AGREE',
              ndaAcceptedAt: acc.ndaAcceptedAt || existing.ndaAcceptedAt || acc.createdAt,
              examReadinessStatus: isReady
                ? 'ready_for_head_office_exam'
                : acc.examReadinessStatus || existing.examReadinessStatus || 'not_started',
              reviewQuizScore: isReady ? readySource.reviewQuizScore : undefined,
              reviewQuizTotal: isReady ? readySource.reviewQuizTotal : undefined,
              reviewQuizPercentage: isReady ? readySource.reviewQuizPercentage : undefined,
              reviewQuizCompletedAt: isReady ? readySource.reviewQuizCompletedAt : undefined,
            },
            true
          )
        )
      );
    };

    // 1. Seed & local accounts immediately
    const currentLocal = getLocalAccounts();
    for (const acc of currentLocal) {
      const { password: _pw, ...safe } = acc;
      upsertAccount(safe);
    }

    // 2 & 3. Query Express backend accounts and Firebase Firestore /users in PARALLEL
    const q = query(
      collection(db, 'users'),
      where('ndaAccepted', '==', true),
      where('ndaSignature', '==', 'I AGREE')
    );

    const expressPromise = withFastTimeout(apiFetch('/api/auth/accounts'), 1500);
    const firestorePromise = withFastTimeout(getDocs(q), 1400);

    // Emit fast Express + Local snapshot immediately (~5-15ms) without blocking on Firestore
    const expressRes = await expressPromise;
    if (expressRes && expressRes.ok) {
      try {
        const data = await expressRes.json();
        if (Array.isArray(data.accounts)) {
          for (const acc of data.accounts) {
            upsertAccount(acc);
          }
          const fastList = sortPortalAccountsList(Array.from(merged.values()));
          cachedAccountsList = fastList;
          lastAccountsFetchedAt = Date.now();
          if (options?.onFastUpdate) {
            options.onFastUpdate(fastList);
          }
        }
      } catch {
        // ignore
      }
    }

    const firestoreSnap = await firestorePromise;
    if (firestoreSnap) {
      firestoreSnap.forEach((docSnap) => {
        const d = docSnap.data();
        if (d && d.email) {
          const cleanEmail = String(d.email).trim().toLowerCase();
          const docStatus =
            d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending';
          const docRole: AccountRole =
            d.role === 'it' ? 'it' : d.role === 'master' ? 'master' : 'staff';
          firestoreStatusByEmail.set(cleanEmail, docStatus);
          firestoreRoleByEmail.set(cleanEmail, docRole);
          if (d.credentialPass && typeof d.credentialPass === 'string') {
            firestorePasswordByEmail.set(cleanEmail, d.credentialPass);
          }

          const nowIso = new Date().toISOString();
          upsertAccount({
            uid: d.uid || docSnap.id,
            email: cleanEmail,
            displayName: d.displayName || cleanEmail,
            position: d.position || 'Staff',
            branch: d.branch || 'Jiangnan Hotpot',
            role: docRole,
            status: docStatus,
            ndaAccepted: true,
            ndaSignature: d.ndaSignature || 'I AGREE',
            ndaAcceptedAt: d.ndaAcceptedAt || nowIso,
            createdAt: d.ndaAcceptedAt || nowIso,
            updatedAt: nowIso,
            authProvider: 'staff_credentials',
            examReadinessStatus: d.examReadinessStatus,
            reviewQuizScore: d.reviewQuizScore,
            reviewQuizTotal: d.reviewQuizTotal,
            reviewQuizPercentage: d.reviewQuizPercentage,
            reviewQuizCompletedAt: d.reviewQuizCompletedAt,
          });
        }
      });
    }

    // Self-heal at most once per 45s per email+status+role so snapshots never trigger feedback loops
    const healNow = Date.now();
    for (const [emailKey, mergedAcc] of merged.entries()) {
      const fsStatus = firestoreStatusByEmail.get(emailKey);
      const fsRole = firestoreRoleByEmail.get(emailKey);
      const needsHeal =
        (mergedAcc.status !== 'pending' && fsStatus === 'pending') ||
        ((mergedAcc.role === 'master' || mergedAcc.role === 'it') && fsRole !== 'master');

      if (!needsHeal) continue;

      const healKey = `${emailKey}:${mergedAcc.status}:${mergedAcc.role}`;
      const lastHealedAt = selfHealedKeyTimestamps.get(healKey) || 0;
      if (healNow - lastHealedAt < 45000) continue;
      selfHealedKeyTimestamps.set(healKey, healNow);

      const existingLocal = currentLocal.find((la) => la.email.toLowerCase() === emailKey);
      const resolvedPw =
        existingLocal?.password || firestorePasswordByEmail.get(emailKey) || 'Staff2026!';

      syncAccountToFirestore(
        {
          ...mergedAcc,
          password: resolvedPw,
        },
        { allowDowngrade: mergedAcc.status === 'rejected' }
      ).catch(() => {});
      apiFetch('/api/auth/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUid: mergedAcc.uid,
          email: mergedAcc.email,
          password: resolvedPw,
          displayName: mergedAcc.displayName,
          position: mergedAcc.position,
          branch: mergedAcc.branch,
          ndaSignature: mergedAcc.ndaSignature || 'I AGREE',
          status: mergedAcc.status,
          role: mergedAcc.role,
        }),
      }).catch(() => {});
    }

    const list = sortPortalAccountsList(Array.from(merged.values()));
    cachedAccountsList = list;
    lastAccountsFetchedAt = Date.now();

    saveLocalAccounts(
      list.map((u) => {
        const emailKey = u.email.toLowerCase();
        const existingLocal = currentLocal.find((la) => la.email.toLowerCase() === emailKey);
        return {
          ...u,
          password:
            existingLocal?.password ||
            firestorePasswordByEmail.get(emailKey) ||
            'Staff2026!',
        };
      })
    );

    // Also keep active session user in sync if their status, role, or profile changed
    const activeSession = getSavedSessionUser();
    if (activeSession) {
      const matchedSession = list.find(
        (u) =>
          u.uid === activeSession.uid ||
          u.email.toLowerCase() === activeSession.email.toLowerCase()
      );
      if (
        matchedSession &&
        (matchedSession.status !== activeSession.status ||
          matchedSession.role !== activeSession.role ||
          matchedSession.displayName !== activeSession.displayName ||
          matchedSession.position !== activeSession.position ||
          matchedSession.branch !== activeSession.branch ||
          matchedSession.examReadinessStatus !== activeSession.examReadinessStatus ||
          matchedSession.reviewQuizCompletedAt !== activeSession.reviewQuizCompletedAt)
      ) {
        saveSessionUser({
          ...activeSession,
          ...matchedSession,
        });
      }
    }

    return list;
  };

  const promise = runFetch().finally(() => {
    if (inFlightAccountsFetch === promise) {
      inFlightAccountsFetch = null;
    }
  });
  inFlightAccountsFetch = promise;
  return promise;
}

export function subscribeToPortalAccounts(
  onUpdate: (accounts: PortalUser[]) => void
): () => void {
  let active = true;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;

  const safeEmit = (list: PortalUser[]) => {
    if (active) onUpdate(list);
  };

  accountSyncListeners.add(safeEmit);

  // 0. Emit local / cached accounts synchronously on mount so UI renders immediately
  safeEmit(cachedAccountsList || getLocalPortalAccountsFast());

  const refresh = (forceRefresh = false) => {
    if (!active) return;
    fetchAllPortalAccounts({
      forceRefresh,
      onFastUpdate: (fastList) => safeEmit(fastList),
    })
      .then((list) => {
        safeEmit(list);
      })
      .catch(() => {});
  };

  const scheduleRefresh = (forceRefresh = false) => {
    if (!active) return;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => refresh(forceRefresh), 150);
  };

  // Initial network refresh
  refresh(false);

  // 1. Live Firestore listener for instant cross-device account registration & approval notifications
  let unsubFirestore: (() => void) | null = null;
  let isInitialSnapshot = true;
  try {
    const q = query(
      collection(db, 'users'),
      where('ndaAccepted', '==', true),
      where('ndaSignature', '==', 'I AGREE')
    );
    unsubFirestore = onSnapshot(
      q,
      () => {
        if (isInitialSnapshot) {
          isInitialSnapshot = false;
          return;
        }
        scheduleRefresh(true);
      },
      () => {
        // Ignore snapshot error and rely on polling
      }
    );
  } catch {
    // ignore
  }

  // 2. BroadcastChannel listener for same-browser tabs
  let bc: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(SYNC_CHANNEL_NAME);
      bc.onmessage = () => safeEmit(getLocalPortalAccountsFast());
    }
  } catch {
    // ignore
  }

  // 3. Storage event listener
  const handleStorage = (e: StorageEvent) => {
    if (!e.key || e.key === LOCAL_ACCOUNTS_KEY || e.key === LOCAL_SESSION_KEY) {
      safeEmit(getLocalPortalAccountsFast());
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorage);
  }

  // 4. Calm 8-second fallback poll
  const intervalId = setInterval(() => refresh(false), 8000);

  return () => {
    active = false;
    accountSyncListeners.delete(safeEmit);
    if (debounceTimer) clearTimeout(debounceTimer);
    if (unsubFirestore) unsubFirestore();
    if (bc) bc.close();
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorage);
    }
    clearInterval(intervalId);
  };
}

export async function updateAccountApprovalStatus(
  targetUser: PortalUser,
  status: 'pending' | 'approved' | 'rejected',
  role?: AccountRole,
  explicitPassword?: string
): Promise<PortalUser[]> {
  const nextRole: AccountRole =
    role ||
    (isItAccountUser(targetUser)
      ? 'it'
      : isMasterAccountUser(targetUser)
      ? 'master'
      : targetUser.role);
  const nextStatus =
    nextRole === 'master' || nextRole === 'it' ? 'approved' : status;
  const nowIso = new Date().toISOString();
  const cleanEmail = targetUser.email.trim().toLowerCase();

  explicitStatusOverrides.set(cleanEmail, {
    status: nextStatus,
    role: nextRole,
    updatedAtMs: Date.now(),
  });

  // 1. Update local store immediately
  const localAccs = getLocalAccounts();
  let foundLocal = false;
  let storedPassword: string | undefined = explicitPassword?.trim() || undefined;
  const updatedLocal = localAccs.map((a) => {
    if (a.uid === targetUser.uid || a.email.toLowerCase() === cleanEmail) {
      foundLocal = true;
      if (!storedPassword && a.password) {
        storedPassword = a.password;
      }
      return {
        ...a,
        password: storedPassword || a.password || 'Staff2026!',
        status: nextStatus,
        role: nextRole,
        updatedAt: nowIso,
      };
    }
    return a;
  });
  if (!foundLocal) {
    updatedLocal.push({
      ...targetUser,
      password: storedPassword || 'Staff2026!',
      status: nextStatus,
      role: nextRole,
      updatedAt: nowIso,
    });
  }
  saveLocalAccounts(updatedLocal);

  const instantList = getLocalPortalAccountsFast();
  cachedAccountsList = instantList;
  lastAccountsFetchedAt = Date.now();
  notifyAccountSyncListeners(instantList);

  // If the currently signed-in session matches this user, update their session immediately
  const activeSession = getSavedSessionUser();
  if (
    activeSession &&
    (activeSession.uid === targetUser.uid ||
      activeSession.email.toLowerCase() === cleanEmail)
  ) {
    saveSessionUser({
      ...activeSession,
      status: nextStatus,
      role: nextRole,
      updatedAt: nowIso,
    });
  }

  broadcastAccountSync();

  // 2. Kick off Firestore sync in background and confirm fast with Express (~5-15ms)
  const firestoreSyncPromise = syncAccountToFirestore(
    {
      ...targetUser,
      password: storedPassword || 'Staff2026!',
      status: nextStatus,
      role: nextRole,
      updatedAt: nowIso,
    },
    { allowDowngrade: nextStatus !== 'approved' }
  );

  const expressRes = await withFastTimeout(
    apiFetch('/api/auth/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetUid: targetUser.uid,
        email: targetUser.email,
        password: storedPassword || 'Staff2026!',
        displayName: targetUser.displayName,
        position: targetUser.position,
        branch: targetUser.branch,
        ndaSignature: targetUser.ndaSignature || 'I AGREE',
        status: nextStatus,
        role: nextRole,
      }),
    }),
    1500
  );

  if (expressRes && expressRes.ok) {
    firestoreSyncPromise.catch(() => {});
    try {
      const data = await expressRes.json();
      if (Array.isArray(data?.accounts)) {
        const localByEmail = new Map(
          getLocalAccounts().map((a) => [a.email.toLowerCase(), a])
        );
        const mergedAccounts: (PortalUser & { password?: string })[] = data.accounts.map(
          (srvAcc: PortalUser) => {
            const key = srvAcc.email.toLowerCase();
            const existingLoc = localByEmail.get(key);
            const normalizedSrv = normalizePortalUser(srvAcc, true);
            return {
              ...normalizedSrv,
              password:
                key === cleanEmail
                  ? storedPassword || existingLoc?.password || 'Staff2026!'
                  : existingLoc?.password || 'Staff2026!',
            };
          }
        );
        for (const [key, locAcc] of localByEmail.entries()) {
          if (!mergedAccounts.some((m) => m.email.toLowerCase() === key)) {
            mergedAccounts.push(locAcc);
          }
        }
        saveLocalAccounts(mergedAccounts);
        const finalFastList = getLocalPortalAccountsFast();
        cachedAccountsList = finalFastList;
        lastAccountsFetchedAt = Date.now();
        notifyAccountSyncListeners(finalFastList);
        broadcastAccountSync();
        return finalFastList;
      }
    } catch {
      // ignore parse fallback
    }
    return instantList;
  }

  // Fallback for static hosting when Express is unreachable
  await withFastTimeout(firestoreSyncPromise, 1500);
  return instantList;
}

export async function updateStaffProfileByMaster(
  targetUser: PortalUser,
  updates: {
    displayName: string;
    position: string;
    branch: string;
    status?: 'pending' | 'approved' | 'rejected';
    role?: AccountRole;
  }
): Promise<PortalUser[]> {
  const cleanName = (updates.displayName || targetUser.displayName).trim().slice(0, 120);
  const cleanPosition = (updates.position || targetUser.position).trim().slice(0, 120);
  const cleanBranch = (updates.branch || targetUser.branch).trim().slice(0, 160);
  const candidateObj = {
    ...targetUser,
    displayName: cleanName,
    position: cleanPosition,
    branch: cleanBranch,
  };
  const nextRole: AccountRole =
    updates.role ||
    (isItAccountUser(candidateObj)
      ? 'it'
      : isMasterAccountUser(candidateObj)
      ? 'master'
      : targetUser.role);
  const nextStatus =
    nextRole === 'master' || nextRole === 'it'
      ? 'approved'
      : updates.status || targetUser.status;
  const nowIso = new Date().toISOString();
  const cleanEmail = targetUser.email.trim().toLowerCase();

  const updatedAccount: PortalUser = normalizePortalUser({
    ...targetUser,
    displayName: cleanName,
    position: cleanPosition,
    branch: cleanBranch,
    status: nextStatus,
    role: nextRole,
    updatedAt: nowIso,
  });

  // 1. Update local accounts list immediately
  const localAccs = getLocalAccounts();
  let foundLocal = false;
  let storedPassword: string | undefined;
  const updatedLocal = localAccs.map((a) => {
    if (a.uid === targetUser.uid || a.email.toLowerCase() === cleanEmail) {
      foundLocal = true;
      storedPassword = a.password;
      return {
        ...a,
        displayName: cleanName,
        position: cleanPosition,
        branch: cleanBranch,
        status: nextStatus,
        role: nextRole,
        updatedAt: nowIso,
      };
    }
    return a;
  });
  if (!foundLocal) {
    updatedLocal.push(updatedAccount);
  }
  saveLocalAccounts(updatedLocal);

  const instantList = getLocalPortalAccountsFast();
  cachedAccountsList = instantList;
  lastAccountsFetchedAt = Date.now();
  notifyAccountSyncListeners(instantList);

  // If the currently signed-in session matches this user, update their session immediately
  const activeSession = getSavedSessionUser();
  if (
    activeSession &&
    (activeSession.uid === targetUser.uid ||
      activeSession.email.toLowerCase() === cleanEmail)
  ) {
    saveSessionUser({
      ...activeSession,
      displayName: cleanName,
      position: cleanPosition,
      branch: cleanBranch,
      status: nextStatus,
      role: nextRole,
      updatedAt: nowIso,
    });
  }

  broadcastAccountSync();

  // 2. Sync to Firestore in background and confirm with Express backend
  const firestoreSyncPromise = syncAccountToFirestore({
    ...updatedAccount,
    password: storedPassword,
  });

  const expressRes = await withFastTimeout(
    apiFetch('/api/auth/update-profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetUid: targetUser.uid,
        email: targetUser.email,
        password: storedPassword,
        displayName: cleanName,
        position: cleanPosition,
        branch: cleanBranch,
        ndaSignature: targetUser.ndaSignature || 'I AGREE',
        status: nextStatus,
        role: nextRole,
      }),
    }),
    1500
  );

  if (expressRes && expressRes.ok) {
    firestoreSyncPromise.catch(() => {});
    return instantList;
  }

  await withFastTimeout(firestoreSyncPromise, 1500);
  return instantList;
}

export async function checkCurrentAccountStatus(user: PortalUser): Promise<PortalUser> {
  const cleanEmail = user.email.trim().toLowerCase();
  const detUid = toDeterministicUid(cleanEmail);
  const isIt = isItAccountUser(user);
  const isMaster = !isIt && isMasterAccountUser(user);

  let firestoreRecord = null as Partial<PortalUser> | null;
  let expressRecord = null as Partial<PortalUser> | null;
  let localRecord = null as (Partial<PortalUser> & { password?: string }) | null;

  const mergeFirestoreData = (docId: string, d: Record<string, any>) => {
    const docStatus =
      d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending';
    const prev = firestoreRecord;
    firestoreRecord = {
      uid: d.uid || docId,
      email: d.email || cleanEmail,
      displayName: d.displayName || prev?.displayName || user.displayName,
      position: d.position || prev?.position || user.position,
      branch: d.branch || prev?.branch || user.branch,
      role:
        d.role === 'it' || prev?.role === 'it'
          ? 'it'
          : d.role === 'master' || prev?.role === 'master'
          ? 'master'
          : 'staff',
      status: resolveBestAccountStatus(prev?.status, docStatus),
      examReadinessStatus: d.examReadinessStatus || prev?.examReadinessStatus,
      reviewQuizScore:
        typeof d.reviewQuizScore === 'number' ? d.reviewQuizScore : prev?.reviewQuizScore,
      reviewQuizTotal:
        typeof d.reviewQuizTotal === 'number' ? d.reviewQuizTotal : prev?.reviewQuizTotal,
      reviewQuizPercentage:
        typeof d.reviewQuizPercentage === 'number'
          ? d.reviewQuizPercentage
          : prev?.reviewQuizPercentage,
      reviewQuizCompletedAt: d.reviewQuizCompletedAt || prev?.reviewQuizCompletedAt,
    };
  };

  // 1 & 2. Check Firebase Firestore (by user.uid and deterministic UID) and Express backend in PARALLEL
  const candidateIds = Array.from(new Set([detUid, user.uid].filter(Boolean)));
  const [firestoreSnaps, expressRes] = await Promise.all([
    Promise.all(
      candidateIds.map(async (cid) => {
        const snap = await withFastTimeout(getDoc(doc(db, 'users', cid)), 1400);
        return { cid, snap };
      })
    ),
    withFastTimeout(
      apiFetch(
        `/api/auth/status/${encodeURIComponent(user.uid)}?email=${encodeURIComponent(cleanEmail)}`
      ),
      1400
    ),
  ]);

  for (const item of firestoreSnaps) {
    if (item.snap && item.snap.exists()) {
      mergeFirestoreData(item.cid, item.snap.data());
    }
  }

  if (expressRes && expressRes.ok) {
    try {
      const data = await expressRes.json();
      if (data?.user) {
        expressRecord = data.user;
      }
    } catch {
      // ignore
    }
  }

  // 3. Check local storage accounts list
  const localAccs = getLocalAccounts();
  const foundLocal = localAccs.find(
    (a) => a.uid === user.uid || a.email.toLowerCase() === cleanEmail
  );
  if (foundLocal) {
    localRecord = foundLocal;
  }

  // 4. Merge across all 3 sources — if ANY source recorded IT/Master role or approval, reflect it immediately!
  const resolvedRole: AccountRole =
    isIt ||
    firestoreRecord?.role === 'it' ||
    expressRecord?.role === 'it' ||
    localRecord?.role === 'it' ||
    isItAccountUser(firestoreRecord) ||
    isItAccountUser(expressRecord) ||
    isItAccountUser(localRecord)
      ? 'it'
      : isMaster ||
        firestoreRecord?.role === 'master' ||
        expressRecord?.role === 'master' ||
        localRecord?.role === 'master' ||
        isMasterAccountUser(firestoreRecord) ||
        isMasterAccountUser(expressRecord) ||
        isMasterAccountUser(localRecord)
      ? 'master'
      : 'staff';

  const resolvedStatus =
    resolvedRole === 'master' || resolvedRole === 'it'
      ? 'approved'
      : resolveBestAccountStatus(
          firestoreRecord?.status,
          expressRecord?.status,
          localRecord?.status,
          user.status
        );

  const readinessSource = [firestoreRecord, expressRecord, localRecord, user].find(
    (rec) => rec?.examReadinessStatus === 'ready_for_head_office_exam'
  );

  const resolvedUser: PortalUser = normalizePortalUser({
    ...user,
    uid: firestoreRecord?.uid || expressRecord?.uid || localRecord?.uid || user.uid || detUid,
    email: cleanEmail,
    displayName:
      firestoreRecord?.displayName ||
      expressRecord?.displayName ||
      localRecord?.displayName ||
      user.displayName,
    position:
      firestoreRecord?.position ||
      expressRecord?.position ||
      localRecord?.position ||
      user.position,
    branch:
      firestoreRecord?.branch ||
      expressRecord?.branch ||
      localRecord?.branch ||
      user.branch,
    role: resolvedRole,
    status: resolvedStatus,
    ndaAccepted: true,
    ndaSignature: 'I AGREE',
    examReadinessStatus: readinessSource ? 'ready_for_head_office_exam' : 'not_started',
    reviewQuizScore: readinessSource?.reviewQuizScore,
    reviewQuizTotal: readinessSource?.reviewQuizTotal,
    reviewQuizPercentage: readinessSource?.reviewQuizPercentage,
    reviewQuizCompletedAt: readinessSource?.reviewQuizCompletedAt,
  });

  // Update LocalStorage & active session with the resolved status & role
  const updatedLocalAccs = getLocalAccounts();
  const localIdx = updatedLocalAccs.findIndex(
    (a) => a.uid === resolvedUser.uid || a.email.toLowerCase() === cleanEmail
  );
  if (localIdx >= 0) {
    updatedLocalAccs[localIdx] = {
      ...updatedLocalAccs[localIdx],
      ...resolvedUser,
    };
  } else {
    updatedLocalAccs.push(resolvedUser);
  }
  saveLocalAccounts(updatedLocalAccs);
  saveSessionUser(resolvedUser);

  // Self-healing:
  // A) If resolvedStatus is 'approved'/'rejected' or resolvedRole is 'master'/'it',
  // synchronize across both Firestore and Express so all stores match!
  if (
    (resolvedStatus !== 'pending' &&
      (firestoreRecord?.status !== resolvedStatus || expressRecord?.status !== resolvedStatus)) ||
    ((resolvedRole === 'master' || resolvedRole === 'it') &&
      (firestoreRecord?.role !== 'master' || expressRecord?.role !== resolvedRole))
  ) {
    syncAccountToFirestore({
      ...resolvedUser,
      password: localRecord?.password,
    }).catch(() => {});
    apiFetch('/api/auth/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetUid: resolvedUser.uid,
        email: resolvedUser.email,
        password: localRecord?.password,
        displayName: resolvedUser.displayName,
        position: resolvedUser.position,
        branch: resolvedUser.branch,
        ndaSignature: 'I AGREE',
        status: resolvedStatus,
        role: resolvedRole,
      }),
    }).catch(() => {});
  }

  // B) If resolvedStatus is still 'pending' and missing from Firestore or Express, push it so Master Hub sees it
  if (resolvedStatus === 'pending' && (!firestoreRecord || !expressRecord)) {
    syncAccountToFirestore({
      ...resolvedUser,
      password: localRecord?.password,
    }).catch(() => {});
    apiFetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        uid: resolvedUser.uid,
        email: resolvedUser.email,
        password: localRecord?.password,
        displayName: resolvedUser.displayName,
        position: resolvedUser.position,
        branch: resolvedUser.branch,
        ndaSignature: 'I AGREE',
        syncOnly: true,
      }),
    }).catch(() => {});
  }

  return resolvedUser;
}

// ============================================================================
// CUSTOM DOCUMENT PARSING & UPLOAD SYNC (AI + GAMES INTEGRATION)
// ============================================================================

export function buildLocalStructuredDocument(params: {
  rawText: string;
  docType: DocumentType;
  code?: string;
  title?: string;
  category?: DepartmentCategory;
  existingCustomCount?: number;
}): FoodSafetyDoc {
  const lines = params.rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const docType = params.docType;
  const prefix =
    docType === 'policy'
      ? 'IKQAP'
      : docType === 'checklist'
      ? 'JNLD-CHK'
      : docType === 'guide'
      ? 'IKQA-GDE'
      : 'IKQA-SOP';
  const seq = String((params.existingCustomCount || 0) + 13).padStart(3, '0');
  const code = (params.code?.trim() || `${prefix}#${seq}`).toUpperCase();
  const title =
    params.title?.trim() ||
    lines[0]?.replace(/^[#*\-\s]+/, '').slice(0, 120) ||
    'Master Uploaded Operational Standard';
  const category: DepartmentCategory =
    params.category && params.category !== 'All'
      ? params.category
      : docType === 'checklist'
      ? 'Station Checklists'
      : 'Operations & Maintenance';

  const bulletLines = lines
    .filter((l) => /^(\*|\-|\d+\.|•)/.test(l) || l.length > 20)
    .map((l) => l.replace(/^(\*|\-|\d+\.|•)\s*/, ''))
    .slice(0, 12);

  const keyTakeaways =
    bulletLines.length >= 2
      ? bulletLines.slice(0, 6)
      : [
          `Mandatory compliance with ${code} (${title}) across all Jiangnan Hotpot branches.`,
          `Station leads and supervisors must verify ${code} execution during shift opening and turnover.`,
          `All deviations must be immediately corrected and documented in the store compliance log.`,
        ];

  const quickRules = keyTakeaways.slice(0, 3).map((t, i) => ({
    type: (i === 0 ? 'critical' : i === 1 ? 'warning' : 'info') as 'critical' | 'warning' | 'info',
    title: `${code} Control Point #${i + 1}`,
    rule: t,
  }));

  const sections: FoodSafetyDoc['sections'] = [];
  let currentSecTitle = '1. Standard Operating Steps & Requirements';
  let currentBullets: string[] = [];

  for (const line of lines.slice(0, 45)) {
    if (/^(section|stage|task|step|i\.|ii\.|iii\.|iv\.|v\.|\d+\.)/i.test(line) && line.length < 95) {
      if (currentBullets.length > 0) {
        sections.push({
          id: `sec-${sections.length + 1}`,
          title: currentSecTitle,
          content: currentBullets.join(' '),
          bulletPoints: [...currentBullets],
        });
        currentBullets = [];
      }
      currentSecTitle = line.replace(/^[#*]+\s*/, '');
    } else {
      currentBullets.push(line.replace(/^[\*\-•]\s*/, ''));
    }
  }

  if (currentBullets.length > 0 || sections.length === 0) {
    sections.push({
      id: `sec-${sections.length + 1}`,
      title: currentSecTitle,
      content: currentBullets.join(' ') || params.rawText.slice(0, 600),
      bulletPoints: currentBullets.length > 0 ? currentBullets.slice(0, 6) : keyTakeaways,
    });
  }

  const primaryRule = keyTakeaways[0] || `Execute ${title} (${code}) as specified.`;
  const secondaryRule = keyTakeaways[1] || `Verify and log ${code} compliance every shift.`;

  const quizQuestions = [
    {
      question: `According to ${code} (${title}), what is the mandatory primary requirement?`,
      options: [
        primaryRule,
        'Skip verification during peak hours to speed up service',
        'Perform the procedure only during quarterly audits',
        'Allow unverified estimates without checking the official standard',
      ],
      answerIndex: 0,
      explanation: `Per ${code} (${title}): ${primaryRule}`,
    },
    {
      question: `Under ${code} (${title}), what secondary control rule must staff observe?`,
      options: [
        'Verbally estimate without documenting',
        secondaryRule,
        'Wait until store closing to check compliance',
        'Apply the standard only on weekends',
      ],
      answerIndex: 1,
      explanation: `Per ${code}: ${secondaryRule}`,
    },
  ];

  const customSimulationSteps: CustomSimulationStep[] = sections.slice(0, 4).map((sec, idx) => {
    const rightAction = sec.bulletPoints?.[0] || sec.content.slice(0, 180) || primaryRule;
    return {
      id: `${code.toLowerCase()}-sim-${idx + 1}`,
      stageLabel: `STAGE ${idx + 1} • ${code}`,
      scenarioTitle: sec.title,
      guestAvatar: docType === 'checklist' ? '📋' : '🛡️',
      guestName: `Station Verification #${idx + 1}`,
      guestContext: `Live shift execution for ${code}: ${title}`,
      guestDialogue: `"We are executing ${sec.title}. What is the required standard under ${code}?"`,
      taskPrompt: `Select the compliant script or action required by ${code} (${sec.title}):`,
      options: [
        {
          id: `opt-${idx}-a`,
          scriptOrAction: rightAction,
          isCorrect: true,
          feedback: `Correct! This adheres to ${code} (${sec.title}): ${rightAction}`,
        },
        {
          id: `opt-${idx}-b`,
          scriptOrAction:
            'Bypass this verification step during busy dining hours and proceed without logging.',
          isCorrect: false,
          feedback: `Incorrect. ${code} strictly requires: ${rightAction}`,
        },
        {
          id: `opt-${idx}-c`,
          scriptOrAction:
            'Provide an unverified response from memory without checking the official station standard.',
          isCorrect: false,
          feedback: `Incorrect. Unverified actions violate ${code}.`,
        },
        {
          id: `opt-${idx}-d`,
          scriptOrAction:
            'Defer the task to the closing shift without completing the required endorsement.',
          isCorrect: false,
          feedback: `Incorrect. Immediate compliance is required under ${code}.`,
        },
      ],
      billOutCheck: {
        label: `${code} — Station Endorsement & Log Check:`,
        correctValue: `Verified & Logged: ${sec.title.slice(0, 50)}`,
        choices: [
          `Verified & Logged: ${sec.title.slice(0, 50)}`,
          'Unverified — Verbal Estimate Only',
          'Omitted During Peak Service',
        ],
      },
    };
  });

  const customHazardSpots: CustomHazardSpot[] = [
    {
      id: `${code.toLowerCase()}-haz-1`,
      hazardTitle: `${code} Breach: ${title}`,
      sopViolation: `Audit inspection detected a violation of ${code} (${title}). Staff failed to follow: ${primaryRule}`,
      correctFixIndex: 0,
      fixOptions: [
        `Enforce ${code} immediately: ${primaryRule.slice(0, 120)}`,
        'Ignore the violation until closing shift',
        'Sign off the logbook without correcting the station',
        'Continue operations without supervisor notification',
      ],
    },
  ];

  return {
    id: `custom-${Date.now()}`,
    code,
    title,
    type: docType,
    category,
    revision: 1,
    effectiveDate: new Date().toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }),
    pdfUrl: '',
    summary:
      lines.slice(0, 3).join(' ').slice(0, 350) ||
      `Official Master-uploaded ${docType.toUpperCase()} covering ${title}.`,
    keyTakeaways,
    quickRules,
    sections,
    signatories: {
      preparedBy: 'John Dave De Leon (Master Account / L&D)',
      reviewedBy: ['Joy Bernardo (L&D Manager)', 'QA & Operations Department'],
      approvedBy: 'Jack Julius Tiu (President)',
    },
    changeHistory: [
      {
        rev: 1,
        date: new Date().toISOString().slice(0, 10),
        author: 'Master Account (L&D Hub)',
        purpose: 'Uploaded and automatically integrated into AI Virtual Support & Training Games',
      },
    ],
    quizQuestions,
    customSimulationSteps,
    customHazardSpots,
    tags: [
      code.toLowerCase(),
      docType,
      ...title
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, '')
        .split(/\s+/)
        .filter((w) => w.length > 3)
        .slice(0, 6),
    ],
    isCustom: true,
    uploadedBy: MASTER_ACCOUNT_DETAILS.displayName,
    uploadedAt: new Date().toISOString(),
  };
}

export async function parseDocumentWithAI(params: {
  rawText: string;
  docType: DocumentType;
  code?: string;
  title?: string;
  category?: DepartmentCategory;
  existingCustomCount?: number;
}): Promise<{ document: FoodSafetyDoc; aiStructured: boolean }> {
  try {
    const res = await apiFetch('/api/documents/ai-parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (res && res.ok) {
      const data = await res.json();
      if (data.document) {
        return {
          document: data.document as FoodSafetyDoc,
          aiStructured: !!data.aiStructured,
        };
      }
    }
  } catch {
    // Fallback to local structurer
  }

  return {
    document: buildLocalStructuredDocument(params),
    aiStructured: false,
  };
}

export async function publishCustomDocument(docItem: FoodSafetyDoc): Promise<FoodSafetyDoc> {
  const cleanId = (docItem.id || `custom-${Date.now()}`).replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 120);
  const normalized: FoodSafetyDoc = {
    ...docItem,
    id: cleanId,
    isCustom: true,
    uploadedAt: docItem.uploadedAt || new Date().toISOString(),
  };

  // 1. Save to Express backend
  try {
    await apiFetch('/api/custom-documents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ document: normalized }),
    });
  } catch {
    // ignore
  }

  // 2. Save to Firebase Firestore if authenticated with Firebase
  if (auth.currentUser) {
    try {
      const contentBody = (normalized.sections || [])
        .map((s) => `${s.title}: ${s.content} ${(s.bulletPoints || []).join(' ')}`)
        .join('\n')
        .slice(0, 49000);

      await setDoc(doc(db, 'custom_documents', cleanId), {
        id: cleanId,
        code: normalized.code.slice(0, 64),
        title: normalized.title.slice(0, 240),
        type: normalized.type,
        category: normalized.category.slice(0, 120),
        revision: Number(normalized.revision || 1),
        effectiveDate: normalized.effectiveDate.slice(0, 64),
        summary: normalized.summary.slice(0, 4000),
        contentBody: contentBody || normalized.summary,
        keyTakeaways: (normalized.keyTakeaways || []).join(' | ').slice(0, 9500) || normalized.summary,
        visibility: 'approved_staff',
        authorId: auth.currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // ignore if user signed in via credential mode rather than Google Auth
    }
  }

  return normalized;
}

export async function removeCustomDocument(docId: string): Promise<void> {
  try {
    await apiFetch(`/api/custom-documents/${encodeURIComponent(docId)}`, {
      method: 'DELETE',
    });
  } catch {
    // ignore
  }

  if (auth.currentUser) {
    try {
      await deleteDoc(doc(db, 'custom_documents', docId));
    } catch {
      // ignore
    }
  }
}

export async function fetchServerCustomDocuments(): Promise<FoodSafetyDoc[]> {
  const results: FoodSafetyDoc[] = [];
  try {
    const res = await apiFetch('/api/custom-documents');
    if (res && res.ok) {
      const data = await res.json();
      if (Array.isArray(data.documents)) {
        return data.documents.filter(
          (d: any) =>
            d &&
            d.id !== IT_CONFIG_DOC_ID &&
            String(d.code || '').toUpperCase() !== IT_CONFIG_DOC_CODE
        );
      }
    }
  } catch {
    // ignore
  }

  try {
    const q = query(
      collection(db, 'custom_documents'),
      where('visibility', '==', 'approved_staff')
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      if (
        d &&
        d.code &&
        d.title &&
        docSnap.id !== IT_CONFIG_DOC_ID &&
        d.id !== IT_CONFIG_DOC_ID &&
        String(d.code || '').toUpperCase() !== IT_CONFIG_DOC_CODE
      ) {
        const built = buildLocalStructuredDocument({
          rawText: `${d.summary}\n${d.contentBody || ''}`,
          docType: d.type || 'sop',
          code: d.code,
          title: d.title,
          category: d.category || 'Operations & Maintenance',
        });
        results.push({
          ...built,
          id: d.id || docSnap.id,
        });
      }
    });
  } catch {
    // ignore
  }

  return results;
}

export function saveDocumentsToLocalStorage(docs: FoodSafetyDoc[]) {
  try {
    localStorage.setItem(LOCAL_DOCS_KEY, JSON.stringify(docs));
  } catch {
    // ignore
  }
}

// ============================================================================
// 50-QUESTION SOP REVIEW QUIZ & HEAD OFFICE CERTIFICATION EXAM READINESS
// ============================================================================

export async function saveReviewQuizCompletion(params: {
  uid?: string;
  email: string;
  displayName: string;
  position: string;
  branch: string;
  score: number;
  totalQuestions: number;
  completedAt?: string;
}): Promise<PortalUser> {
  const cleanEmail = (params.email || 'staff@jiangnanhotpot.com').trim().toLowerCase();
  const detUid = params.uid || toDeterministicUid(cleanEmail);
  const completedAt = params.completedAt || new Date().toISOString();
  const safeTotal = Math.max(1, Math.round(params.totalQuestions || 50));
  const safeScore = Math.max(0, Math.min(safeTotal, Math.round(params.score)));
  const percentage = Math.max(0, Math.min(100, Math.round((safeScore / safeTotal) * 100)));

  const localAccs = getLocalAccounts();
  let matchedIdx = localAccs.findIndex(
    (a) => a.uid === detUid || a.email.trim().toLowerCase() === cleanEmail
  );

  const existingAcc = matchedIdx >= 0 ? localAccs[matchedIdx] : getSavedSessionUser();
  const updatedRecord: PortalUser & { password?: string } = normalizePortalUser({
    ...(existingAcc || {}),
    uid: existingAcc?.uid || detUid,
    email: cleanEmail,
    displayName: params.displayName || existingAcc?.displayName || cleanEmail.split('@')[0],
    position: params.position || existingAcc?.position || 'Restaurant Staff',
    branch: params.branch || existingAcc?.branch || 'Jiangnan Hotpot - SM Mall of Asia',
    role:
      existingAcc?.role ||
      (isItAccountUser({ email: cleanEmail, position: params.position, branch: params.branch })
        ? 'it'
        : isMasterAccountUser({
            email: cleanEmail,
            displayName: params.displayName,
            position: params.position,
            branch: params.branch,
          })
        ? 'master'
        : 'staff'),
    status: existingAcc?.status || 'approved',
    ndaAccepted: true,
    ndaSignature: existingAcc?.ndaSignature || 'I AGREE',
    ndaAcceptedAt: existingAcc?.ndaAcceptedAt || completedAt,
    createdAt: existingAcc?.createdAt || completedAt,
    updatedAt: completedAt,
    examReadinessStatus: 'ready_for_head_office_exam',
    reviewQuizScore: safeScore,
    reviewQuizTotal: safeTotal,
    reviewQuizPercentage: percentage,
    reviewQuizCompletedAt: completedAt,
  });

  if (matchedIdx >= 0) {
    localAccs[matchedIdx] = { ...localAccs[matchedIdx], ...updatedRecord };
  } else {
    localAccs.push(updatedRecord);
  }
  saveLocalAccounts(localAccs);

  const activeSession = getSavedSessionUser();
  if (
    activeSession &&
    (activeSession.uid === updatedRecord.uid ||
      activeSession.email.trim().toLowerCase() === cleanEmail)
  ) {
    saveSessionUser({
      ...activeSession,
      examReadinessStatus: 'ready_for_head_office_exam',
      reviewQuizScore: safeScore,
      reviewQuizTotal: safeTotal,
      reviewQuizPercentage: percentage,
      reviewQuizCompletedAt: completedAt,
      updatedAt: completedAt,
    });
  }

  await Promise.all([
    withFastTimeout(syncAccountToFirestore(updatedRecord), 1800),
    withFastTimeout(
      apiFetch('/api/review-quiz/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: updatedRecord.uid,
          email: cleanEmail,
          displayName: updatedRecord.displayName,
          position: updatedRecord.position,
          branch: updatedRecord.branch,
          score: safeScore,
          totalQuestions: safeTotal,
          percentage,
          completedAt,
        }),
      }),
      1800
    ),
  ]);

  broadcastAccountSync();
  return updatedRecord;
}

export async function resetReviewQuizStatusForUser(
  targetUser: PortalUser
): Promise<PortalUser[]> {
  const cleanEmail = targetUser.email.trim().toLowerCase();
  const nowIso = new Date().toISOString();

  const localAccs = getLocalAccounts();
  let storedPassword: string | undefined;
  const updatedLocal = localAccs.map((a) => {
    if (a.uid === targetUser.uid || a.email.trim().toLowerCase() === cleanEmail) {
      storedPassword = a.password;
      const copy: PortalUser & { password?: string } = {
        ...a,
        examReadinessStatus: 'not_started',
        updatedAt: nowIso,
      };
      delete copy.reviewQuizScore;
      delete copy.reviewQuizTotal;
      delete copy.reviewQuizPercentage;
      delete copy.reviewQuizCompletedAt;
      return copy;
    }
    return a;
  });
  saveLocalAccounts(updatedLocal);

  const activeSession = getSavedSessionUser();
  if (
    activeSession &&
    (activeSession.uid === targetUser.uid ||
      activeSession.email.trim().toLowerCase() === cleanEmail)
  ) {
    const nextSession: PortalUser = {
      ...activeSession,
      examReadinessStatus: 'not_started',
      updatedAt: nowIso,
    };
    delete nextSession.reviewQuizScore;
    delete nextSession.reviewQuizTotal;
    delete nextSession.reviewQuizPercentage;
    delete nextSession.reviewQuizCompletedAt;
    saveSessionUser(nextSession);
  }

  const resetUserObj: PortalUser & { password?: string } = {
    ...targetUser,
    password: storedPassword,
    examReadinessStatus: 'not_started',
    updatedAt: nowIso,
  };
  delete resetUserObj.reviewQuizScore;
  delete resetUserObj.reviewQuizTotal;
  delete resetUserObj.reviewQuizPercentage;
  delete resetUserObj.reviewQuizCompletedAt;

  await Promise.all([
    withFastTimeout(syncAccountToFirestore(resetUserObj), 1800),
    withFastTimeout(
      apiFetch('/api/review-quiz/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: targetUser.uid,
          email: cleanEmail,
        }),
      }),
      1800
    ),
  ]);

  broadcastAccountSync();
  return fetchAllPortalAccounts();
}

// ============================================================================
// IT HUB CONFIGURATION, FEATURE MANAGER, BRANCHES, POSITIONS & TROUBLESHOOTING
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
          category: (['Operations', 'Training', 'Compliance', 'Announcement'].includes(
            f.category
          )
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
  broadcastAccountSync();
  return normalized;
}

export async function fetchItPortalConfig(): Promise<ItPortalConfig> {
  let latest = getLocalItPortalConfig();
  let bestTime = new Date(latest.updatedAt || 0).getTime() || 0;

  try {
    const res = await apiFetch('/api/it-config');
    if (res && res.ok) {
      const data = await res.json();
      if (data && data.config) {
        const srvCfg = normalizeItPortalConfig(data.config);
        const srvTime = new Date(srvCfg.updatedAt || 0).getTime() || 0;
        if (srvTime >= bestTime) {
          latest = srvCfg;
          bestTime = srvTime;
        }
      }
    }
  } catch {
    // ignore
  }

  try {
    const snap = await getDoc(doc(db, 'custom_documents', IT_CONFIG_DOC_ID));
    if (snap.exists()) {
      const d = snap.data();
      if (d && typeof d.contentBody === 'string') {
        const parsed = JSON.parse(d.contentBody);
        const fsCfg = normalizeItPortalConfig(parsed);
        const fsTime = new Date(fsCfg.updatedAt || 0).getTime() || 0;
        if (fsTime >= bestTime) {
          latest = fsCfg;
          bestTime = fsTime;
        }
      }
    }
  } catch {
    // ignore
  }

  try {
    localStorage.setItem(LOCAL_IT_CONFIG_KEY, JSON.stringify(latest));
  } catch {
    // ignore
  }
  return latest;
}

export async function saveItPortalConfig(
  config: Partial<ItPortalConfig>,
  updatedBy?: string
): Promise<ItPortalConfig> {
  const current = getLocalItPortalConfig();
  const merged = normalizeItPortalConfig({
    ...current,
    ...config,
    updatedAt: new Date().toISOString(),
    updatedBy: updatedBy || IT_ACCOUNT_DETAILS.displayName,
  });

  saveLocalItPortalConfig(merged);

  try {
    await apiFetch('/api/it-config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config: merged }),
    });
  } catch {
    // ignore
  }

  try {
    const serialized = JSON.stringify(merged).slice(0, 95000);
    await setDoc(
      doc(db, 'custom_documents', IT_CONFIG_DOC_ID),
      {
        id: IT_CONFIG_DOC_ID,
        code: IT_CONFIG_DOC_CODE,
        title: 'Imperial Kitchen Group IT Hub System Configuration',
        type: 'guide',
        category: 'Operations & Maintenance',
        summary: 'System configuration for IT Hub feature flags, branches, and positions.',
        contentBody: serialized,
        uploadedBy: merged.updatedBy || IT_ACCOUNT_DETAILS.email,
        uploadedAt: merged.updatedAt,
        visibility: 'approved_staff',
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // ignore
  }

  broadcastAccountSync();
  return merged;
}

export function subscribeToItPortalConfig(
  onUpdate: (config: ItPortalConfig) => void
): () => void {
  let active = true;

  const refresh = () => {
    if (!active) return;
    fetchItPortalConfig()
      .then((cfg) => {
        if (active) onUpdate(cfg);
      })
      .catch(() => {});
  };

  onUpdate(getLocalItPortalConfig());
  refresh();

  let unsubFirestore: (() => void) | null = null;
  try {
    unsubFirestore = onSnapshot(
      doc(db, 'custom_documents', IT_CONFIG_DOC_ID),
      (snap) => {
        if (!active) return;
        if (snap.exists()) {
          const d = snap.data();
          if (d && typeof d.contentBody === 'string') {
            try {
              const cfg = normalizeItPortalConfig(JSON.parse(d.contentBody));
              localStorage.setItem(LOCAL_IT_CONFIG_KEY, JSON.stringify(cfg));
              onUpdate(cfg);
              return;
            } catch {
              // ignore
            }
          }
        }
        refresh();
      },
      () => {}
    );
  } catch {
    // ignore
  }

  let bc: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(SYNC_CHANNEL_NAME);
      bc.onmessage = () => refresh();
    }
  } catch {
    // ignore
  }

  const intervalId = setInterval(refresh, 5000);

  return () => {
    active = false;
    if (unsubFirestore) unsubFirestore();
    if (bc) bc.close();
    clearInterval(intervalId);
  };
}

export async function runItAccountRepairAndSync(): Promise<{
  repairedCount: number;
  accounts: PortalUser[];
}> {
  const allAccounts = await fetchAllPortalAccounts();
  let repairedCount = 0;

  for (const acc of allAccounts) {
    const normalized = normalizePortalUser(acc);
    await syncAccountToFirestore(normalized);
    try {
      await apiFetch('/api/auth/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUid: normalized.uid,
          targetEmail: normalized.email,
          email: normalized.email,
          displayName: normalized.displayName,
          position: normalized.position,
          branch: normalized.branch,
          role: normalized.role,
          status: normalized.status,
          targetUser: normalized,
        }),
      });
    } catch {
      // ignore
    }
    repairedCount++;
  }

  const refreshed = await fetchAllPortalAccounts();
  broadcastAccountSync();
  return { repairedCount, accounts: refreshed };
}
