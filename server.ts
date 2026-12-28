import express from 'express';
import crypto from 'crypto';
import path from 'path';
import os from 'os';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Safe server-side loading of documents catalog
const docsJsonPath = path.join(__dirname, 'src', 'data', 'foodSafetyDocuments.json');
const INITIAL_FOOD_SAFETY_DOCUMENTS: any[] = JSON.parse(fs.readFileSync(docsJsonPath, 'utf8'));

// Private server-only directory for confidential SOP/Policy/Checklist PDFs (NEVER inside public/)
const PRIVATE_PDF_DIR = path.resolve(__dirname, 'private_docs', 'pdfs');

// Firebase Web API key from firebase-applet-config.json (used to verify Firebase Auth ID tokens server-side)
let FIREBASE_WEB_API_KEY = '';
try {
  const fbConfigPath = path.join(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(fbConfigPath)) {
    const fbCfg = JSON.parse(fs.readFileSync(fbConfigPath, 'utf8'));
    FIREBASE_WEB_API_KEY = String(fbCfg.apiKey || '').trim();
  }
} catch (err) {
  console.warn('Could not read firebase-applet-config.json:', err);
}

// Persistent server-only store path (outside src/ and public/, with /tmp fallback for read-only containers)
const privateDataDir = path.join(__dirname, 'private_data');
const storeJsonPath = path.join(privateDataDir, 'portalStore.json');
const tmpStoreJsonPath = path.join(os.tmpdir(), 'ikqa_portalStore_secure_v2.json');

export const MASTER_ACCOUNT_INFO = {
  uid: 'master-admin-001',
  email: 'master@jiangnanhotpot.com',
  username: 'IKQA-MASTER',
  ownerEmail: 'johndavedeleon005@gmail.com',
  displayName: 'John Dave De Leon (Master Admin)',
  position: 'L&D Specialist & FSCO (Master Account)',
  branch: 'Imperial Kitchen Group HQ - L&D Department',
};

export const IT_ACCOUNT_INFO = {
  uid: 'it-admin-001',
  email: 'it@jiangnanhotpot.com',
  username: 'IKQA-IT',
  displayName: 'Imperial Kitchen Group IT Hub Admin',
  position: 'IT Systems & Portal Administrator (IT Hub Account)',
  branch: 'Imperial Kitchen Group HQ - IT & Systems Department',
};

// ============================================================================
// CRYPTOGRAPHIC PASSWORD HASHING & HMAC-SHA256 SESSION TOKENS
// ============================================================================

const SESSION_SECRET =
  (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex'));

const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const revokedTokenIds = new Set<string>();

function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(plain: string, storedHash?: string | null): boolean {
  if (!plain || typeof plain !== 'string') return false;
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derivedBuf = crypto.scryptSync(plain, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): string {
  const padLen = (4 - (input.length % 4)) % 4;
  const base64 = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
  return Buffer.from(base64, 'base64').toString('utf8');
}

interface SessionPayload {
  uid: string;
  email: string;
  role: 'master' | 'it' | 'staff';
  jti: string;
  iat: number;
  exp: number;
}

function signSessionToken(acc: any): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadObj: SessionPayload = {
    uid: String(acc.uid),
    email: String(acc.email).toLowerCase(),
    role: acc.role === 'master' ? 'master' : acc.role === 'it' ? 'it' : 'staff',
    jti: crypto.randomBytes(16).toString('hex'),
    iat: Date.now(),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const payload = base64UrlEncode(JSON.stringify(payloadObj));
  const data = `${header}.${payload}`;
  const sig = base64UrlEncode(
    crypto.createHmac('sha256', SESSION_SECRET).update(data).digest()
  );
  return `${data}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payload, sig] = parts;
  if (!header || !payload || !sig) return null;

  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', SESSION_SECRET).update(`${header}.${payload}`).digest()
  );
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(base64UrlDecode(payload)) as SessionPayload;
    if (!decoded || !decoded.uid || !decoded.jti || typeof decoded.exp !== 'number') {
      return null;
    }
    if (decoded.exp <= Date.now()) {
      return null;
    }
    if (revokedTokenIds.has(decoded.jti)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

// ============================================================================
// PORTAL STORE (NO HARDCODED PASSWORDS — SCRYPT HASHES ONLY)
// ============================================================================

function buildDefaultPortalStore(): {
  accounts: any[];
  customDocuments: any[];
  itConfig: any;
  userProgress: Record<string, any>;
} {
  const envMasterPw = (process.env.MASTER_ADMIN_PASSWORD || '').trim();
  const envItPw = (process.env.IT_ADMIN_PASSWORD || '').trim();

  return {
    accounts: [
      {
        uid: MASTER_ACCOUNT_INFO.uid,
        email: MASTER_ACCOUNT_INFO.email,
        passwordHash: envMasterPw ? hashPassword(envMasterPw) : '',
        displayName: MASTER_ACCOUNT_INFO.displayName,
        position: MASTER_ACCOUNT_INFO.position,
        branch: MASTER_ACCOUNT_INFO.branch,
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
        uid: IT_ACCOUNT_INFO.uid,
        email: IT_ACCOUNT_INFO.email,
        passwordHash: envItPw ? hashPassword(envItPw) : '',
        displayName: IT_ACCOUNT_INFO.displayName,
        position: IT_ACCOUNT_INFO.position,
        branch: IT_ACCOUNT_INFO.branch,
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
        passwordHash: '',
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
        passwordHash: '',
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
    ],
    customDocuments: [],
    itConfig: null,
    userProgress: {},
  };
}

function normalizeStoredAccount(raw: any) {
  const { password, credentialPass, ...rest } = raw || {};
  let passwordHash = typeof rest.passwordHash === 'string' ? rest.passwordHash : '';
  // Migrate any legacy plaintext password to scrypt hash automatically and drop plaintext
  if (!passwordHash && typeof password === 'string' && password.trim()) {
    passwordHash = hashPassword(password.trim());
  } else if (!passwordHash && typeof credentialPass === 'string' && credentialPass.trim()) {
    passwordHash = hashPassword(credentialPass.trim());
  }

  const role: 'master' | 'it' | 'staff' =
    rest.role === 'master' ? 'master' : rest.role === 'it' ? 'it' : 'staff';
  const status: 'pending' | 'approved' | 'rejected' =
    role === 'master' || role === 'it'
      ? 'approved'
      : rest.status === 'approved' || rest.status === 'rejected'
      ? rest.status
      : 'pending';

  return {
    ...rest,
    email: String(rest.email || '').trim().toLowerCase(),
    passwordHash,
    role,
    status,
    ndaAccepted: rest.ndaAccepted ?? true,
    ndaSignature: rest.ndaSignature || 'I AGREE',
    ndaAcceptedAt: rest.ndaAcceptedAt || rest.createdAt || new Date().toISOString(),
  };
}

function loadPortalStore(): {
  accounts: any[];
  customDocuments: any[];
  itConfig: any;
  userProgress: Record<string, any>;
} {
  let loaded: {
    accounts: any[];
    customDocuments: any[];
    itConfig: any;
    userProgress: Record<string, any>;
  } | null = null;
  for (const candidatePath of [storeJsonPath, tmpStoreJsonPath]) {
    try {
      if (fs.existsSync(candidatePath)) {
        const raw = JSON.parse(fs.readFileSync(candidatePath, 'utf8'));
        const accounts =
          Array.isArray(raw.accounts) && raw.accounts.length > 0
            ? raw.accounts.map(normalizeStoredAccount)
            : buildDefaultPortalStore().accounts;
        const rawProgress =
          raw.userProgress && typeof raw.userProgress === 'object' && !Array.isArray(raw.userProgress)
            ? raw.userProgress
            : {};
        loaded = {
          accounts,
          customDocuments: Array.isArray(raw.customDocuments) ? raw.customDocuments : [],
          itConfig: raw.itConfig || null,
          userProgress: rawProgress,
        };
        break;
      }
    } catch (err) {
      console.warn(`Could not load ${candidatePath}, trying fallback:`, err);
    }
  }

  const store = loaded || buildDefaultPortalStore();

  // Ensure canonical Master and IT accounts exist
  let masterAcc = store.accounts.find((a: any) => a.uid === MASTER_ACCOUNT_INFO.uid || a.role === 'master');
  if (!masterAcc) {
    masterAcc = buildDefaultPortalStore().accounts[0];
    store.accounts.unshift(masterAcc);
  }
  let itAcc = store.accounts.find((a: any) => a.uid === IT_ACCOUNT_INFO.uid || a.role === 'it');
  if (!itAcc) {
    itAcc = buildDefaultPortalStore().accounts[1];
    store.accounts.push(itAcc);
  }

  // If environment variables are configured, sync their hashes when not yet set
  const envMasterPw = (process.env.MASTER_ADMIN_PASSWORD || '').trim();
  const envItPw = (process.env.IT_ADMIN_PASSWORD || '').trim();
  if (envMasterPw && !masterAcc.passwordHash) {
    masterAcc.passwordHash = hashPassword(envMasterPw);
  }
  if (envItPw && !itAcc.passwordHash) {
    itAcc.passwordHash = hashPassword(envItPw);
  }

  return store;
}

const portalStore = loadPortalStore();

function savePortalStore() {
  const payload = JSON.stringify(portalStore, null, 2);
  try {
    fs.mkdirSync(privateDataDir, { recursive: true });
    fs.writeFileSync(storeJsonPath, payload, { encoding: 'utf8', mode: 0o600 });
  } catch {
    // Fallback for read-only container filesystems
  }
  try {
    fs.writeFileSync(tmpStoreJsonPath, payload, { encoding: 'utf8', mode: 0o600 });
  } catch (err) {
    console.warn('Could not write temporary portalStore:', err);
  }
}

// Persist migrated/initialized store immediately
savePortalStore();

function sanitizeAccount(acc: any) {
  const { password: _pw, passwordHash: _ph, credentialPass: _cp, ...safe } = acc;
  return {
    ...safe,
    hasPassword: Boolean(acc.passwordHash && String(acc.passwordHash).startsWith('scrypt$')),
    role: acc.role === 'master' ? 'master' : acc.role === 'it' ? 'it' : 'staff',
    status:
      acc.role === 'master' || acc.role === 'it'
        ? 'approved'
        : acc.status === 'approved' || acc.status === 'rejected'
        ? acc.status
        : 'pending',
    ndaAccepted: safe.ndaAccepted ?? true,
    ndaSignature: safe.ndaSignature || 'I AGREE',
    ndaAcceptedAt: safe.ndaAcceptedAt || safe.createdAt,
  };
}

function isMasterBootstrapNeeded(): boolean {
  const masterAcc = portalStore.accounts.find(
    (a: any) => a.uid === MASTER_ACCOUNT_INFO.uid || a.email === MASTER_ACCOUNT_INFO.email
  );
  return !masterAcc || !masterAcc.passwordHash;
}

// ============================================================================
// EXPRESS APP, STRICT CORS & SECURITY HEADERS
// ============================================================================

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

const configuredAllowedOrigins = new Set<string>(
  [
    ...(process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    ...(process.env.APP_URL ? [process.env.APP_URL.trim().replace(/\/+$/, '')] : []),
  ]
);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  const origin = req.headers.origin;
  if (origin) {
    const host = req.headers.host || '';
    const sameOriginHttp = `http://${host}`;
    const sameOriginHttps = `https://${host}`;
    const isAllowed =
      origin === sameOriginHttp ||
      origin === sameOriginHttps ||
      configuredAllowedOrigins.has(origin);

    if (isAllowed) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
    if (req.method === 'OPTIONS') {
      return isAllowed ? res.sendStatus(204) : res.sendStatus(403);
    }
  } else if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

app.use(express.json({ limit: '15mb' }));

// ============================================================================
// AUTHENTICATION & ROLE-BASED ACCESS CONTROL (RBAC) MIDDLEWARE
// ============================================================================

interface AuthedRequest extends express.Request {
  authUser?: any;
  authPayload?: SessionPayload;
}

function extractBearerToken(req: express.Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== 'string') return null;
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token || null;
}

function requireAuth(req: AuthedRequest, res: express.Response, next: express.NextFunction) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'Session is invalid or expired. Please sign in again.' });
  }
  const liveUser = portalStore.accounts.find((a: any) => a.uid === payload.uid);
  if (!liveUser) {
    return res.status(401).json({ error: 'Account no longer exists. Please sign in again.' });
  }
  req.authUser = liveUser;
  req.authPayload = payload;
  return next();
}

function requireApproved(req: AuthedRequest, res: express.Response, next: express.NextFunction) {
  return requireAuth(req, res, () => {
    const u = req.authUser;
    if (u.role === 'master' || u.role === 'it' || u.status === 'approved') {
      return next();
    }
    return res.status(403).json({
      error: 'Account approval required. Only Master-approved personnel can access this resource.',
    });
  });
}

function requireMaster(req: AuthedRequest, res: express.Response, next: express.NextFunction) {
  return requireAuth(req, res, () => {
    if (req.authUser.role !== 'master') {
      return res.status(403).json({
        error: 'Forbidden. Master Administrator privileges are required for this action.',
      });
    }
    return next();
  });
}

function requireItOrMaster(req: AuthedRequest, res: express.Response, next: express.NextFunction) {
  return requireAuth(req, res, () => {
    if (req.authUser.role !== 'master' && req.authUser.role !== 'it') {
      return res.status(403).json({
        error: 'Forbidden. IT Hub or Master Administrator privileges are required for this action.',
      });
    }
    return next();
  });
}

// ============================================================================
// SERVER HEALTH CHECK
// ============================================================================

app.get('/api/health', (_req, res) => {
  return res.json({
    ok: true,
    service: 'ikqa-portal-server',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
  });
});

// ============================================================================
// GEMINI AI CLIENT & GROUNDING HELPERS
// ============================================================================

let aiInstance: GoogleGenAI | null = null;
function getGenAI(): GoogleGenAI {
  if (!aiInstance) {
    aiInstance = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY || 'missing-api-key',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiInstance;
}

function getAllCombinedDocuments(clientCustomDocs?: any[]): any[] {
  const customMap = new Map<string, any>();
  for (const doc of portalStore.customDocuments) {
    if (doc && doc.code) {
      customMap.set(String(doc.code).toUpperCase(), doc);
    }
  }
  if (Array.isArray(clientCustomDocs)) {
    for (const doc of clientCustomDocs) {
      if (doc && doc.code) {
        customMap.set(String(doc.code).toUpperCase(), doc);
      }
    }
  }
  return [...INITIAL_FOOD_SAFETY_DOCUMENTS, ...Array.from(customMap.values())];
}

function buildDocumentsGroundingBrief(allDocs: any[]): string {
  return allDocs
    .map((doc: any) => {
      const takeaways = (doc.keyTakeaways || []).map((t: any) => `  * ${t}`).join('\n');
      const rules = (doc.quickRules || [])
        .map((r: any) => `  * [${String(r.type || 'info').toUpperCase()}] ${r.title}: ${r.rule}`)
        .join('\n');
      const sectionsBrief = (doc.sections || [])
        .map((s: any) => {
          const bullets =
            s.bulletPoints && s.bulletPoints.length > 0
              ? `\n    - ${s.bulletPoints.join('\n    - ')}`
              : '';
          return `  - ${s.title}: ${s.content}${bullets}`;
        })
        .join('\n');
      const tablesBrief =
        doc.tables && doc.tables.length > 0
          ? `  Tables:\n` +
            doc.tables
              .map(
                (t: any) =>
                  `    Table "${t.title}": ${(t.headers || []).join(' | ')} -> ${(t.rows || [])
                    .map((r: any) => r.join(' / '))
                    .slice(0, 5)
                    .join('; ')}`
              )
              .join('\n')
          : '';

      return `### DOCUMENT: ${doc.code} - ${doc.title}${doc.isCustom ? ' [MASTER ACCOUNT UPLOADED]' : ''}
* Type: ${String(doc.type || 'sop').toUpperCase()} | Category: ${doc.category} | Rev: ${doc.revision} | Effective: ${doc.effectiveDate}
* Official Summary: ${doc.summary}
* Key Takeaways:
${takeaways}
* Quick Critical Rules:
${rules}
* Key Policy Sections & Procedures:
${sectionsBrief}
${tablesBrief}
* Signatories: Prepared by ${doc.signatories?.preparedBy || 'L&D Master Account'}, Reviewed by ${
        doc.signatories?.reviewedBy?.join(', ') || 'QA/SCM/HR/VP'
      }, Approved by ${doc.signatories?.approvedBy || 'Jack Julius Tiu (President)'}
----------------------------------------`;
    })
    .join('\n\n');
}

function formatDocumentDirectAnswer(doc: any): string {
  const takeaways = (doc.keyTakeaways || []).map((t: any) => `* ${t}`).join('\n');
  const rules = (doc.quickRules || [])
    .map((r: any) => `* **[${String(r.type || 'info').toUpperCase()}] ${r.title}:** ${r.rule}`)
    .join('\n');
  const sectionsText = (doc.sections || [])
    .slice(0, 5)
    .map((s: any) => `* **${s.title}:** ${s.content}`)
    .join('\n');
  return `### **${doc.code}: ${doc.title}**${doc.isCustom ? ' *(Master Uploaded)*' : ''}
* **Type:** ${String(doc.type || 'sop').toUpperCase()} | **Category:** ${doc.category} | **Revision:** ${doc.revision}
* **Summary:** ${doc.summary}

#### **Core Requirements & Key Takeaways:**
${takeaways || sectionsText}

${rules ? `#### **Mandatory Control Rules:**\n${rules}\n` : ''}
* **Authorized Signatories:** Prepared by ${doc.signatories?.preparedBy || 'L&D Master Account'}, Approved by ${
    doc.signatories?.approvedBy || 'Jack Julius Tiu (President)'
  }.`;
}

function getRuleFallbackAnswer(
  query: any,
  _contextDocTitle?: any,
  _contextDocContent?: any,
  customDocs?: any[]
): string {
  const q = String(query || '').toLowerCase().trim();
  const allDocs = getAllCombinedDocuments(customDocs);
  const customUploadedList = allDocs.filter((d: any) => d.isCustom);

  for (const cDoc of customUploadedList) {
    const codeMatch = q.includes(String(cDoc.code || '').toLowerCase());
    const titleWords = String(cDoc.title || '')
      .toLowerCase()
      .split(/\s+/)
      .filter((w: string) => w.length > 3);
    const titleHit = titleWords.some((w: string) => q.includes(w));
    const tagHit = (cDoc.tags || []).some(
      (t: any) => String(t).length > 2 && q.includes(String(t).toLowerCase())
    );
    if (codeMatch || titleHit || tagHit) {
      return formatDocumentDirectAnswer(cDoc);
    }
  }

  if (/^(hi|hello|hey|good morning|good afternoon|good evening|who are you)/i.test(q)) {
    const customNote =
      customUploadedList.length > 0
        ? ` plus **${customUploadedList.length} Master-Uploaded custom document(s)** (${customUploadedList
            .map((d: any) => d.code)
            .join(', ')})`
        : '';
    return `Hello! I am your **L&D Virtual Support** for **Jiangnan Hotpot / Imperial Kitchen Group Inc.**

I cover all **${allDocs.length} official documents** (Station Checklist **JNLD-CHK-FOH-REC-001 Receptionist Task Checklist**, RA 10611 Food Safety Act of 2013, 21 Company Policies IKQAP#001–#021, and 12 SOPs IKQA-SOP#001–#012${customNote}). How can I help you today?`;
  }

  if (
    q.includes('receptionist') ||
    q.includes('jnld-chk-foh-rec-001') ||
    q.includes('rec-001') ||
    q.includes('station checklist') ||
    q.includes('ni hao') ||
    q.includes('899') ||
    q.includes('999') ||
    q.includes('birthday') ||
    q.includes('senior') ||
    q.includes('pwd') ||
    q.includes('mushroom soup') ||
    q.includes('leftover') ||
    q.includes('outside food') ||
    q.includes('waiver') ||
    q.includes('bill out')
  ) {
    return `### **Receptionist Task Checklist (JNLD-CHK-FOH-REC-001, Version 2)**
* **I. Initial Greeting (Task 1.1):** Greet every guest warmly: *"Ni Hao! Welcome to Jiang Nan! Is this your first time dining with us po?"* (Reply *"Welcome back po!"* if returning, or *"Welcome po!"* if first-time).
* **II. Guest Details & Waitlist (Tasks 2.1–2.2):** Confirm guest name, number of diners (pax), and preferred mode of payment (**Cash, Credit Card, Debit Card, or GCash**). Check table availability with the assigned Server.
* **III. Service & Menu Introduction (Tasks 3.1–3.5):**
  - **Dine-In Package Rates:** Always lead with the **Hotpot with Grill Package**: **₱899/person on Weekdays (+5% service charge)** and **₱999/person on Weekends (+5% service charge)**.
  - **Hotpot-Only Rate (State ONLY if asked):** Weekdays: Hotpot **₱699**, Grill **₱200** (Package ₱899). Weekends: Hotpot **₱799**, Grill **₱200** (Package ₱999).
  - **Premium Meat Upgrade:** **+₱200 per person**.
  - **Allergens (Task 3.5):** Ask about food allergies, consult the **Allergen Guide**, and **write specific allergen info on the Bill Out form**.
* **IV. Promotions (Tasks 4.1–4.2):**
  - **Birthday Promo:** **Exact Birthday Today** = **4 paying guests + celebrant FREE**; **Within Birth Month** = **5 paying guests + celebrant FREE** (valid ID required).
  - **Senior Citizen & PWD Discount:** Only the **12% VAT component is deducted** from the total bill.
* **V. Dining & Ordering (Tasks 5.1–5.3):**
  - **Soup Selection:** **All soup bases are pork-based EXCEPT Mushroom Soup**. Up to **two (2) soup flavors per table**.
  - **Initial Order:** Up to **three (3) plates of meat** initially; unlimited desserts and beverages.
* **VI. Dining Guidelines (Task 6.1):** **2-hour** dining time; **No Leftover Policy** (**₱1,000 charge**); Outside Food requires the **Updated Outside Food Waiver Form**.`;
  }

  const sopCodeMatch = q.match(/sop[#\s\-_]*0*(\d{1,3})/i);
  const policyCodeMatch = q.match(/(?:policy|ikqap)[#\s\-_]*0*(\d{1,3})/i);

  if (sopCodeMatch) {
    const sopNum = parseInt(sopCodeMatch[1], 10);
    const targetCode = `IKQA-SOP#${sopNum.toString().padStart(3, '0')}`;
    const matchedDoc = allDocs.find(
      (d: any) => String(d.code).toUpperCase() === targetCode.toUpperCase()
    );
    if (matchedDoc) return formatDocumentDirectAnswer(matchedDoc);
  }

  if (policyCodeMatch) {
    const policyNum = parseInt(policyCodeMatch[1], 10);
    const targetCode = `IKQAP#${policyNum.toString().padStart(3, '0')}`;
    const matchedDoc = allDocs.find(
      (d: any) => String(d.code).toUpperCase() === targetCode.toUpperCase()
    );
    if (matchedDoc) return formatDocumentDirectAnswer(matchedDoc);
  }

  const keywordDoc = allDocs.find((d: any) => {
    const codeStr = String(d.code || '').toLowerCase();
    const titleStr = String(d.title || '').toLowerCase();
    const codeMatch = codeStr.includes(q) || q.includes(codeStr);
    const titleMatch = titleStr.includes(q);
    const tagMatch = (d.tags || []).some((t: any) => q.includes(String(t).toLowerCase()));
    return codeMatch || titleMatch || tagMatch;
  });

  if (keywordDoc) return formatDocumentDirectAnswer(keywordDoc);

  return `### **Imperial Kitchen Group Compliance Guidance**
Covering all **${allDocs.length} documents** in the L&D Training Hub:
* **Receptionist Station Checklist (JNLD-CHK-FOH-REC-001):** Hotpot + Grill (**₱899 Weekday / ₱999 Weekend + 5% SC**), Birthday (4 vs 5 paying), Senior 12% VAT deduction, Mushroom Soup non-pork, 2-hr dining limit & ₱1,000 leftover fee.
* **Cold Storage & Danger Zone:** ≤4°C chillers, ≤-18°C freezers; 15-Minute Intake Rule; Never exceed 1 hour in Danger Zone (5°C to 60°C).
* **Sanitation & Hygiene:** 40–60 second handwashing + Restroom Double Wash (IKQA-SOP#001); beard snoods >1.25cm (IKQA-SOP#002); no personal phones on prep line (IKQA-SOP#008).
* **Hardware Matrix:** Red (raw meat), Yellow (poultry), Blue (seafood), Green (produce), Brown (dairy/cooked), White (allergens). Towels: Blue (FOH), Yellow (sink), Green (kitchen), White (wares), Red (restroom).
* **Storage & Inventory:** FEFO strictly overrides FIFO (IKQA-SOP#004); 48-hr near expiry prioritization.`;
}

// ============================================================================
// AUTHENTICATION, FIRST-RUN BOOTSTRAP & SESSION ENDPOINTS
// ============================================================================

// 0. First-Run Admin Bootstrap Status (safe public metadata, never exposes secrets)
app.get('/api/auth/bootstrap-status', (_req, res) => {
  const itAcc = portalStore.accounts.find((a: any) => a.uid === IT_ACCOUNT_INFO.uid);
  return res.json({
    needsMasterSetup: isMasterBootstrapNeeded(),
    needsItSetup: !itAcc || !itAcc.passwordHash,
    masterEmail: MASTER_ACCOUNT_INFO.email,
    masterUsername: MASTER_ACCOUNT_INFO.username,
    itEmail: IT_ACCOUNT_INFO.email,
    itUsername: IT_ACCOUNT_INFO.username,
  });
});

// 0b. One-Time First-Run Admin Setup / Claim (permanently disabled once Master password is set)
app.post('/api/auth/bootstrap-claim', (req, res) => {
  if (!isMasterBootstrapNeeded()) {
    return res.status(409).json({
      error: 'Administrator password has already been initialized. Please sign in with your credentials.',
    });
  }

  const { masterPassword, itPassword } = req.body || {};
  const cleanMasterPw = typeof masterPassword === 'string' ? masterPassword.trim() : '';
  const cleanItPw = typeof itPassword === 'string' ? itPassword.trim() : '';

  if (cleanMasterPw.length < 8) {
    return res.status(400).json({
      error: 'Master Administrator password must be at least 8 characters long.',
    });
  }
  if (cleanItPw && cleanItPw.length < 8) {
    return res.status(400).json({
      error: 'IT Hub Administrator password must be at least 8 characters long if provided.',
    });
  }

  let masterAcc = portalStore.accounts.find((a: any) => a.uid === MASTER_ACCOUNT_INFO.uid);
  if (!masterAcc) {
    masterAcc = buildDefaultPortalStore().accounts[0];
    portalStore.accounts.unshift(masterAcc);
  }
  masterAcc.passwordHash = hashPassword(cleanMasterPw);
  masterAcc.role = 'master';
  masterAcc.status = 'approved';
  masterAcc.updatedAt = new Date().toISOString();

  if (cleanItPw) {
    let itAcc = portalStore.accounts.find((a: any) => a.uid === IT_ACCOUNT_INFO.uid);
    if (!itAcc) {
      itAcc = buildDefaultPortalStore().accounts[1];
      portalStore.accounts.push(itAcc);
    }
    itAcc.passwordHash = hashPassword(cleanItPw);
    itAcc.role = 'it';
    itAcc.status = 'approved';
    itAcc.updatedAt = new Date().toISOString();
  }

  savePortalStore();
  const token = signSessionToken(masterAcc);
  return res.json({
    user: sanitizeAccount(masterAcc),
    token,
  });
});

// 1. Direct Sign-In (Strict scrypt password verification — ZERO empty/default/case-insensitive bypasses)
app.post('/api/auth/login', (req, res) => {
  const { identifier, password } = req.body || {};
  if (typeof identifier !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Email/Username and Password are required.' });
  }

  const cleanId = identifier.trim().toLowerCase();
  const cleanPw = password.trim();
  if (!cleanId || !cleanPw) {
    return res.status(400).json({ error: 'Email/Username and Password are required.' });
  }

  // Resolve target account cleanly by email, uid, or reserved admin username alias
  let matched = portalStore.accounts.find((a: any) => {
    const accEmail = String(a.email || '').trim().toLowerCase();
    const accUid = String(a.uid || '').trim().toLowerCase();
    if (accEmail === cleanId || accUid === cleanId) return true;
    if (
      a.uid === MASTER_ACCOUNT_INFO.uid &&
      (cleanId === MASTER_ACCOUNT_INFO.username.toLowerCase() ||
        cleanId === MASTER_ACCOUNT_INFO.ownerEmail.toLowerCase())
    ) {
      return true;
    }
    if (a.uid === IT_ACCOUNT_INFO.uid && cleanId === IT_ACCOUNT_INFO.username.toLowerCase()) {
      return true;
    }
    return false;
  });

  if (!matched) {
    return res.status(401).json({
      error: 'Invalid credentials. Verify your Email/ID and password.',
    });
  }

  // Strictly reject if account has NO stored password hash (no bypass for empty passwords)
  if (!matched.passwordHash || !verifyPassword(cleanPw, matched.passwordHash)) {
    return res.status(401).json({
      error: 'Invalid credentials. Verify your Email/ID and password.',
    });
  }

  const token = signSessionToken(matched);
  return res.json({
    user: sanitizeAccount(matched),
    token,
  });
});

// 2. Staff Self-Registration (Strictly least-privilege: staff + pending only, NEVER overwrites existing accounts)
app.post('/api/auth/register', (req, res) => {
  const { email, password, displayName, position, branch, ndaSignature } = req.body || {};
  if (typeof email !== 'string' || typeof displayName !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Full Name, Email, and Password are required.' });
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanName = displayName.trim().slice(0, 120);
  const cleanPw = password.trim();

  if (!cleanEmail || !cleanEmail.includes('@') || cleanEmail.length > 254) {
    return res.status(400).json({ error: 'Please provide a valid company or personal email address.' });
  }
  if (cleanName.length < 2) {
    return res.status(400).json({ error: 'Please provide your Full Name.' });
  }
  if (cleanPw.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
  }

  const cleanSig = String(ndaSignature || '').trim().toUpperCase();
  if (cleanSig !== 'I AGREE') {
    return res.status(400).json({
      error: 'You must manually type "I AGREE" to accept the Confidentiality Agreement before creating an account.',
    });
  }

  // Never allow registering reserved admin emails or overwriting an existing account
  const deterministicUid = `user-${cleanEmail.replace(/[^a-z0-9]/g, '-').slice(0, 90)}`;
  const existing = portalStore.accounts.find(
    (a: any) =>
      a.email.toLowerCase() === cleanEmail ||
      a.uid === deterministicUid ||
      cleanEmail === MASTER_ACCOUNT_INFO.email ||
      cleanEmail === IT_ACCOUNT_INFO.email
  );
  if (existing) {
    return res.status(409).json({
      error: 'An account with this email already exists. Please sign in or contact your Master Administrator.',
    });
  }

  const nowIso = new Date().toISOString();
  const newAccount = {
    uid: deterministicUid,
    email: cleanEmail,
    passwordHash: hashPassword(cleanPw),
    displayName: cleanName,
    position: String(position || 'Restaurant Staff').trim().slice(0, 120),
    branch: String(branch || 'Jiangnan Hotpot - SM Mall of Asia').trim().slice(0, 160),
    role: 'staff' as const,
    status: 'pending' as const,
    ndaAccepted: true,
    ndaSignature: 'I AGREE',
    ndaAcceptedAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
    authProvider: 'staff_credentials',
  };

  portalStore.accounts.push(newAccount);
  savePortalStore();

  const token = signSessionToken(newAccount);
  return res.status(201).json({
    user: sanitizeAccount(newAccount),
    token,
  });
});

// 3. Verified Google Sign-In Sync (Verifies Firebase ID token server-side via Google Identity Toolkit)
app.post('/api/auth/google-sync', async (req, res) => {
  const { idToken, position, branch } = req.body || {};
  if (!idToken || typeof idToken !== 'string' || !idToken.trim()) {
    return res.status(400).json({ error: 'Verified Google Sign-In token is required.' });
  }
  if (!FIREBASE_WEB_API_KEY) {
    return res.status(503).json({
      error: 'Google Sign-In verification is not configured on this server.',
    });
  }

  try {
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: idToken.trim() }),
      }
    );

    if (!verifyRes.ok) {
      return res.status(401).json({ error: 'Invalid or expired Google Sign-In token.' });
    }

    const verifyData = (await verifyRes.json()) as any;
    const fbUser = Array.isArray(verifyData?.users) ? verifyData.users[0] : null;
    if (!fbUser || !fbUser.localId || !fbUser.email) {
      return res.status(401).json({ error: 'Could not verify Google account identity.' });
    }
    if (fbUser.emailVerified !== true) {
      return res.status(403).json({ error: 'Your Google email address must be verified to sign in.' });
    }

    const verifiedUid = String(fbUser.localId);
    const verifiedEmail = String(fbUser.email).trim().toLowerCase();
    const verifiedName = String(fbUser.displayName || verifiedEmail.split('@')[0]).slice(0, 120);
    const isVerifiedOwner = verifiedEmail === MASTER_ACCOUNT_INFO.ownerEmail.toLowerCase();

    let acc = portalStore.accounts.find(
      (a: any) => a.uid === verifiedUid || a.email.toLowerCase() === verifiedEmail
    );

    if (!acc) {
      const nowIso = new Date().toISOString();
      acc = {
        uid: verifiedUid,
        email: verifiedEmail,
        passwordHash: '', // Google-only account; cannot be logged into via password unless set by admin
        displayName: verifiedName,
        position: isVerifiedOwner
          ? MASTER_ACCOUNT_INFO.position
          : String(position || 'Kitchen / Service Staff').trim().slice(0, 120),
        branch: isVerifiedOwner
          ? MASTER_ACCOUNT_INFO.branch
          : String(branch || 'Jiangnan Hotpot - SM Mall of Asia').trim().slice(0, 160),
        role: isVerifiedOwner ? 'master' : 'staff',
        status: isVerifiedOwner ? 'approved' : 'pending',
        ndaAccepted: true,
        ndaSignature: 'I AGREE',
        ndaAcceptedAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
        authProvider: 'google',
      };
      portalStore.accounts.push(acc);
      savePortalStore();
    } else if (isVerifiedOwner && (acc.role !== 'master' || acc.status !== 'approved')) {
      acc.role = 'master';
      acc.status = 'approved';
      acc.updatedAt = new Date().toISOString();
      savePortalStore();
    }

    const token = signSessionToken(acc);
    return res.json({
      user: sanitizeAccount(acc),
      token,
    });
  } catch (err) {
    console.error('Google token verification failed:', err);
    return res.status(502).json({ error: 'Failed to verify Google Sign-In token.' });
  }
});

// 4. Current Authenticated Session Profile
app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  return res.json({ user: sanitizeAccount(req.authUser) });
});

// 4b. Sign Out & Revoke Current Session Token
app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  if (req.authPayload?.jti) {
    revokedTokenIds.add(req.authPayload.jti);
  }
  return res.json({ ok: true });
});

// 4c. Change Own Password (requires current password verification)
app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res) => {
  const { currentPassword, newPassword } = req.body || {};
  const cleanCurrent = typeof currentPassword === 'string' ? currentPassword.trim() : '';
  const cleanNew = typeof newPassword === 'string' ? newPassword.trim() : '';

  if (cleanNew.length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters long.' });
  }

  const acc = req.authUser;
  if (acc.passwordHash && !verifyPassword(cleanCurrent, acc.passwordHash)) {
    return res.status(401).json({ error: 'Current password is incorrect.' });
  }

  acc.passwordHash = hashPassword(cleanNew);
  acc.updatedAt = new Date().toISOString();
  savePortalStore();
  return res.json({ ok: true, user: sanitizeAccount(acc) });
});

// 5. Get Single Account Status (Authenticated: own account OR Master/IT admin only)
app.get('/api/auth/status/:uid', requireAuth, (req: AuthedRequest, res) => {
  const { uid } = req.params;
  const emailQuery = String(req.query.email || '').trim().toLowerCase();
  const isSelfRequest =
    req.authUser.uid === uid ||
    req.authUser.email.toLowerCase() === String(uid).toLowerCase() ||
    (emailQuery && req.authUser.email.toLowerCase() === emailQuery);
  const isAdmin = req.authUser.role === 'master' || req.authUser.role === 'it';

  if (!isSelfRequest && !isAdmin) {
    return res.status(403).json({ error: 'Forbidden. You may only check your own account status.' });
  }

  const acc = isSelfRequest
    ? req.authUser
    : portalStore.accounts.find(
        (a: any) =>
          a.uid === uid ||
          a.email.toLowerCase() === String(uid).toLowerCase() ||
          (emailQuery && a.email.toLowerCase() === emailQuery)
      );

  if (!acc) {
    return res.status(404).json({ error: 'Account not found.' });
  }
  return res.json({ user: sanitizeAccount(acc) });
});

// 6. List All Accounts (Master or IT Administrator ONLY)
app.get('/api/auth/accounts', requireItOrMaster, (_req: AuthedRequest, res) => {
  return res.json({
    accounts: portalStore.accounts.map(sanitizeAccount),
  });
});

// 7. Admin Create / Approve / Reject / Update Role & Profile (Master or IT with strict privilege checks)
const handleAdminAccountUpdate = (req: AuthedRequest, res: express.Response) => {
  const actor = req.authUser;
  const isActorMaster = actor.role === 'master';

  const {
    targetUid,
    targetEmail,
    email,
    password,
    displayName,
    position,
    branch,
    ndaSignature,
    targetUser,
    status,
    role,
    examReadinessStatus,
    reviewQuizScore,
    reviewQuizTotal,
    reviewQuizPercentage,
    reviewQuizCompletedAt,
  } = req.body || {};

  const cleanEmail = String(targetEmail || email || targetUser?.email || '').trim().toLowerCase();
  let acc = portalStore.accounts.find(
    (a: any) =>
      (targetUid && a.uid === targetUid) ||
      (cleanEmail && a.email.toLowerCase() === cleanEmail)
  );

  // Prevent non-master (IT) from creating/modifying Master accounts or escalating anyone to Master
  if (!isActorMaster) {
    if (role === 'master' || acc?.role === 'master') {
      return res.status(403).json({
        error: 'Forbidden. Only a Master Administrator can create or modify Master accounts.',
      });
    }
  }

  // Create new account via Admin provisioning
  if (!acc && cleanEmail) {
    const cleanNewPw = typeof password === 'string' ? password.trim() : '';
    if (cleanNewPw.length < 8) {
      return res.status(400).json({
        error: 'A temporary password of at least 8 characters is required when provisioning a new account.',
      });
    }

    const nowIso = new Date().toISOString();
    const resolvedRole: 'master' | 'it' | 'staff' =
      role === 'master' && isActorMaster ? 'master' : role === 'it' ? 'it' : 'staff';
    const resolvedStatus: 'pending' | 'approved' | 'rejected' =
      resolvedRole === 'master' || resolvedRole === 'it'
        ? 'approved'
        : status === 'pending' || status === 'rejected'
        ? status
        : 'approved';

    acc = {
      uid:
        (typeof targetUid === 'string' && targetUid.trim()) ||
        `user-${cleanEmail.replace(/[^a-z0-9]/g, '-').slice(0, 90)}`,
      email: cleanEmail,
      passwordHash: hashPassword(cleanNewPw),
      displayName: String(displayName || targetUser?.displayName || cleanEmail.split('@')[0])
        .trim()
        .slice(0, 120),
      position: String(position || targetUser?.position || 'Restaurant Staff')
        .trim()
        .slice(0, 120),
      branch: String(branch || targetUser?.branch || 'Jiangnan Hotpot - SM Mall of Asia')
        .trim()
        .slice(0, 160),
      role: resolvedRole,
      status: resolvedStatus,
      ndaAccepted: true,
      ndaSignature: ndaSignature || 'I AGREE',
      ndaAcceptedAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
      authProvider: resolvedRole === 'it' ? 'it_credentials' : 'staff_credentials',
    };
    portalStore.accounts.push(acc);
    savePortalStore();
    return res.json({
      user: sanitizeAccount(acc),
      accounts: portalStore.accounts.map(sanitizeAccount),
    });
  }

  if (!acc) {
    return res.status(404).json({ error: 'Target account not found.' });
  }

  if (typeof password === 'string' && password.trim()) {
    if (password.trim().length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    }
    acc.passwordHash = hashPassword(password.trim());
  }
  if (typeof displayName === 'string' && displayName.trim()) {
    acc.displayName = displayName.trim().slice(0, 120);
  }
  if (typeof position === 'string' && position.trim()) {
    acc.position = position.trim().slice(0, 120);
  }
  if (typeof branch === 'string' && branch.trim()) {
    acc.branch = branch.trim().slice(0, 160);
  }
  if (status && ['pending', 'approved', 'rejected'].includes(status)) {
    // Master account cannot be locked out of approved state
    if (acc.uid !== MASTER_ACCOUNT_INFO.uid) {
      acc.status = status;
    }
  }
  if (role && ['master', 'it', 'staff'].includes(role)) {
    if (acc.uid !== MASTER_ACCOUNT_INFO.uid) {
      acc.role = role === 'master' && !isActorMaster ? acc.role : role;
      if (acc.role === 'master' || acc.role === 'it') {
        acc.status = 'approved';
      }
    }
  }
  if (examReadinessStatus === 'ready_for_head_office_exam' || examReadinessStatus === 'not_started') {
    acc.examReadinessStatus = examReadinessStatus;
  }
  if (typeof reviewQuizScore === 'number') acc.reviewQuizScore = reviewQuizScore;
  if (typeof reviewQuizTotal === 'number') acc.reviewQuizTotal = reviewQuizTotal;
  if (typeof reviewQuizPercentage === 'number') acc.reviewQuizPercentage = reviewQuizPercentage;
  if (typeof reviewQuizCompletedAt === 'string') acc.reviewQuizCompletedAt = reviewQuizCompletedAt;

  acc.updatedAt = new Date().toISOString();
  savePortalStore();

  return res.json({
    user: sanitizeAccount(acc),
    accounts: portalStore.accounts.map(sanitizeAccount),
  });
};

app.post('/api/auth/approve', requireItOrMaster, handleAdminAccountUpdate);
app.post('/api/auth/update-profile', requireItOrMaster, handleAdminAccountUpdate);

// 8. Delete Account (Master Administrator ONLY)
app.delete('/api/auth/accounts/:uid', requireMaster, (req: AuthedRequest, res) => {
  const { uid } = req.params;
  if (uid === MASTER_ACCOUNT_INFO.uid || uid === req.authUser.uid) {
    return res.status(400).json({ error: 'Cannot delete the primary Master Administrator account.' });
  }
  const target = portalStore.accounts.find((a: any) => a.uid === uid);
  if (!target) {
    return res.status(404).json({ error: 'Account not found.' });
  }
  if (target.role === 'master') {
    return res.status(403).json({ error: 'Master Administrator accounts cannot be deleted.' });
  }
  portalStore.accounts = portalStore.accounts.filter((a: any) => a.uid !== uid);
  if (portalStore.userProgress && portalStore.userProgress[uid]) {
    delete portalStore.userProgress[uid];
  }
  savePortalStore();
  return res.json({ accounts: portalStore.accounts.map(sanitizeAccount) });
});

// ============================================================================
// PER-USER SERVER-SYNCED SOP SIGN-OFFS, BOOKMARKS & BRANCH COMPLIANCE MATRIX
// ============================================================================

function ensureUserProgressEntry(uid: string) {
  if (!portalStore.userProgress || typeof portalStore.userProgress !== 'object') {
    portalStore.userProgress = {};
  }
  const existing = portalStore.userProgress[uid];
  if (existing && typeof existing === 'object') {
    if (!existing.acknowledgments || typeof existing.acknowledgments !== 'object') {
      existing.acknowledgments = {};
    }
    if (!Array.isArray(existing.bookmarks)) {
      existing.bookmarks = [];
    }
    return existing;
  }
  const created = {
    uid,
    acknowledgments: {},
    bookmarks: [],
    updatedAt: new Date().toISOString(),
  };
  portalStore.userProgress[uid] = created;
  return created;
}

function sanitizeUserProgress(entry: any) {
  return {
    uid: String(entry.uid || ''),
    acknowledgments:
      entry.acknowledgments && typeof entry.acknowledgments === 'object'
        ? entry.acknowledgments
        : {},
    bookmarks: Array.isArray(entry.bookmarks) ? entry.bookmarks : [],
    updatedAt: String(entry.updatedAt || new Date().toISOString()),
  };
}

// Get current signed-in user's server-synced SOP acknowledgments & bookmarks
app.get('/api/user-progress/me', requireApproved, (req: AuthedRequest, res) => {
  const entry = ensureUserProgressEntry(req.authUser.uid);
  return res.json(sanitizeUserProgress(entry));
});

// Record or withdraw a revision-locked SOP acknowledgment (strictly for caller's own UID)
app.post('/api/user-progress/acknowledge', requireApproved, (req: AuthedRequest, res) => {
  const { docId, docCode, revision, acknowledged } = req.body || {};
  const cleanDocId = String(docId || '').trim();
  const forbiddenKeys = new Set(['__proto__', 'constructor', 'prototype']);
  if (
    !cleanDocId ||
    cleanDocId.length > 128 ||
    forbiddenKeys.has(cleanDocId) ||
    !/^[a-zA-Z0-9._\-# ]+$/.test(cleanDocId)
  ) {
    return res.status(400).json({ error: 'A valid document ID is required.' });
  }

  const parsedRev = Number(revision);
  if (!Number.isFinite(parsedRev) || parsedRev < 1 || parsedRev > 999) {
    return res.status(400).json({ error: 'A valid document revision (1-999) is required.' });
  }

  const shouldAck = acknowledged !== false;
  const entry = ensureUserProgressEntry(req.authUser.uid);

  if (shouldAck) {
    if (
      !entry.acknowledgments[cleanDocId] &&
      Object.keys(entry.acknowledgments).length >= 500
    ) {
      return res.status(400).json({ error: 'Maximum acknowledgment record limit reached.' });
    }
    entry.acknowledgments[cleanDocId] = {
      docId: cleanDocId,
      docCode: String(docCode || '').trim().slice(0, 64) || undefined,
      revision: Math.floor(parsedRev),
      acknowledgedAt: new Date().toISOString(),
    };
  } else {
    delete entry.acknowledgments[cleanDocId];
  }

  entry.updatedAt = new Date().toISOString();
  savePortalStore();
  return res.json(sanitizeUserProgress(entry));
});

// Toggle a shift bookmark for the signed-in user (strictly for caller's own UID)
app.post('/api/user-progress/bookmark', requireApproved, (req: AuthedRequest, res) => {
  const { docId, bookmarked } = req.body || {};
  const cleanDocId = String(docId || '').trim();
  const forbiddenKeys = new Set(['__proto__', 'constructor', 'prototype']);
  if (
    !cleanDocId ||
    cleanDocId.length > 128 ||
    forbiddenKeys.has(cleanDocId) ||
    !/^[a-zA-Z0-9._\-# ]+$/.test(cleanDocId)
  ) {
    return res.status(400).json({ error: 'A valid document ID is required.' });
  }

  const entry = ensureUserProgressEntry(req.authUser.uid);
  const currentSet = new Set<string>(entry.bookmarks);
  if (bookmarked === true) {
    if (currentSet.size >= 500 && !currentSet.has(cleanDocId)) {
      return res.status(400).json({ error: 'Maximum bookmark limit reached.' });
    }
    currentSet.add(cleanDocId);
  } else {
    currentSet.delete(cleanDocId);
  }
  entry.bookmarks = Array.from(currentSet);
  entry.updatedAt = new Date().toISOString();
  savePortalStore();
  return res.json(sanitizeUserProgress(entry));
});

// Per-branch SOP compliance overview for Master Administrator & IT Hub
app.get('/api/compliance/overview', requireItOrMaster, (_req: AuthedRequest, res) => {
  const records = portalStore.accounts.map((acc: any) => {
    const safe = sanitizeAccount(acc);
    const prog = portalStore.userProgress?.[safe.uid];
    const acknowledgments =
      prog && prog.acknowledgments && typeof prog.acknowledgments === 'object'
        ? prog.acknowledgments
        : {};
    return {
      uid: safe.uid,
      email: safe.email,
      displayName: safe.displayName,
      position: safe.position,
      branch: safe.branch,
      role: safe.role,
      status: safe.status,
      acknowledgments,
      updatedAt: prog?.updatedAt || safe.updatedAt,
    };
  });
  return res.json({ records, generatedAt: new Date().toISOString() });
});

// ============================================================================
// PROTECTED CONFIDENTIAL SOP / POLICY / CHECKLIST PDF SERVING
// ============================================================================

app.get('/api/documents/pdf/:filename', requireApproved, (req: AuthedRequest, res) => {
  const rawName = String(req.params.filename || '').trim();
  // Strict filename allowlist: no path separators, no traversal, .pdf extension only
  if (
    !rawName ||
    rawName.includes('/') ||
    rawName.includes('\\') ||
    rawName.includes('..') ||
    rawName.includes('\0') ||
    !/^[a-zA-Z0-9._\-\(\) ]+\.pdf$/i.test(rawName)
  ) {
    return res.status(400).json({ error: 'Invalid document filename.' });
  }

  const resolvedPath = path.resolve(PRIVATE_PDF_DIR, rawName);
  const confinedPrefix = PRIVATE_PDF_DIR.endsWith(path.sep)
    ? PRIVATE_PDF_DIR
    : PRIVATE_PDF_DIR + path.sep;

  if (!resolvedPath.startsWith(confinedPrefix)) {
    return res.status(403).json({ error: 'Access denied.' });
  }

  if (!fs.existsSync(resolvedPath) || !fs.statSync(resolvedPath).isFile()) {
    return res.status(404).json({ error: 'Confidential document not found.' });
  }

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${rawName.replace(/"/g, '')}"`);
  res.setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  return res.sendFile(resolvedPath);
});

// ============================================================================
// 50-QUESTION SOP REVIEW QUIZ & HEAD OFFICE EXAM READINESS ENDPOINTS
// ============================================================================

app.post('/api/review-quiz/complete', requireApproved, (req: AuthedRequest, res) => {
  const actor = req.authUser;
  const { uid, email, score, totalQuestions, percentage, completedAt } = req.body || {};

  const cleanEmail = String(email || '').trim().toLowerCase();
  const isSelf =
    (!uid && !cleanEmail) ||
    uid === actor.uid ||
    (cleanEmail && cleanEmail === actor.email.toLowerCase());

  if (!isSelf && actor.role !== 'master') {
    return res.status(403).json({ error: 'Forbidden. You can only record your own Review Quiz result.' });
  }

  const acc = isSelf
    ? actor
    : portalStore.accounts.find(
        (a: any) =>
          (uid && a.uid === uid) ||
          (cleanEmail && String(a.email || '').toLowerCase() === cleanEmail)
      );

  if (!acc) {
    return res.status(404).json({ error: 'Staff account not found.' });
  }

  const nowIso = typeof completedAt === 'string' ? completedAt : new Date().toISOString();
  const safeTotal = Math.max(1, Math.min(200, Number(totalQuestions || 50)));
  const safeScore = Math.max(0, Math.min(safeTotal, Number(score ?? safeTotal)));
  const safePct =
    typeof percentage === 'number'
      ? Math.max(0, Math.min(100, Math.round(percentage)))
      : Math.round((safeScore / safeTotal) * 100);

  acc.examReadinessStatus = 'ready_for_head_office_exam';
  acc.reviewQuizScore = safeScore;
  acc.reviewQuizTotal = safeTotal;
  acc.reviewQuizPercentage = safePct;
  acc.reviewQuizCompletedAt = nowIso;
  acc.updatedAt = new Date().toISOString();

  savePortalStore();

  return res.json({
    user: sanitizeAccount(acc),
  });
});

app.post('/api/review-quiz/reset', requireMaster, (req: AuthedRequest, res) => {
  const { uid, email } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();

  const acc = portalStore.accounts.find(
    (a: any) =>
      (uid && a.uid === uid) ||
      (cleanEmail && String(a.email || '').toLowerCase() === cleanEmail)
  );

  if (!acc) {
    return res.status(404).json({ error: 'Staff account not found.' });
  }

  acc.examReadinessStatus = 'not_started';
  delete acc.reviewQuizScore;
  delete acc.reviewQuizTotal;
  delete acc.reviewQuizPercentage;
  delete acc.reviewQuizCompletedAt;
  acc.updatedAt = new Date().toISOString();

  savePortalStore();

  return res.json({
    user: sanitizeAccount(acc),
    accounts: portalStore.accounts.map(sanitizeAccount),
  });
});

// ============================================================================
// IT HUB SYSTEM CONFIGURATION ENDPOINTS (PUBLIC READ OF UI CONFIG, AUTHED WRITE)
// ============================================================================

app.get('/api/it-config', (_req, res) => {
  if (portalStore.itConfig && Array.isArray(portalStore.itConfig.customFeatures)) {
    portalStore.itConfig.customFeatures = portalStore.itConfig.customFeatures.filter(
      (f: any) =>
        f &&
        f.id !== 'feat-it-support-hotline' &&
        !String(f.title || '').toLowerCase().includes('it & pos systems support')
    );
  }
  return res.json({ config: portalStore.itConfig || null });
});

app.post('/api/it-config', requireItOrMaster, (req: AuthedRequest, res) => {
  const { config } = req.body || {};
  if (!config || typeof config !== 'object') {
    return res.status(400).json({ error: 'Valid IT configuration object is required.' });
  }
  const sanitizedCustomFeatures = Array.isArray(config.customFeatures)
    ? config.customFeatures.filter(
        (f: any) =>
          f &&
          f.id !== 'feat-it-support-hotline' &&
          !String(f.title || '').toLowerCase().includes('it & pos systems support')
      )
    : undefined;
  portalStore.itConfig = {
    ...(portalStore.itConfig || {}),
    ...config,
    ...(sanitizedCustomFeatures !== undefined ? { customFeatures: sanitizedCustomFeatures } : {}),
    updatedBy: req.authUser.displayName,
    updatedAt: new Date().toISOString(),
  };
  savePortalStore();
  return res.json({ config: portalStore.itConfig });
});

// ============================================================================
// MASTER ACCOUNT DOCUMENT UPLOAD & AI AUTO-INTEGRATION ENDPOINTS
// ============================================================================

const ALLOWED_DOC_TYPES = new Set(['policy', 'sop', 'guide', 'checklist']);
const ALLOWED_DOC_CATEGORIES = new Set([
  'Station Checklists',
  'Corporate & Quality',
  'Temperature & Cold Chain',
  'Allergens & Health',
  'Sanitation & Pest',
  'Receiving & Storage',
  'Operations & Maintenance',
  'Uniform & Visitor',
]);

function normalizeCustomSopDocument(rawDoc: any, actorName: string, existingDoc?: any) {
  const code = String(rawDoc?.code || existingDoc?.code || '').trim().toUpperCase().slice(0, 64);
  const title = String(rawDoc?.title || existingDoc?.title || '').trim().slice(0, 240);
  if (!code || !title) {
    return null;
  }

  const docType = ALLOWED_DOC_TYPES.has(rawDoc?.type)
    ? rawDoc.type
    : existingDoc?.type || 'sop';
  const category = ALLOWED_DOC_CATEGORIES.has(rawDoc?.category)
    ? rawDoc.category
    : existingDoc?.category || 'Corporate & Quality';

  const summary = String(rawDoc?.summary ?? existingDoc?.summary ?? title)
    .trim()
    .slice(0, 4000);

  const keyTakeaways = Array.isArray(rawDoc?.keyTakeaways)
    ? rawDoc.keyTakeaways
        .map((k: any) => String(k || '').trim().slice(0, 400))
        .filter(Boolean)
        .slice(0, 30)
    : existingDoc?.keyTakeaways || [summary.slice(0, 240)];

  const quickRules = Array.isArray(rawDoc?.quickRules)
    ? rawDoc.quickRules
        .filter((r: any) => r && r.title && r.rule)
        .slice(0, 12)
        .map((r: any) => ({
          title: String(r.title).trim().slice(0, 120),
          rule: String(r.rule).trim().slice(0, 500),
          type: r.type === 'critical' || r.type === 'warning' ? r.type : 'info',
        }))
    : existingDoc?.quickRules || [];

  const sections = Array.isArray(rawDoc?.sections) && rawDoc.sections.length > 0
    ? rawDoc.sections.slice(0, 40).map((s: any, idx: number) => ({
        id: String(s?.id || `sec-${idx + 1}`).trim().slice(0, 64),
        title: String(s?.title || s?.heading || `Section ${idx + 1}`).trim().slice(0, 200),
        content: String(s?.content || '').trim().slice(0, 12000),
        ...(Array.isArray(s?.bulletPoints)
          ? {
              bulletPoints: s.bulletPoints
                .map((b: any) => String(b || '').trim().slice(0, 500))
                .filter(Boolean)
                .slice(0, 50),
            }
          : {}),
        ...(Array.isArray(s?.items)
          ? {
              items: s.items
                .map((b: any) => String(b || '').trim().slice(0, 500))
                .filter(Boolean)
                .slice(0, 50),
            }
          : {}),
      }))
    : existingDoc?.sections || [
        {
          id: 'sec-1',
          title: '1. Standard Operating Procedure',
          content: summary,
        },
      ];

  const tags = Array.isArray(rawDoc?.tags)
    ? Array.from(
        new Set(
          rawDoc.tags
            .map((t: any) => String(t || '').trim().slice(0, 48))
            .filter(Boolean)
        )
      ).slice(0, 20)
    : existingDoc?.tags || [category, docType];

  const nowIso = new Date().toISOString();
  const todayLabel = new Date().toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const parsedRev = Number(rawDoc?.revision);
  const revision =
    Number.isFinite(parsedRev) && parsedRev >= 1
      ? Math.min(999, Math.floor(parsedRev))
      : existingDoc?.revision || 1;

  const signatories = {
    preparedBy: String(
      rawDoc?.signatories?.preparedBy || existingDoc?.signatories?.preparedBy || actorName
    )
      .trim()
      .slice(0, 120),
    reviewedBy:
      Array.isArray(rawDoc?.signatories?.reviewedBy) && rawDoc.signatories.reviewedBy.length > 0
        ? rawDoc.signatories.reviewedBy
            .map((r: any) => String(r || '').trim().slice(0, 120))
            .filter(Boolean)
            .slice(0, 8)
        : existingDoc?.signatories?.reviewedBy || ['Quality Assurance Lead'],
    approvedBy: String(
      rawDoc?.signatories?.approvedBy ||
        existingDoc?.signatories?.approvedBy ||
        'Head Office QA & Operations'
    )
      .trim()
      .slice(0, 120),
  };

  const changeHistory =
    Array.isArray(rawDoc?.changeHistory) && rawDoc.changeHistory.length > 0
      ? rawDoc.changeHistory.slice(0, 30).map((ch: any) => ({
          rev: Number(ch?.rev) || 1,
          date: String(ch?.date || todayLabel).trim().slice(0, 48),
          author: String(ch?.author || actorName).trim().slice(0, 120),
          purpose: String(ch?.purpose || 'Document published').trim().slice(0, 300),
        }))
      : existingDoc?.changeHistory || [
          {
            rev: revision,
            date: todayLabel,
            author: actorName,
            purpose: 'Initial publication',
          },
        ];

  return {
    ...(existingDoc || {}),
    ...(rawDoc || {}),
    id: String(existingDoc?.id || rawDoc?.id || `custom-${Date.now()}`).trim().slice(0, 120),
    code,
    title,
    type: docType,
    category,
    revision,
    effectiveDate: String(rawDoc?.effectiveDate || existingDoc?.effectiveDate || todayLabel)
      .trim()
      .slice(0, 64),
    pdfUrl: String(rawDoc?.pdfUrl ?? existingDoc?.pdfUrl ?? '').trim().slice(0, 300),
    summary,
    keyTakeaways,
    quickRules,
    sections,
    tags,
    signatories,
    changeHistory,
    isCustom: true,
    uploadedBy: existingDoc?.uploadedBy || actorName,
    uploadedAt: existingDoc?.uploadedAt || rawDoc?.uploadedAt || nowIso,
    updatedAt: nowIso,
  };
}

app.get('/api/custom-documents', requireApproved, (_req: AuthedRequest, res) => {
  return res.json({ documents: portalStore.customDocuments });
});

app.post('/api/custom-documents', requireMaster, (req: AuthedRequest, res) => {
  const { document } = req.body || {};
  const existingIdx = portalStore.customDocuments.findIndex(
    (d: any) =>
      (document?.id && d.id === document.id) ||
      (document?.code && String(d.code).toUpperCase() === String(document.code).toUpperCase())
  );
  const existingDoc = existingIdx >= 0 ? portalStore.customDocuments[existingIdx] : undefined;
  const normalizedDoc = normalizeCustomSopDocument(document, req.authUser.displayName, existingDoc);

  if (!normalizedDoc) {
    return res.status(400).json({ error: 'Document code and title are required.' });
  }

  if (existingIdx >= 0) {
    portalStore.customDocuments[existingIdx] = normalizedDoc;
  } else {
    portalStore.customDocuments.unshift(normalizedDoc);
  }

  savePortalStore();
  return res.json({
    document: normalizedDoc,
    documents: portalStore.customDocuments,
  });
});

app.put('/api/custom-documents/:id', requireMaster, (req: AuthedRequest, res) => {
  const { id } = req.params;
  const { updates, bumpRevision, revisionPurpose } = req.body || {};
  const existingIdx = portalStore.customDocuments.findIndex(
    (d: any) => d.id === id || String(d.code).toUpperCase() === String(id).toUpperCase()
  );

  if (existingIdx < 0) {
    return res.status(404).json({ error: 'Custom SOP document not found.' });
  }

  const existingDoc = portalStore.customDocuments[existingIdx];
  const nextRevision = bumpRevision
    ? Math.min(999, (Number(existingDoc.revision) || 1) + 1)
    : Number(updates?.revision) || Number(existingDoc.revision) || 1;

  const todayIso = new Date().toISOString().slice(0, 10);
  const existingHistory = Array.isArray(existingDoc.changeHistory) ? existingDoc.changeHistory : [];
  const nextHistory = bumpRevision
    ? [
        ...existingHistory,
        {
          rev: nextRevision,
          date: todayIso,
          author: `${req.authUser.displayName} (${req.authUser.position || 'Master Admin'})`,
          purpose:
            String(revisionPurpose || 'Updated SOP content and compliance rules')
              .trim()
              .slice(0, 300),
        },
      ]
    : existingHistory;

  const normalizedDoc = normalizeCustomSopDocument(
    {
      ...existingDoc,
      ...(updates || {}),
      id: existingDoc.id,
      revision: nextRevision,
      changeHistory: nextHistory,
    },
    req.authUser.displayName,
    existingDoc
  );

  if (!normalizedDoc) {
    return res.status(400).json({ error: 'Valid document code and title are required.' });
  }

  portalStore.customDocuments[existingIdx] = normalizedDoc;
  savePortalStore();
  return res.json({
    document: normalizedDoc,
    documents: portalStore.customDocuments,
  });
});

app.post('/api/custom-documents/import', requireMaster, (req: AuthedRequest, res) => {
  const { documents } = req.body || {};
  if (!Array.isArray(documents) || documents.length === 0) {
    return res.status(400).json({ error: 'A non-empty documents array is required.' });
  }

  const imported: any[] = [];
  for (const rawDoc of documents.slice(0, 25)) {
    const existingIdx = portalStore.customDocuments.findIndex(
      (d: any) =>
        (rawDoc?.id && d.id === rawDoc.id) ||
        (rawDoc?.code && String(d.code).toUpperCase() === String(rawDoc.code).toUpperCase())
    );
    const existingDoc = existingIdx >= 0 ? portalStore.customDocuments[existingIdx] : undefined;
    const normalized = normalizeCustomSopDocument(rawDoc, req.authUser.displayName, existingDoc);
    if (!normalized) continue;

    if (existingIdx >= 0) {
      portalStore.customDocuments[existingIdx] = normalized;
    } else {
      portalStore.customDocuments.unshift(normalized);
    }
    imported.push(normalized);
  }

  if (imported.length === 0) {
    return res.status(400).json({ error: 'No valid SOP documents could be imported.' });
  }

  savePortalStore();
  return res.json({
    importedCount: imported.length,
    documents: portalStore.customDocuments,
  });
});

app.delete('/api/custom-documents/:id', requireMaster, (req: AuthedRequest, res) => {
  const { id } = req.params;
  portalStore.customDocuments = portalStore.customDocuments.filter(
    (d: any) => d.id !== id && String(d.code).toUpperCase() !== String(id).toUpperCase()
  );
  savePortalStore();
  return res.json({ documents: portalStore.customDocuments });
});

function buildDeterministicParsedDocument(
  rawText: any,
  hintType?: any,
  hintCode?: any,
  hintTitle?: any,
  hintCategory?: any
): any {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l: string) => l.trim())
    .filter(Boolean);

  const docType = ['policy', 'sop', 'guide', 'checklist'].includes(hintType) ? hintType : 'sop';
  const defaultPrefix =
    docType === 'policy'
      ? 'IKQAP'
      : docType === 'checklist'
      ? 'JNLD-CHK'
      : docType === 'guide'
      ? 'IKQA-GDE'
      : 'IKQA-SOP';
  const randomNum = String(portalStore.customDocuments.length + 13).padStart(3, '0');
  const code = String(hintCode || `${defaultPrefix}#${randomNum}`).toUpperCase();
  const title =
    hintTitle ||
    lines[0]?.replace(/^[#*\-\s]+/, '').slice(0, 120) ||
    'Master Uploaded Operational Standard';
  const category =
    hintCategory || (docType === 'checklist' ? 'Station Checklists' : 'Operations & Maintenance');

  const bulletLines = lines
    .filter((l: string) => /^(\*|\-|\d+\.|•)/.test(l) || l.length > 25)
    .map((l: string) => l.replace(/^(\*|\-|\d+\.|•)\s*/, ''))
    .slice(0, 12);

  const keyTakeaways =
    bulletLines.length >= 3
      ? bulletLines.slice(0, 6)
      : [
          `Strict adherence to ${code} (${title}) is mandatory across all Jiangnan Hotpot branches.`,
          `Supervisors and station leads must verify compliance at shift opening and turnover.`,
          `Any deviation from ${code} must be corrected immediately and logged on the shift checklist.`,
        ];

  const quickRules = keyTakeaways.slice(0, 3).map((t: string, i: number) => ({
    type: i === 0 ? 'critical' : i === 1 ? 'warning' : 'info',
    title: `${code} Control Point #${i + 1}`,
    rule: t,
  }));

  const sections: any[] = [];
  let currentSecTitle = '1. Standard Procedure & Operational Requirements';
  let currentBullets: string[] = [];

  for (const line of lines.slice(0, 40)) {
    if (/^(section|stage|task|step|i\.|ii\.|iii\.|iv\.|v\.|\d+\.)/i.test(line) && line.length < 90) {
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
      content: currentBullets.join(' ') || String(rawText || '').slice(0, 600),
      bulletPoints: currentBullets.length > 0 ? currentBullets.slice(0, 6) : keyTakeaways,
    });
  }

  const primaryRule = keyTakeaways[0] || `Follow ${title} (${code}) at all times.`;
  const secondaryRule = keyTakeaways[1] || `Verify and document ${code} checks at every shift.`;
  const quizQuestions = [
    {
      question: `According to ${code} (${title}), what is the primary operational requirement?`,
      options: [
        primaryRule,
        'Skip verification during peak dining hours to speed up table turnover',
        'Perform the check only once a month during external audits',
        'Delegate the procedure to uncertified probationary staff without supervision',
      ],
      answerIndex: 0,
      explanation: `Per ${code} (${title}): ${primaryRule}`,
    },
    {
      question: `Under ${code} (${title}), how must staff handle compliance verification and secondary control rules?`,
      options: [
        'Verbal estimation is sufficient without checking the standard',
        secondaryRule,
        'Wait until closing shift to record all checklist items from memory',
        'Only apply the standard on weekends',
      ],
      answerIndex: 1,
      explanation: `Per ${code}: ${secondaryRule}`,
    },
  ];

  const customSimulationSteps = sections.slice(0, 4).map((sec: any, idx: number) => {
    const rightAction = sec.bulletPoints?.[0] || sec.content.slice(0, 180) || primaryRule;
    return {
      id: `${code.toLowerCase()}-sim-${idx + 1}`,
      stageLabel: `STAGE ${idx + 1} • ${code}`,
      scenarioTitle: sec.title,
      guestAvatar: docType === 'checklist' ? '📋' : '🛡️',
      guestName: `Station Audit Scenario #${idx + 1}`,
      guestContext: `Live shift verification for ${code}: ${title}`,
      guestDialogue: `"We are now executing ${sec.title}. What is the exact standard required by ${code}?"`,
      taskPrompt: `Select the compliant action/script required under ${code} (${sec.title}):`,
      options: [
        {
          id: `opt-${idx}-a`,
          scriptOrAction: rightAction,
          isCorrect: true,
          feedback: `Correct! This matches ${code} (${sec.title}): ${rightAction}`,
        },
        {
          id: `opt-${idx}-b`,
          scriptOrAction:
            'Bypass this step during busy hours and proceed directly to table seating without documentation.',
          isCorrect: false,
          feedback: `Incorrect. ${code} strictly requires: ${rightAction}`,
        },
        {
          id: `opt-${idx}-c`,
          scriptOrAction:
            'Rely on unverified memory without consulting the official checklist or logging the form.',
          isCorrect: false,
          feedback: `Incorrect. Skipping verification violates ${code}.`,
        },
        {
          id: `opt-${idx}-d`,
          scriptOrAction:
            'Defer the requirement to the next shift lead without completing the current station check.',
          isCorrect: false,
          feedback: `Incorrect. Immediate execution is mandatory under ${code}.`,
        },
      ],
      billOutCheck: {
        label: `${code} — Station Verification Log Entry:`,
        correctValue: `Verified & Logged: ${sec.title.slice(0, 55)}`,
        choices: [
          `Verified & Logged: ${sec.title.slice(0, 55)}`,
          'Unverified — Verbal Estimate Only',
          'Skipped During Peak Service',
        ],
      },
    };
  });

  const customHazardSpots = [
    {
      id: `${code.toLowerCase()}-haz-1`,
      hazardTitle: `${code} Violation: Non-Compliance on ${title}`,
      sopViolation: `Station inspection revealed a breach of ${code} (${title}). Specifically, staff failed to follow: ${primaryRule}`,
      correctFixIndex: 0,
      fixOptions: [
        `Immediately enforce ${code}: ${primaryRule.slice(0, 120)}`,
        'Ignore the deviation until the end of the shift',
        'Cover up the station logbook entry without corrective action',
        'Continue service without retraining the station staff',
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
        purpose: 'Uploaded and automatically integrated with AI Virtual Support and Training Games',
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
        .filter((w: string) => w.length > 3)
        .slice(0, 6),
    ],
    isCustom: true,
    uploadedBy: MASTER_ACCOUNT_INFO.displayName,
    uploadedAt: new Date().toISOString(),
  };
}

// AI Smart Document Parser Endpoint (Master Admin ONLY)
app.post('/api/documents/ai-parse', requireMaster, async (req: AuthedRequest, res) => {
  const { rawText, docType = 'sop', code, title, category } = req.body || {};
  if (!rawText || typeof rawText !== 'string') {
    return res.status(400).json({ error: 'Raw document text or content is required.' });
  }

  const baseParsed = buildDeterministicParsedDocument(rawText, docType, code, title, category);

  try {
    const prompt = `You are the Imperial Kitchen Group Inc. (Jiangnan Hotpot) L&D Curriculum & Compliance Architect.
Convert the following uploaded ${String(docType).toUpperCase()} document content into a structured JSON object so it is automatically integrated into:
1. The Compliance Document Library
2. The L&D Virtual Support AI Knowledge Base
3. The Station Checklist Simulator Game (customSimulationSteps)
4. The 8-Bit Spot the Hazard Game (customHazardSpots)
5. The Staff Assessment Quiz (quizQuestions)

Provided Metadata Hints:
- Document Type: ${docType}
- Suggested Code: ${code || baseParsed.code}
- Suggested Title: ${title || baseParsed.title}
- Suggested Category: ${category || baseParsed.category}

Raw Uploaded Content:
${rawText.slice(0, 12000)}`;

    const response = await getGenAI().models.generateContent({
      model: 'gemini-3.8-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            code: { type: Type.STRING },
            title: { type: Type.STRING },
            summary: { type: Type.STRING },
            keyTakeaways: { type: Type.ARRAY, items: { type: Type.STRING } },
            quickRules: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  type: { type: Type.STRING },
                  title: { type: Type.STRING },
                  rule: { type: Type.STRING },
                },
                required: ['type', 'title', 'rule'],
              },
            },
            sections: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  title: { type: Type.STRING },
                  content: { type: Type.STRING },
                  bulletPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['id', 'title', 'content'],
              },
            },
            quizQuestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  answerIndex: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                },
                required: ['question', 'options', 'answerIndex', 'explanation'],
              },
            },
            customSimulationSteps: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  stageLabel: { type: Type.STRING },
                  scenarioTitle: { type: Type.STRING },
                  guestAvatar: { type: Type.STRING },
                  guestName: { type: Type.STRING },
                  guestContext: { type: Type.STRING },
                  guestDialogue: { type: Type.STRING },
                  taskPrompt: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        scriptOrAction: { type: Type.STRING },
                        isCorrect: { type: Type.BOOLEAN },
                        feedback: { type: Type.STRING },
                      },
                      required: ['id', 'scriptOrAction', 'isCorrect', 'feedback'],
                    },
                  },
                },
                required: [
                  'id',
                  'stageLabel',
                  'scenarioTitle',
                  'guestAvatar',
                  'guestName',
                  'guestContext',
                  'guestDialogue',
                  'taskPrompt',
                  'options',
                ],
              },
            },
            customHazardSpots: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  hazardTitle: { type: Type.STRING },
                  sopViolation: { type: Type.STRING },
                  correctFixIndex: { type: Type.INTEGER },
                  fixOptions: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['id', 'hazardTitle', 'sopViolation', 'correctFixIndex', 'fixOptions'],
              },
            },
            tags: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['code', 'title', 'summary', 'keyTakeaways', 'sections', 'quizQuestions'],
        },
      },
    });

    const parsedJson = JSON.parse(response.text || '{}');
    const mergedDoc = {
      ...baseParsed,
      code: String(code || parsedJson.code || baseParsed.code).toUpperCase(),
      title: title || parsedJson.title || baseParsed.title,
      summary: parsedJson.summary || baseParsed.summary,
      keyTakeaways:
        Array.isArray(parsedJson.keyTakeaways) && parsedJson.keyTakeaways.length > 0
          ? parsedJson.keyTakeaways
          : baseParsed.keyTakeaways,
      quickRules:
        Array.isArray(parsedJson.quickRules) && parsedJson.quickRules.length > 0
          ? parsedJson.quickRules.map((r: any) => ({
              type: ['critical', 'warning', 'info'].includes(r.type) ? r.type : 'critical',
              title: r.title,
              rule: r.rule,
            }))
          : baseParsed.quickRules,
      sections:
        Array.isArray(parsedJson.sections) && parsedJson.sections.length > 0
          ? parsedJson.sections
          : baseParsed.sections,
      quizQuestions:
        Array.isArray(parsedJson.quizQuestions) && parsedJson.quizQuestions.length > 0
          ? parsedJson.quizQuestions
          : baseParsed.quizQuestions,
      customSimulationSteps:
        Array.isArray(parsedJson.customSimulationSteps) && parsedJson.customSimulationSteps.length > 0
          ? parsedJson.customSimulationSteps
          : baseParsed.customSimulationSteps,
      customHazardSpots:
        Array.isArray(parsedJson.customHazardSpots) && parsedJson.customHazardSpots.length > 0
          ? parsedJson.customHazardSpots
          : baseParsed.customHazardSpots,
      tags:
        Array.isArray(parsedJson.tags) && parsedJson.tags.length > 0
          ? parsedJson.tags
          : baseParsed.tags,
    };

    return res.json({ document: mergedDoc, aiStructured: true });
  } catch (err: any) {
    console.warn('Gemini document parse fallback triggered:', err?.message || err);
    return res.json({ document: baseParsed, aiStructured: false });
  }
});

// ============================================================================
// GEMINI TTS & AI VIRTUAL SUPPORT ENDPOINTS (APPROVED USERS ONLY)
// ============================================================================

app.post('/api/tts', requireApproved, async (req: AuthedRequest, res) => {
  try {
    const { text, voice = 'Kore', style } = req.body || {};
    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: 'Text is required for TTS' });
    }

    const trimmedText = text.trim().slice(0, 2500);

    const response = await getGenAI().models.generateContent({
      model: 'gemini-3.8-flash-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: trimmedText,
              speechMetadata: {
                style: style || 'Clear, professional, and reassuring food safety compliance auditor',
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: ['Kore', 'Puck', 'Fenrir', 'Zephyr', 'Charon'].includes(voice) ? voice : 'Kore',
            },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      throw new Error('No audio data received from Gemini TTS model');
    }

    return res.json({
      audio: base64Audio,
      mimeType: 'audio/wav',
    });
  } catch (error: any) {
    console.error('Error generating TTS:', error);
    return res.status(500).json({
      error: error?.message || 'Failed to generate speech with Gemini TTS',
    });
  }
});

app.post('/api/chat/stream', requireApproved, async (req: AuthedRequest, res) => {
  const {
    message,
    history = [],
    speedMode = 'fast',
    contextDocTitle,
    contextDocContent,
    customDocuments = [],
  } = req.body || {};
  if (!message || typeof message !== 'string') {
    return res.status(400).json({ error: 'Message is required' });
  }

  let selectedModel = 'gemini-3.1-flash-lite';
  if (speedMode === 'standard') {
    selectedModel = 'gemini-3.8-flash';
  } else if (speedMode === 'complex') {
    selectedModel = 'gemini-4-argon';
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');

  const allDocs = getAllCombinedDocuments(customDocuments);
  const dynamicGroundingBrief = buildDocumentsGroundingBrief(allDocs);

  const systemInstruction = `You are the Imperial Kitchen Group Inc. (Jiangnan Hotpot) L&D Virtual Support.
CRITICAL IDENTITY RULE: Always introduce and refer to yourself strictly as "L&D Virtual Support" (e.g., "Hello! I am your L&D Virtual Support").
Provide lightning-fast, practical, and legally compliant answers to kitchen, warehouse, and Front-of-House (FOH) service staff.
Your knowledge base covers ALL ${allDocs.length} official and Master-uploaded company documents in file (including Station Checklists, RA 10611, Company Policies, SOPs, and any newly uploaded Master Account SOPs, Policies, Guides, and Station Checklists).

Official Company Knowledge Base (All ${allDocs.length} Documents):
${dynamicGroundingBrief}

${contextDocTitle ? `Current Document In Focus: ${contextDocTitle}` : ''}
${contextDocContent ? `Document Details:\n${contextDocContent.slice(0, 4000)}` : ''}

Instructions:
1. Always identify yourself as "L&D Virtual Support" when greeting or asked who you are.
2. Provide a direct, actionable answer with clean markdown bullet points and bold highlights.
3. Keep responses fast, concise, and operational for busy kitchen, warehouse, and FOH staff.
4. Highlight critical control numbers, scripts, and checklist rules.
5. Always cite the exact document code (including any Master-uploaded document codes).
6. Maintain multi-turn conversational context with the user.`;

  try {
    const formattedHistory = (Array.isArray(history) ? history : []).map((h: any) => ({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: typeof h.text === 'string' ? h.text : String(h.text || '') }],
    }));

    const chat = getGenAI().chats.create({
      model: selectedModel,
      config: { systemInstruction },
      history: formattedHistory,
    });

    const stream = await chat.sendMessageStream({ message });

    for await (const chunk of stream) {
      const text = chunk.text;
      if (text) {
        res.write(`data: ${JSON.stringify({ text })}\n\n`);
      }
    }

    res.write('data: [DONE]\n\n');
    return res.end();
  } catch (error: any) {
    console.warn(`Chat streaming failed with ${selectedModel}, falling back:`, error?.message || error);
    const fallbackText = getRuleFallbackAnswer(message, contextDocTitle, contextDocContent, customDocuments);
    res.write(`data: ${JSON.stringify({ text: fallbackText, isFallback: true })}\n\n`);
    res.write('data: [DONE]\n\n');
    return res.end();
  }
});

app.post('/api/compliance-assistant', requireApproved, async (req: AuthedRequest, res) => {
  const {
    question,
    speedMode = 'fast',
    contextDocTitle,
    contextDocContent,
    customDocuments = [],
  } = req.body || {};
  if (!question || typeof question !== 'string') {
    return res.status(400).json({ error: 'Question is required' });
  }

  let selectedModel = 'gemini-3.1-flash-lite';
  if (speedMode === 'standard') {
    selectedModel = 'gemini-3.8-flash';
  } else if (speedMode === 'complex') {
    selectedModel = 'gemini-4-argon';
  }

  const allDocs = getAllCombinedDocuments(customDocuments);
  const dynamicGroundingBrief = buildDocumentsGroundingBrief(allDocs);

  try {
    const prompt = `You are the Imperial Kitchen Group Inc. (Jiangnan Hotpot) L&D Virtual Support.
CRITICAL IDENTITY RULE: Always introduce and refer to yourself strictly as "L&D Virtual Support".
Assist restaurant, kitchen, warehouse, and service staff with fast, accurate, and actionable compliance guidance.
Base your answer on the complete database of ${allDocs.length} documents (including Master-uploaded SOPs, Policies, Guides, and Station Checklists).

Official Company Knowledge Base (All ${allDocs.length} Documents):
${dynamicGroundingBrief}

${contextDocTitle ? `Current Document Being Viewed: ${contextDocTitle}` : ''}
${contextDocContent ? `Document Excerpt/Context:\n${contextDocContent.slice(0, 4000)}` : ''}

Staff Query:
${question}

Instructions:
1. Always identify yourself as "L&D Virtual Support" when greeting or asked who you are.
2. Provide a direct, practical, and clear response with markdown formatting (bullet points, bold highlights).
3. Cite the exact document code.`;

    const response = await getGenAI().models.generateContent({
      model: selectedModel,
      contents: prompt,
    });

    const answer =
      response.text ||
      getRuleFallbackAnswer(question, contextDocTitle, contextDocContent, customDocuments);
    return res.json({ answer, modelUsed: selectedModel });
  } catch (error: any) {
    console.warn('Gemini compliance call fallback triggered:', error?.message || error);
    const fallbackAnswer = getRuleFallbackAnswer(
      question,
      contextDocTitle,
      contextDocContent,
      customDocuments
    );
    return res.json({
      answer: fallbackAnswer,
      isFallback: true,
      modelUsed: 'local-knowledge-base',
    });
  }
});

// Serve Vite in dev or static files in production (confidential PDFs are NOT in public/ or dist/)
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    let viteMiddleware: any = null;
    const viteReady = import('vite')
      .then(({ createServer }) =>
        createServer({
          server: { middlewareMode: true, hmr: false },
          appType: 'spa',
        })
      )
      .then((vite) => {
        viteMiddleware = vite.middlewares;
      })
      .catch((err) => {
        console.error('Vite dev server initialization error:', err);
      });

    app.use(async (req, res, next) => {
      if (!viteMiddleware) {
        await viteReady;
      }
      if (viteMiddleware) {
        return viteMiddleware(req, res, next);
      }
      next();
    });
  } else {
    const distPath = path.join(__dirname, 'dist');
    const publicPath = path.join(__dirname, 'public');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
    }
    if (fs.existsSync(publicPath)) {
      app.use(express.static(publicPath));
    }
    app.get('*', (_req, res) => {
      const distIndex = path.join(distPath, 'index.html');
      if (fs.existsSync(distIndex)) {
        res.sendFile(distIndex);
      } else {
        res.sendFile(path.join(__dirname, 'index.html'));
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Food Safety Compliance app listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
