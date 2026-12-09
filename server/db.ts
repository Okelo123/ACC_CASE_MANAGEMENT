import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { SOPPEC_TAXONOMY } from '../src/data/soppecTaxonomy';
import {
  computeTrustIndicator,
  getAssignedOfficerName,
  getCaseClassificationCategory,
  getCaseDeadline,
  getCaseSeverity,
  getRecommendedActions,
} from '../src/lib/caseHelpers';
import {
  Advocate,
  AdvocateAiVerification,
  AdvocateApplication,
  AdvocateDashboardResponse,
  AiAssessment,
  AnalyticsResponse,
  AppNotification,
  AuditLogEntry,
  CaseRecord,
  CaseStatus,
  CaseTrack,
  CitizenCaseView,
  EvidenceFile,
  InvestigationNote,
  RecoveryIssueType,
  RecoveryTicket,
  SecurityAuditEvent,
  SecurityAuditEventType,
  SmsDispatchEntry,
  UserActivityEntry,
  UserProfile,
  UserRole,
} from '../src/types/acc';
import { hashToken, signFileUrl } from './auth';
import { accCache, TTL_POLICIES } from './cache';

export interface StoredUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  passwordHash: string;
  role: UserRole;
  verificationStatus: 'Verified' | 'Pending' | 'Unverified';
  nationalId?: string;
  admissionNumber?: string;
  lskMembershipNumber?: string;
  requestedStaffRole?: UserRole;
  staffNumber?: string;
  accountStatusNote?: string;
  avatarFileName: string | null;
  advocateId: string | null;
  pendingAdvocateApplicationId?: string | null;
  createdAt: string;
  activityHistory: UserActivityEntry[];
}

export interface StoredSession {
  tokenHash: string;
  userId: string;
  expiresAt: string;
}

interface RegistryDatabase {
  users: StoredUser[];
  sessions: StoredSession[];
  advocates: Advocate[];
  advocateApplications: AdvocateApplication[];
  cases: CaseRecord[];
  notifications: AppNotification[];
  securityAuditLogs: SecurityAuditEvent[];
  recoveryTickets: RecoveryTicket[];
  updatedAt: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'acc_registry.json');
export const UPLOADS_BASE_DIR = path.join(DATA_DIR, 'uploads');

export function ensureUploadDirs(): void {
  for (const sub of ['evidence', 'advocates', 'avatars']) {
    const dir = path.join(UPLOADS_BASE_DIR, sub);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

export function saveUploadedBuffer(
  bucket: 'evidence' | 'advocates' | 'avatars',
  originalName: string,
  buffer: Buffer
): string {
  ensureUploadDirs();
  const safeExt = path.extname(originalName).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 10) || '.bin';
  const storedName = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${safeExt}`;
  const bucketDir = path.resolve(UPLOADS_BASE_DIR, bucket);
  const targetPath = path.resolve(bucketDir, storedName);
  if (!targetPath.startsWith(bucketDir + path.sep)) {
    throw new Error('Invalid upload target path.');
  }
  fs.writeFileSync(targetPath, buffer);
  return storedName;
}

function hydrateAdvocate(adv: Advocate): Advocate {
  const trustIndicator = computeTrustIndicator(adv);
  return {
    ...adv,
    practiceArea: adv.practiceArea || 'General Legal Practice',
    integrityScore: trustIndicator.trustScore,
    trustIndicator,
    disciplinaryActions: adv.disciplinaryActions ?? [],
  };
}

function readDb(): RegistryDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const empty: RegistryDatabase = {
      users: [],
      sessions: [],
      advocates: [],
      advocateApplications: [],
      cases: [],
      notifications: [],
      securityAuditLogs: [],
      recoveryTickets: [],
      updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(empty, null, 2), 'utf8');
    return empty;
  }

  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<RegistryDatabase>;
    const now = Date.now();
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      sessions: Array.isArray(parsed.sessions)
        ? parsed.sessions.filter((s) => new Date(s.expiresAt).getTime() > now)
        : [],
      advocates: Array.isArray(parsed.advocates) ? parsed.advocates.map(hydrateAdvocate) : [],
      advocateApplications: Array.isArray(parsed.advocateApplications)
        ? parsed.advocateApplications
        : [],
      cases: Array.isArray(parsed.cases) ? parsed.cases : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      securityAuditLogs: Array.isArray(parsed.securityAuditLogs) ? parsed.securityAuditLogs : [],
      recoveryTickets: Array.isArray(parsed.recoveryTickets) ? parsed.recoveryTickets : [],
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    const empty: RegistryDatabase = {
      users: [],
      sessions: [],
      advocates: [],
      advocateApplications: [],
      cases: [],
      notifications: [],
      securityAuditLogs: [],
      recoveryTickets: [],
      updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(empty, null, 2), 'utf8');
    return empty;
  }
}

function saveDb(db: RegistryDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  db.updatedAt = new Date().toISOString();
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
}

function hydrateApplication(app: AdvocateApplication): AdvocateApplication {
  const resign = (doc: AdvocateApplication['documents']['practicingCert']) => {
    if (doc.storedName) {
      return { ...doc, signedUrl: signFileUrl('advocates', doc.storedName) };
    }
    const match = doc.signedUrl.match(/\/api\/files\/advocates\/([^?]+)/);
    if (match?.[1]) {
      return {
        ...doc,
        storedName: decodeURIComponent(match[1]),
        signedUrl: signFileUrl('advocates', decodeURIComponent(match[1])),
      };
    }
    return doc;
  };
  return {
    ...app,
    lskMembershipNumber: app.lskMembershipNumber || app.lskNumber,
    documents: {
      practicingCert: resign(app.documents.practicingCert),
      admissionCert: resign(app.documents.admissionCert),
      identificationDoc: resign(app.documents.identificationDoc),
    },
  };
}

export function toUserProfile(u: StoredUser): UserProfile {
  return {
    id: u.id,
    fullName: u.fullName,
    email: u.email,
    phone: u.phone,
    role: u.role,
    verificationStatus: u.verificationStatus,
    nationalId: u.nationalId,
    admissionNumber: u.admissionNumber,
    lskMembershipNumber: u.lskMembershipNumber,
    requestedStaffRole: u.requestedStaffRole,
    staffNumber: u.staffNumber,
    accountStatusNote: u.accountStatusNote,
    avatarUrl: u.avatarFileName ? signFileUrl('avatars', u.avatarFileName) : null,
    advocateId: u.advocateId,
    pendingAdvocateApplicationId: u.pendingAdvocateApplicationId ?? null,
    createdAt: u.createdAt,
    activityHistory: u.activityHistory ?? [],
  };
}

function maskPhone(phone: string): string {
  const clean = phone.trim();
  if (clean.length < 7) return '***';
  return `${clean.slice(0, 5)} *** ${clean.slice(-3)}`;
}

function maskCitizenDisplayName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 1) return name;
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

export function toOfficerCaseView(c: CaseRecord): CaseRecord {
  return {
    ...c,
    evidenceFiles: c.evidenceFiles.map((ev) => ({
      ...ev,
      signedUrl:
        ev.signedUrl && !ev.signedUrl.startsWith('/api/files/')
          ? ev.signedUrl
          : ev.signedUrl && ev.signedUrl.startsWith('/api/files/')
          ? ev.signedUrl
          : undefined,
    })),
  };
}

export function toCitizenCaseView(c: CaseRecord): CitizenCaseView {
  let stageIdx = 1;
  if (c.status === 'UNDER_REVIEW' || c.status === 'AWAITING_ADVOCATE_RESPONSE') stageIdx = 2;
  else if (
    c.status === 'IHADR_MEDIATION' ||
    c.status === 'PROSECUTION_ADT' ||
    c.status === 'ADT_HEARING_AND_COMPLIANCE'
  ) {
    stageIdx = 3;
  } else if (c.status === 'RESOLVED' || c.status === 'REJECTED_CLOSED') {
    stageIdx = 4;
  }

  const stages = [
    { stage: 'submitted', labelEn: 'Submitted', labelSw: 'Imewasilishwa' },
    { stage: 'ai_review', labelEn: 'AI Review', labelSw: 'Ukaguzi wa AI' },
    { stage: 'investigation', labelEn: 'Investigation', labelSw: 'Uchunguzi' },
    { stage: 'hearing', labelEn: 'Hearing', labelSw: 'Usikilizwaji' },
    { stage: 'resolution', labelEn: 'Resolution', labelSw: 'Uamuzi' },
  ].map((s, idx) => ({
    ...s,
    completed: idx < stageIdx,
    current: idx === stageIdx,
    timestamp: idx === 0 ? c.createdAt : idx === stageIdx ? c.updatedAt : undefined,
  }));

  const divisionLabel =
    c.status === 'IHADR_MEDIATION'
      ? 'IHADR Mediation Division'
      : c.status === 'PROSECUTION_ADT' || c.status === 'ADT_HEARING_AND_COMPLIANCE'
      ? 'ADT Prosecution Division'
      : 'Review & Investigation Division';

  return {
    id: c.id,
    fileRefNo: c.fileRefNo,
    trackingCode: c.trackingCode,
    complainantDisplay: `${maskCitizenDisplayName(c.complainantName)} (${maskPhone(
      c.complainantPhone
    )})`,
    county: c.county,
    respondentName: c.respondentNameRaw,
    respondentLskRaw: c.respondentLskRaw,
    respondentPcStatus: c.respondentPcStatus,
    matterCategory: c.matterCategory,
    status: c.status,
    classificationCategory: getCaseClassificationCategory(c),
    assignedDivisionLabel: divisionLabel,
    expectedNextAction: getRecommendedActions(c)[0] || 'Under statutory review',
    deadlineDate: getCaseDeadline(c),
    hearingDate: c.hearingDate ?? null,
    adtCauseNumber: c.adtCauseNumber,
    summaryEn: c.aiAssessment.summaryEn,
    summarySw: c.aiAssessment.summarySw,
    redirectInstitution: c.aiAssessment.redirectInstitution,
    missingDocs: c.aiAssessment.missingDocs,
    evidenceFiles: c.evidenceFiles.map((ev) => ({
      id: ev.id,
      docType: ev.docType,
      fileName: ev.fileName,
      uploadedAt: ev.uploadedAt,
      fileSizeKb: ev.fileSizeKb,
      signedUrl: ev.signedUrl,
    })),
    timeline: stages,
    updates: c.auditLogs.map((a) => ({
      id: a.id,
      action: a.action.replace(/State Counsel [^:]+:|ACC Prosecutor [^:]+:|IHADR Mediator [^:]+:/gi, 'Commission Officer:'),
      status: a.newState,
      createdAt: a.createdAt,
    })),
    communicationHistory: c.smsFeed,
    declarationSignature: c.declarationSignature,
    declarationSignedAt: c.declarationSignedAt,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    dpaProtected: true,
  };
}

export const dbRepo = {
  // === AUTH & USERS ===
  hasAdminUser(): boolean {
    return readDb().users.some((u) => u.role === 'admin');
  },

  listUsers(): UserProfile[] {
    return readDb().users.map(toUserProfile);
  },

  findUserByEmail(email: string): StoredUser | null {
    const target = email.trim().toLowerCase();
    return readDb().users.find((u) => u.email.toLowerCase() === target) ?? null;
  },

  findUserByProfessionalIdentity(nationalId: string, admissionNumber: string): StoredUser | null {
    const nid = nationalId.trim().toLowerCase();
    const adm = admissionNumber.trim().toLowerCase();
    if (!nid || !adm) return null;
    return (
      readDb().users.find(
        (u) =>
          (u.nationalId || '').trim().toLowerCase() === nid &&
          (u.admissionNumber || '').trim().toLowerCase() === adm
      ) ?? null
    );
  },

  findUserById(id: string): StoredUser | null {
    return readDb().users.find((u) => u.id === id) ?? null;
  },

  createUser(params: {
    fullName: string;
    email: string;
    phone: string;
    passwordHash: string;
    role: UserRole;
    verificationStatus?: 'Verified' | 'Pending' | 'Unverified';
    nationalId?: string;
    admissionNumber?: string;
    lskMembershipNumber?: string;
    requestedStaffRole?: UserRole;
    staffNumber?: string;
    accountStatusNote?: string;
    advocateId?: string | null;
    pendingAdvocateApplicationId?: string | null;
  }): StoredUser {
    const db = readDb();
    const nowIso = new Date().toISOString();
    const user: StoredUser = {
      id: `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      fullName: params.fullName.trim(),
      email: params.email.trim().toLowerCase(),
      phone: params.phone.trim(),
      passwordHash: params.passwordHash,
      role: params.role,
      verificationStatus: params.verificationStatus ?? 'Verified',
      nationalId: params.nationalId?.trim(),
      admissionNumber: params.admissionNumber?.trim(),
      lskMembershipNumber: params.lskMembershipNumber?.trim(),
      requestedStaffRole: params.requestedStaffRole,
      staffNumber: params.staffNumber?.trim(),
      accountStatusNote: params.accountStatusNote?.trim(),
      avatarFileName: null,
      advocateId: params.advocateId ?? null,
      pendingAdvocateApplicationId: params.pendingAdvocateApplicationId ?? null,
      createdAt: nowIso,
      activityHistory: [
        {
          id: `act-${Date.now()}`,
          action:
            params.verificationStatus === 'Pending'
              ? params.requestedStaffRole
                ? `Submitted Staff Access Request for ${params.requestedStaffRole} (Pending Admin Approval)`
                : 'Submitted Advocate registration (Pending Verification)'
              : `Account created with ${params.role} credentials`,
          timestamp: nowIso,
        },
      ],
    };
    db.users = [user, ...db.users];
    if (params.verificationStatus === 'Pending' && params.requestedStaffRole) {
      db.notifications = [
        {
          id: `notif-${Date.now()}-staffreq`,
          roleTargets: ['admin'],
          type: 'system',
          title: `Staff Approval Required: ${user.fullName}`,
          message: `${user.fullName} (${user.email}) requested "${params.requestedStaffRole}" role access (PF/ID: ${params.staffNumber || 'N/A'}).`,
          read: false,
          createdAt: nowIso,
        },
        ...db.notifications,
      ];
    }
    saveDb(db);
    return user;
  },

  recordUserActivity(userId: string, action: string): void {
    const db = readDb();
    const nowIso = new Date().toISOString();
    db.users = db.users.map((u) =>
      u.id === userId
        ? {
            ...u,
            activityHistory: [
              { id: `act-${Date.now()}`, action, timestamp: nowIso },
              ...(u.activityHistory ?? []),
            ].slice(0, 30),
          }
        : u
    );
    saveDb(db);
  },

  updateUserProfile(
    userId: string,
    updates: { fullName?: string; phone?: string; avatarFileName?: string | null }
  ): UserProfile | null {
    const db = readDb();
    const nowIso = new Date().toISOString();
    const idx = db.users.findIndex((u) => u.id === userId);
    if (idx === -1) return null;
    const u = db.users[idx];
    const nextUser: StoredUser = {
      ...u,
      fullName: updates.fullName?.trim() || u.fullName,
      phone: updates.phone?.trim() || u.phone,
      avatarFileName:
        updates.avatarFileName !== undefined ? updates.avatarFileName : u.avatarFileName,
      activityHistory: [
        { id: `act-${Date.now()}`, action: 'Updated profile details', timestamp: nowIso },
        ...(u.activityHistory ?? []),
      ].slice(0, 30),
    };
    db.users[idx] = nextUser;
    saveDb(db);
    accCache.invalidateUserSessions(userId);
    return toUserProfile(nextUser);
  },

  changeUserPassword(userId: string, newPasswordHash: string): UserProfile | null {
    const db = readDb();
    const nowIso = new Date().toISOString();
    const idx = db.users.findIndex((u) => u.id === userId);
    if (idx === -1) return null;
    const u = db.users[idx];
    const nextUser: StoredUser = {
      ...u,
      passwordHash: newPasswordHash,
      activityHistory: [
        { id: `act-${Date.now()}`, action: 'Changed account password', timestamp: nowIso },
        ...(u.activityHistory ?? []),
      ].slice(0, 30),
    };
    db.users[idx] = nextUser;
    saveDb(db);
    accCache.invalidateUserSessions(userId);
    return toUserProfile(nextUser);
  },

  updateUserRole(
    userId: string,
    newRole: UserRole,
    actorName: string
  ): { previousRole: UserRole; user: UserProfile } | null {
    const db = readDb();
    const nowIso = new Date().toISOString();
    const idx = db.users.findIndex((u) => u.id === userId);
    if (idx === -1) return null;
    const u = db.users[idx];
    const previousRole = u.role;
    const nextUser: StoredUser = {
      ...u,
      role: newRole,
      activityHistory: [
        {
          id: `act-${Date.now()}`,
          action: `Role changed from ${previousRole} to ${newRole} by ${actorName}`,
          timestamp: nowIso,
        },
        ...(u.activityHistory ?? []),
      ].slice(0, 30),
    };
    db.users[idx] = nextUser;
    saveDb(db);
    accCache.invalidateUserSessions(userId);
    return { previousRole, user: toUserProfile(nextUser) };
  },

  saveSession(token: string, userId: string, expiresAt: string): void {
    const db = readDb();
    const tHash = hashToken(token);
    db.sessions = [{ tokenHash: tHash, userId, expiresAt }, ...db.sessions];
    saveDb(db);
    const remainingMs = Math.max(0, new Date(expiresAt).getTime() - Date.now());
    const ttlMs = Math.min(TTL_POLICIES.USER_SESSION_MS, remainingMs);
    const user = db.users.find((u) => u.id === userId);
    if (user && ttlMs > 0) {
      accCache.set(`session:${tHash}`, user, ttlMs, { userId });
    }
  },

  getUserBySessionToken(token: string): StoredUser | null {
    const tHash = hashToken(token);
    const cached = accCache.get<StoredUser>(`session:${tHash}`);
    if (cached) {
      return cached;
    }

    const db = readDb();
    const sess = db.sessions.find((s) => s.tokenHash === tHash);
    if (!sess) return null;
    const remainingMs = new Date(sess.expiresAt).getTime() - Date.now();
    if (remainingMs <= 0) {
      db.sessions = db.sessions.filter((s) => s.tokenHash !== tHash);
      saveDb(db);
      return null;
    }
    const found = db.users.find((u) => u.id === sess.userId) ?? null;
    if (found) {
      accCache.set(
        `session:${tHash}`,
        found,
        Math.min(TTL_POLICIES.USER_SESSION_MS, remainingMs),
        { userId: found.id }
      );
    }
    return found;
  },

  revokeSession(token: string): void {
    const db = readDb();
    const tHash = hashToken(token);
    db.sessions = db.sessions.filter((s) => s.tokenHash !== tHash);
    saveDb(db);
    accCache.del(`session:${tHash}`);
  },

  revokeAllUserSessions(userId: string): void {
    const db = readDb();
    db.sessions = db.sessions.filter((s) => s.userId !== userId);
    saveDb(db);
    accCache.invalidateUserSessions(userId);
  },

  // === ADVOCATES & ONBOARDING ===
  getAdvocates(): Advocate[] {
    return readDb().advocates;
  },

  getAdvocateById(id: string): Advocate | null {
    return readDb().advocates.find((a) => a.id === id) ?? null;
  },

  verifyAdvocates(query: string): Advocate[] {
    const q = query.trim().toLowerCase();
    const list = readDb().advocates;
    if (!q) return list;
    return list.filter(
      (adv) =>
        adv.fullName.toLowerCase().includes(q) ||
        adv.firmName.toLowerCase().includes(q) ||
        (adv.lskPNumber && adv.lskPNumber.toLowerCase().includes(q)) ||
        adv.county.toLowerCase().includes(q)
    );
  },

  submitAdvocateApplication(app: AdvocateApplication): AdvocateApplication {
    const db = readDb();
    db.advocateApplications = [app, ...db.advocateApplications];
    if (app.userId) {
      db.users = db.users.map((u) =>
        u.id === app.userId
          ? {
              ...u,
              verificationStatus: 'Pending',
              nationalId: app.nationalId,
              admissionNumber: app.admissionNumber,
              lskMembershipNumber: app.lskMembershipNumber,
              pendingAdvocateApplicationId: app.id,
            }
          : u
      );
    }
    db.notifications = [
      {
        id: `notif-${Date.now()}`,
        roleTargets: ['admin'],
        type: 'advocate_onboarding',
        title: `Pending Advocate Verification: ${app.fullName}`,
        message: `${app.fullName} (Adm ${app.admissionNumber} · PC ${app.lskNumber} · ${app.lawFirm}) awaits System Admin review.`,
        read: false,
        createdAt: app.submittedAt,
      },
      ...db.notifications,
    ];
    saveDb(db);
    return hydrateApplication(app);
  },

  findAdvocateApplicationById(appId: string): AdvocateApplication | null {
    const found = readDb().advocateApplications.find((a) => a.id === appId);
    return found ? hydrateApplication(found) : null;
  },

  updateAdvocateApplicationAi(
    appId: string,
    aiVerification?: AdvocateAiVerification,
    aiVerificationError?: string
  ): AdvocateApplication | null {
    const db = readDb();
    const idx = db.advocateApplications.findIndex((a) => a.id === appId);
    if (idx === -1) return null;
    const updated: AdvocateApplication = {
      ...db.advocateApplications[idx],
      aiVerification: aiVerification ?? db.advocateApplications[idx].aiVerification,
      aiVerificationError,
    };
    db.advocateApplications[idx] = updated;
    saveDb(db);
    return hydrateApplication(updated);
  },

  listAdvocateApplications(user?: UserProfile | null): AdvocateApplication[] {
    const list = readDb().advocateApplications.map(hydrateApplication);
    if (!user) return [];
    if (user.role === 'admin' || user.role === 'commissioner' || user.role === 'acc_officer') {
      return list;
    }
    return list.filter(
      (a) =>
        a.userId === user.id ||
        a.email.toLowerCase() === user.email.toLowerCase() ||
        (Boolean(user.nationalId) &&
          a.nationalId.toLowerCase() === user.nationalId!.toLowerCase() &&
          Boolean(user.admissionNumber) &&
          a.admissionNumber.toLowerCase() === user.admissionNumber!.toLowerCase())
    );
  },

  reviewAdvocateApplication(
    appId: string,
    decision: 'Approved' | 'Rejected',
    reviewerName: string,
    reviewNote: string
  ): { application: AdvocateApplication; advocate?: Advocate } | null {
    const db = readDb();
    const nowIso = new Date().toISOString();
    const appIdx = db.advocateApplications.findIndex((app) => app.id === appId);
    if (appIdx === -1) return null;

    const app = db.advocateApplications[appIdx];
    let createdOrUpdatedAdv: Advocate | undefined;
    let advId = app.advocateId;

    if (decision === 'Approved') {
      const existingAdv = db.advocates.find(
        (a) =>
          (a.lskPNumber && a.lskPNumber.toLowerCase() === app.lskNumber.toLowerCase()) ||
          (a.admissionNumber &&
            a.admissionNumber.toLowerCase() === app.admissionNumber.toLowerCase()) ||
          a.fullName.toLowerCase() === app.fullName.toLowerCase()
      );
      if (existingAdv) {
        advId = existingAdv.id;
        const nextAdv = hydrateAdvocate({
          ...existingAdv,
          lskPNumber: app.lskNumber,
          admissionNumber: app.admissionNumber,
          lskMembershipNumber: app.lskMembershipNumber,
          pcStatus: 'active',
          firmName: app.lawFirm,
          county: app.county,
          practiceArea: app.practiceArea,
          goodStandingEligible: 'eligible',
          goodStandingNote: `Verified by System Admin on ${nowIso.slice(0, 10)}.`,
        });
        db.advocates = db.advocates.map((a) => (a.id === existingAdv.id ? nextAdv : a));
        createdOrUpdatedAdv = nextAdv;
      } else {
        advId = `adv-${Date.now()}`;
        const admissionYr = Math.max(1975, 2026 - app.yearsOfPractice);
        const newAdv = hydrateAdvocate({
          id: advId,
          lskPNumber: app.lskNumber,
          admissionNumber: app.admissionNumber,
          lskMembershipNumber: app.lskMembershipNumber,
          fullName: app.fullName,
          firmName: app.lawFirm,
          county: app.county,
          practiceArea: app.practiceArea,
          pcStatus: 'active',
          admissionYear: admissionYr,
          riskScore: 0.05,
          activeComplaints: 0,
          resolvedComplaints: 0,
          adtPendingCount: 0,
          goodStandingEligible: 'eligible',
          goodStandingNote: 'Active Practicing Certificate, Admission & National ID verified by System Admin.',
          disciplinaryActions: [],
        });
        db.advocates = [newAdv, ...db.advocates];
        createdOrUpdatedAdv = newAdv;
      }
    }

    const updatedApp: AdvocateApplication = hydrateApplication({
      ...app,
      status: decision,
      reviewedAt: nowIso,
      reviewedBy: reviewerName,
      reviewNote,
      advocateId: advId,
    });
    db.advocateApplications[appIdx] = updatedApp;

    if (updatedApp.userId) {
      db.users = db.users.map((u) => {
        if (u.id !== updatedApp.userId) return u;
        const nextRole: UserRole =
          decision === 'Approved' ? 'advocate' : u.role === 'advocate' ? 'citizen' : u.role;
        return {
          ...u,
          role: nextRole,
          verificationStatus: decision === 'Approved' ? 'Verified' : 'Unverified',
          nationalId: updatedApp.nationalId,
          admissionNumber: updatedApp.admissionNumber,
          lskMembershipNumber: updatedApp.lskMembershipNumber,
          advocateId: decision === 'Approved' ? updatedApp.advocateId ?? u.advocateId : u.advocateId,
          pendingAdvocateApplicationId: decision === 'Approved' ? null : u.pendingAdvocateApplicationId,
          activityHistory: [
            {
              id: `act-${Date.now()}`,
              action:
                decision === 'Approved'
                  ? `System Admin (${reviewerName}) approved verification — Advocate role & dashboard enabled`
                  : `System Admin (${reviewerName}) rejected advocate verification`,
              timestamp: nowIso,
            },
            ...(u.activityHistory ?? []),
          ].slice(0, 30),
        };
      });
      db.notifications = [
        {
          id: `notif-${Date.now()}`,
          userId: updatedApp.userId,
          roleTargets: ['advocate', 'citizen'],
          type: 'advocate_onboarding',
          title:
            decision === 'Approved'
              ? 'Advocate Verification Approved — Dashboard Enabled'
              : 'Advocate Verification Rejected',
          message:
            decision === 'Approved'
              ? `Your National ID, Admission (${updatedApp.admissionNumber}), and Practicing Certificate (${updatedApp.lskNumber}) were approved by System Admin. Sign in with your National ID and Admission Number to access the Advocate Dashboard.`
              : `Your verification application was rejected: ${reviewNote || 'Incomplete documents.'}`,
          read: false,
          createdAt: nowIso,
        },
        ...db.notifications,
      ];
    }

    saveDb(db);
    accCache.invalidatePrefix('verify_advocate:');
    accCache.invalidatePrefix('analytics:');
    if (updatedApp.userId) {
      accCache.invalidateUserSessions(updatedApp.userId);
    }
    return { application: updatedApp, advocate: createdOrUpdatedAdv };
  },

  getAdvocateDashboardData(user: UserProfile): AdvocateDashboardResponse {
    const db = readDb();
    const advocate =
      (user.advocateId ? db.advocates.find((a) => a.id === user.advocateId) : null) ||
      db.advocates.find(
        (a) =>
          (user.admissionNumber &&
            a.admissionNumber?.toLowerCase() === user.admissionNumber.toLowerCase()) ||
          a.fullName.toLowerCase() === user.fullName.toLowerCase()
      ) ||
      null;

    const application =
      db.advocateApplications
        .map(hydrateApplication)
        .find(
          (app) =>
            app.userId === user.id ||
            (user.nationalId &&
              app.nationalId.toLowerCase() === user.nationalId.toLowerCase() &&
              user.admissionNumber &&
              app.admissionNumber.toLowerCase() === user.admissionNumber.toLowerCase())
        ) ?? null;

    const scopedCases = db.cases.filter(
      (c) =>
        (advocate && c.advocateId === advocate.id) ||
        (advocate?.lskPNumber &&
          c.respondentLskRaw.toLowerCase() === advocate.lskPNumber.toLowerCase()) ||
        c.respondentNameRaw.toLowerCase().includes(user.fullName.toLowerCase())
    );

    const activeInquiries = scopedCases.filter(
      (c) => c.status !== 'RESOLVED' && c.status !== 'REJECTED_CLOSED'
    ).length;
    const awaitingResponse = scopedCases.filter(
      (c) => c.status === 'AWAITING_ADVOCATE_RESPONSE' || c.status === 'UNDER_REVIEW'
    ).length;
    const resolvedMatters = scopedCases.filter(
      (c) => c.status === 'RESOLVED' || c.status === 'REJECTED_CLOSED'
    ).length;

    return {
      advocate,
      application,
      cases: scopedCases.map((c) => ({
        id: c.id,
        fileRefNo: c.fileRefNo,
        trackingCode: c.trackingCode,
        matterCategory: c.matterCategory,
        county: c.county,
        status: c.status,
        classificationCategory: getCaseClassificationCategory(c),
        expectedNextAction: getRecommendedActions(c)[0] || 'Submit written explanation under Section 53',
        deadlineDate: getCaseDeadline(c),
        hearingDate: c.hearingDate ?? null,
        adtCauseNumber: c.adtCauseNumber,
        advocateResponseDueAt: c.advocateResponseDueAt,
        summaryEn: c.aiAssessment.summaryEn,
        soppecCodes: c.aiAssessment.soppecCodes,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      })),
      stats: {
        activeInquiries,
        awaitingResponse,
        resolvedMatters,
        trustScore: advocate?.trustIndicator?.trustScore ?? advocate?.integrityScore ?? 85,
      },
    };
  },

  submitAdvocateResponse(
    caseId: string,
    user: UserProfile,
    responseText: string
  ): CaseRecord | null {
    const db = readDb();
    const idx = db.cases.findIndex((c) => c.id === caseId);
    if (idx === -1) return null;
    const c = db.cases[idx];

    const isOwner =
      (user.advocateId && c.advocateId === user.advocateId) ||
      c.respondentNameRaw.toLowerCase().includes(user.fullName.toLowerCase());
    if (!isOwner) return null;

    const nowIso = new Date().toISOString();
    const newAudit: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      actorName: user.fullName,
      actorRole: 'advocate',
      action: `Submitted Section 53 Advocate Explanation: "${responseText.slice(0, 90)}${
        responseText.length > 90 ? '...' : ''
      }"`,
      previousState: c.status,
      newState: c.status === 'AWAITING_ADVOCATE_RESPONSE' ? 'UNDER_REVIEW' : c.status,
      createdAt: nowIso,
    };

    const updated: CaseRecord = {
      ...c,
      status: c.status === 'AWAITING_ADVOCATE_RESPONSE' ? 'UNDER_REVIEW' : c.status,
      updatedAt: nowIso,
      investigationNotes: [
        {
          id: `note-${Date.now()}`,
          authorName: `${user.fullName} (Respondent Advocate)`,
          authorRole: 'advocate',
          note: responseText,
          createdAt: nowIso,
        },
        ...(c.investigationNotes ?? []),
      ],
      auditLogs: [newAudit, ...c.auditLogs],
    };
    db.cases[idx] = updated;
    db.notifications = [
      {
        id: `notif-${Date.now()}`,
        roleTargets: ['investigator', 'acc_officer', 'admin'],
        type: 'case_update',
        title: `Advocate Response Received: ${updated.fileRefNo}`,
        message: `${user.fullName} filed a Section 53 written explanation.`,
        caseId: updated.id,
        fileRefNo: updated.fileRefNo,
        trackingCode: updated.trackingCode,
        read: false,
        createdAt: nowIso,
      },
      ...db.notifications,
    ];
    saveDb(db);
    return updated;
  },

  // === CASES ===
  listCases(filters?: {
    status?: string;
    track?: string;
    search?: string;
    user?: UserProfile;
  }): CaseRecord[] {
    let list = readDb().cases;

    if (filters?.user) {
      const role = filters.user.role;
      if (role === 'citizen') {
        list = list.filter(
          (c) =>
            c.submittedByUserId === filters.user!.id ||
            c.complainantName.toLowerCase() === filters.user!.fullName.toLowerCase()
        );
      } else if (role === 'advocate') {
        list = list.filter(
          (c) =>
            (filters.user!.advocateId && c.advocateId === filters.user!.advocateId) ||
            c.respondentNameRaw.toLowerCase().includes(filters.user!.fullName.toLowerCase())
        );
      }
    }

    if (filters?.status && filters.status !== 'ALL') {
      list = list.filter((c) => c.status === filters.status);
    }
    if (filters?.track && filters.track !== 'ALL') {
      list = list.filter((c) => (c.officerAssignedTrack ?? c.aiRecommendedTrack) === filters.track);
    }
    if (filters?.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter(
        (c) =>
          c.fileRefNo.toLowerCase().includes(q) ||
          c.trackingCode.toLowerCase().includes(q) ||
          c.complainantName.toLowerCase().includes(q) ||
          c.respondentNameRaw.toLowerCase().includes(q) ||
          c.county.toLowerCase().includes(q) ||
          c.aiAssessment.soppecCodes.some((s) => s.toLowerCase().includes(q))
      );
    }
    return list;
  },

  getCaseByRefOrId(refOrId: string): CaseRecord | null {
    const target = refOrId.trim().toLowerCase();
    return (
      readDb().cases.find(
        (c) =>
          c.id.toLowerCase() === target ||
          c.trackingCode.toLowerCase() === target ||
          c.fileRefNo.toLowerCase() === target
      ) ?? null
    );
  },

  createCase(newCase: CaseRecord): CaseRecord {
    const db = readDb();
    db.cases = [newCase, ...db.cases];
    if (newCase.advocateId) {
      db.advocates = db.advocates.map((a) =>
        a.id === newCase.advocateId
          ? hydrateAdvocate({
              ...a,
              activeComplaints: a.activeComplaints + 1,
            })
          : a
      );
    }
    const sev = getCaseSeverity(newCase);
    db.notifications = [
      {
        id: `notif-${Date.now()}-staff`,
        roleTargets: ['acc_officer', 'investigator', 'commissioner', 'admin'],
        type: sev === 'High' ? 'urgent' : 'case_update',
        title:
          sev === 'High'
            ? `High-Risk Complaint Registered: ${newCase.fileRefNo}`
            : `New Complaint Registered: ${newCase.fileRefNo}`,
        message: `${newCase.respondentNameRaw} · ${getCaseClassificationCategory(newCase)} (${
          newCase.county
        })`,
        caseId: newCase.id,
        fileRefNo: newCase.fileRefNo,
        trackingCode: newCase.trackingCode,
        read: false,
        createdAt: newCase.createdAt,
      },
      ...(newCase.submittedByUserId
        ? [
            {
              id: `notif-${Date.now()}-cit`,
              userId: newCase.submittedByUserId,
              roleTargets: ['citizen'] as UserRole[],
              type: 'case_update' as const,
              title: `Complaint Logged: ${newCase.fileRefNo}`,
              message: `Tracking Code ${newCase.trackingCode} assigned. AI Review completed.`,
              caseId: newCase.id,
              fileRefNo: newCase.fileRefNo,
              trackingCode: newCase.trackingCode,
              read: false,
              createdAt: newCase.createdAt,
            },
          ]
        : []),
      ...db.notifications,
    ];
    saveDb(db);
    return newCase;
  },

  addEvidence(
    caseId: string,
    docName: string,
    fileName?: string,
    fileSizeKb = 256,
    signedUrl?: string
  ): CaseRecord | null {
    const db = readDb();
    const nowIso = new Date().toISOString();
    const caseIdx = db.cases.findIndex((c) => c.id === caseId);
    if (caseIdx === -1) return null;

    const c = db.cases[caseIdx];
    const newEvidence: EvidenceFile = {
      id: `ev-${Date.now()}`,
      docType: docName,
      fileName:
        fileName || `${docName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_copy.pdf`,
      uploadedAt: nowIso,
      fileSizeKb,
      ocrTextRaw: `Supplemental copy (${docName}) uploaded to ACC Registry.`,
      isVerified: false,
      signedUrl,
    };
    const newAudit: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      actorName: c.complainantName,
      actorRole: 'citizen',
      action: `Uploaded Requested Copy: ${docName}`,
      previousState: c.status,
      newState: c.status,
      createdAt: nowIso,
    };
    const newSms: SmsDispatchEntry = {
      id: `sms-${Date.now()}`,
      channel: 'SMS',
      recipientMasked: maskPhone(c.complainantPhone),
      messageEn: `ACC Registry: Received your supplemental copy (${docName}) for ${c.fileRefNo}.`,
      messageSw: `Tume ya ACC: Tumepokea nakala ya ziada (${docName}) kwa ${c.fileRefNo}.`,
      sentAt: nowIso,
    };
    const updated: CaseRecord = {
      ...c,
      updatedAt: nowIso,
      evidenceFiles: [...c.evidenceFiles, newEvidence],
      aiAssessment: {
        ...c.aiAssessment,
        missingDocs: c.aiAssessment.missingDocs.filter((d) => d !== docName),
      },
      auditLogs: [newAudit, ...c.auditLogs],
      smsFeed: [newSms, ...c.smsFeed],
    };
    db.cases[caseIdx] = updated;

    db.notifications = [
      {
        id: `notif-${Date.now()}`,
        roleTargets: ['investigator', 'acc_officer', 'admin'],
        type: 'case_update',
        title: `New Evidence Uploaded: ${updated.fileRefNo}`,
        message: `Complainant uploaded "${docName}".`,
        caseId: updated.id,
        fileRefNo: updated.fileRefNo,
        trackingCode: updated.trackingCode,
        read: false,
        createdAt: nowIso,
      },
      ...db.notifications,
    ];
    saveDb(db);
    return updated;
  },

  addInvestigationNote(
    caseId: string,
    authorName: string,
    authorRole: UserRole,
    note: string
  ): CaseRecord | null {
    const db = readDb();
    const nowIso = new Date().toISOString();
    const caseIdx = db.cases.findIndex((c) => c.id === caseId);
    if (caseIdx === -1) return null;

    const c = db.cases[caseIdx];
    const newNote: InvestigationNote = {
      id: `note-${Date.now()}`,
      authorName,
      authorRole,
      note,
      createdAt: nowIso,
    };
    const newAudit: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      actorName: authorName,
      actorRole: authorRole,
      action: `Added Investigation Note: "${note.slice(0, 80)}${note.length > 80 ? '...' : ''}"`,
      previousState: c.status,
      newState: c.status,
      createdAt: nowIso,
    };
    const updated: CaseRecord = {
      ...c,
      updatedAt: nowIso,
      investigationNotes: [newNote, ...(c.investigationNotes ?? [])],
      auditLogs: [newAudit, ...c.auditLogs],
    };
    db.cases[caseIdx] = updated;
    saveDb(db);
    return updated;
  },

  applyDecision(
    caseId: string,
    payload: {
      role: UserRole;
      actorName: string;
      newStatus: CaseStatus;
      assignedTrack?: CaseTrack;
      assignedOfficer?: string;
      hearingDate?: string | null;
      actionLabel: string;
      overrideReason?: string;
      dueDate?: string;
      adtCauseNumber?: string;
      adtComplianceStatus?: CaseRecord['adtComplianceStatus'];
      smsMessageEn?: string;
      smsMessageSw?: string;
    }
  ): CaseRecord | null {
    const db = readDb();
    const nowIso = new Date().toISOString();
    const caseIdx = db.cases.findIndex((c) => c.id === caseId);
    if (caseIdx === -1) return null;

    const c = db.cases[caseIdx];
    const newAudit: AuditLogEntry = {
      id: `aud-${Date.now()}`,
      actorName: payload.actorName,
      actorRole: payload.role,
      action: payload.actionLabel,
      previousState: c.status,
      newState: payload.newStatus,
      overrideReason: payload.overrideReason,
      createdAt: nowIso,
    };
    const newSms =
      payload.smsMessageEn && payload.smsMessageSw
        ? [
            {
              id: `sms-${Date.now()}`,
              channel: 'SMS' as const,
              recipientMasked: maskPhone(c.complainantPhone),
              messageEn: payload.smsMessageEn,
              messageSw: payload.smsMessageSw,
              sentAt: nowIso,
            },
            ...c.smsFeed,
          ]
        : c.smsFeed;

    const updated: CaseRecord = {
      ...c,
      status: payload.newStatus,
      officerAssignedTrack: payload.assignedTrack ?? c.officerAssignedTrack,
      assignedOfficer: payload.assignedOfficer ?? c.assignedOfficer,
      hearingDate: payload.hearingDate !== undefined ? payload.hearingDate : c.hearingDate,
      advocateResponseDueAt: payload.dueDate ?? c.advocateResponseDueAt,
      adtCauseNumber: payload.adtCauseNumber ?? c.adtCauseNumber,
      adtComplianceStatus: payload.adtComplianceStatus ?? c.adtComplianceStatus,
      updatedAt: nowIso,
      auditLogs: [newAudit, ...c.auditLogs],
      smsFeed: newSms,
    };
    db.cases[caseIdx] = updated;

    db.notifications = [
      {
        id: `notif-${Date.now()}`,
        userId: updated.submittedByUserId,
        roleTargets: ['citizen', 'acc_officer', 'commissioner'],
        type: payload.newStatus === 'PROSECUTION_ADT' ? 'urgent' : 'case_update',
        title: `${updated.fileRefNo}: ${payload.actionLabel}`,
        message: payload.smsMessageEn || `Status moved to ${payload.newStatus.replace(/_/g, ' ')}.`,
        caseId: updated.id,
        fileRefNo: updated.fileRefNo,
        trackingCode: updated.trackingCode,
        read: false,
        createdAt: nowIso,
      },
      ...db.notifications,
    ];
    saveDb(db);
    return updated;
  },

  updateAssessment(caseId: string, assessment: AiAssessment): CaseRecord | null {
    const db = readDb();
    const nowIso = new Date().toISOString();
    const caseIdx = db.cases.findIndex((c) => c.id === caseId);
    if (caseIdx === -1) return null;

    const c = db.cases[caseIdx];
    const updated: CaseRecord = {
      ...c,
      aiRecommendedTrack: assessment.recommendedTrack,
      severity: assessment.severity ?? c.severity,
      priorityScore: assessment.priorityScore ?? c.priorityScore,
      aiAssessment: assessment,
      updatedAt: nowIso,
      auditLogs: [
        {
          id: `aud-${Date.now()}`,
          actorName: 'ACC Gemini Legal Intelligence',
          actorRole: 'investigator',
          action: `Statutory AI Analysis Updated (${assessment.modelVersion})`,
          previousState: c.status,
          newState: c.status,
          createdAt: nowIso,
        },
        ...c.auditLogs,
      ],
    };
    db.cases[caseIdx] = updated;
    saveDb(db);
    return updated;
  },

  // === NOTIFICATIONS ===
  listNotificationsForUser(user: UserProfile): AppNotification[] {
    return readDb().notifications.filter((n) => {
      if (n.userId && n.userId === user.id) return true;
      if (user.role === 'citizen') return false;
      return n.roleTargets.includes(user.role) || user.role === 'admin';
    });
  },

  markNotificationRead(id: string): AppNotification | null {
    const db = readDb();
    const idx = db.notifications.findIndex((n) => n.id === id);
    if (idx === -1) return null;
    const found: AppNotification = { ...db.notifications[idx], read: true };
    db.notifications[idx] = found;
    saveDb(db);
    return found;
  },

  markAllNotificationsRead(user: UserProfile): void {
    const db = readDb();
    db.notifications = db.notifications.map((n) => {
      const owns =
        (n.userId && n.userId === user.id) ||
        (user.role !== 'citizen' && (n.roleTargets.includes(user.role) || user.role === 'admin'));
      return owns ? { ...n, read: true } : n;
    });
    saveDb(db);
  },

  deleteNotification(id: string): void {
    const db = readDb();
    db.notifications = db.notifications.filter((n) => n.id !== id);
    saveDb(db);
  },

  // === LIVE ANALYTICS (ZERO HARDCODED NUMBERS) ===
  getAnalytics(): AnalyticsResponse {
    const db = readDb();
    const cases = db.cases;
    const advocates = db.advocates;

    const totalComplaints = cases.length;
    const pendingReview = cases.filter(
      (c) =>
        c.status === 'RECEIVED' ||
        c.status === 'UNDER_REVIEW' ||
        c.status === 'AWAITING_ADVOCATE_RESPONSE'
    ).length;
    const highRiskCases = cases.filter((c) => getCaseSeverity(c) === 'High').length;
    const resolvedCases = cases.filter(
      (c) => c.status === 'RESOLVED' || c.status === 'REJECTED_CLOSED'
    ).length;
    const activeAdtProsecutions = cases.filter(
      (c) => c.status === 'PROSECUTION_ADT' || c.status === 'ADT_HEARING_AND_COMPLIANCE'
    ).length;
    const ihadrCount = cases.filter(
      (c) =>
        c.status === 'IHADR_MEDIATION' ||
        c.status === 'RESOLVED' ||
        c.aiRecommendedTrack === 'ADR_RECONCILIATION'
    ).length;

    const now = new Date();
    const overdueDeadlines = cases.filter(
      (c) =>
        c.status === 'AWAITING_ADVOCATE_RESPONSE' &&
        c.advocateResponseDueAt &&
        new Date(c.advocateResponseDueAt) < now
    ).length;

    const categoryMap = new Map<string, number>();
    const trackMap = new Map<CaseTrack, number>();
    const monthMap = new Map<string, { count: number; resolvedCount: number }>();

    cases.forEach((c) => {
      const cat = getCaseClassificationCategory(c);
      categoryMap.set(cat, (categoryMap.get(cat) ?? 0) + 1);

      const tr = c.officerAssignedTrack ?? c.aiRecommendedTrack;
      trackMap.set(tr, (trackMap.get(tr) ?? 0) + 1);

      const monthKey = c.createdAt.slice(0, 7);
      const prev = monthMap.get(monthKey) ?? { count: 0, resolvedCount: 0 };
      monthMap.set(monthKey, {
        count: prev.count + 1,
        resolvedCount:
          prev.resolvedCount + (c.status === 'RESOLVED' || c.status === 'REJECTED_CLOSED' ? 1 : 0),
      });
    });

    const byCategory = Array.from(categoryMap.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);

    const byTrack = Array.from(trackMap.entries()).map(([track, count]) => ({ track, count }));

    const bySoppec = SOPPEC_TAXONOMY.map((s) => ({
      code: s.code,
      title: s.titleEn,
      count: cases.filter((c) => c.aiAssessment.soppecCodes.includes(s.code)).length,
    }))
      .filter((x) => x.count > 0)
      .sort((a, b) => b.count - a.count);

    const monthlyTrends = Array.from(monthMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, vals]) => {
        const dt = new Date(`${month}-01T00:00:00Z`);
        const label = dt.toLocaleString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
        return { month, label, ...vals };
      });

    const repeatOffenders = advocates.filter(
      (a) =>
        a.activeComplaints >= 2 ||
        a.pcStatus === 'struck_off' ||
        a.pcStatus === 'unregistered_suspect'
    );

    const recentActivity = cases
      .flatMap((c) =>
        c.auditLogs.map((log) => ({
          id: log.id,
          caseId: c.id,
          fileRefNo: c.fileRefNo,
          respondentName: c.respondentNameRaw,
          actorName: log.actorName,
          actorRole: log.actorRole,
          action: log.action,
          previousState: log.previousState,
          newState: log.newState,
          createdAt: log.createdAt,
        }))
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 12);

    return {
      kpis: {
        totalComplaints,
        pendingReview,
        highRiskCases,
        resolvedCases,
        activeAdtProsecutions,
        ihadrRoutingRate: totalComplaints > 0 ? Math.round((ihadrCount / totalComplaints) * 100) : 0,
        resolutionRate:
          totalComplaints > 0 ? Math.round((resolvedCases / totalComplaints) * 100) : 0,
        overdueDeadlines,
        verifiedAdvocatesCount: advocates.filter((a) => a.pcStatus === 'active').length,
        pendingAdvocateApplications: db.advocateApplications.filter(
          (a) => a.status === 'Pending'
        ).length,
      },
      byCategory,
      byTrack,
      bySoppec,
      monthlyTrends,
      repeatOffenders,
      recentActivity,
    };
  },

  // === SECURITY AUDIT TRAIL ===
  addSecurityAudit(event: Omit<SecurityAuditEvent, 'id' | 'createdAt'>): SecurityAuditEvent {
    const db = readDb();
    const entry: SecurityAuditEvent = {
      ...event,
      id: `secaud-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      createdAt: new Date().toISOString(),
    };
    db.securityAuditLogs = [entry, ...db.securityAuditLogs].slice(0, 1000);
    saveDb(db);
    return entry;
  },

  listSecurityAuditLogs(filters?: {
    eventType?: SecurityAuditEventType | 'ALL';
    severity?: 'info' | 'warning' | 'critical' | 'ALL';
    search?: string;
    limit?: number;
  }): SecurityAuditEvent[] {
    let logs = readDb().securityAuditLogs;
    if (filters?.eventType && filters.eventType !== 'ALL') {
      logs = logs.filter((l) => l.eventType === filters.eventType);
    }
    if (filters?.severity && filters.severity !== 'ALL') {
      logs = logs.filter((l) => l.severity === filters.severity);
    }
    if (filters?.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      logs = logs.filter(
        (l) =>
          (l.actorEmail || '').toLowerCase().includes(q) ||
          (l.actorName || '').toLowerCase().includes(q) ||
          l.ipAddress.toLowerCase().includes(q) ||
          l.details.toLowerCase().includes(q) ||
          (l.targetResource || '').toLowerCase().includes(q)
      );
    }
    return logs.slice(0, filters?.limit ?? 200);
  },

  getSecurityAuditSummary() {
    const logs = readDb().securityAuditLogs;
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    const last24 = logs.filter((l) => new Date(l.createdAt).getTime() >= cutoff);
    return {
      totalEvents: logs.length,
      failedLogins24h: last24.filter((l) => l.eventType === 'LOGIN_FAILED').length,
      suspiciousEvents24h: last24.filter(
        (l) => l.eventType === 'SUSPICIOUS_ACTIVITY' || l.eventType === 'ACCOUNT_LOCKED'
      ).length,
      sensitiveAccesses24h: last24.filter((l) => l.eventType === 'SENSITIVE_DATA_ACCESS').length,
      roleOrPermissionChanges24h: last24.filter(
        (l) => l.eventType === 'ROLE_CHANGED' || l.eventType === 'PERMISSION_CHANGED'
      ).length,
    };
  },

  // === SYSTEM ADMIN TROUBLESHOOTING, STAFF APPROVALS & RECOVERY TICKETS ===
  getActiveSessionCount(): number {
    return readDb().sessions.length;
  },

  findUserByAnyIdentifier(identifier: string): StoredUser | null {
    const q = identifier.trim().toLowerCase();
    if (!q) return null;
    return (
      readDb().users.find(
        (u) =>
          u.email.toLowerCase() === q ||
          u.phone.toLowerCase() === q ||
          (u.nationalId || '').toLowerCase() === q ||
          (u.admissionNumber || '').toLowerCase() === q ||
          (u.staffNumber || '').toLowerCase() === q ||
          u.fullName.toLowerCase() === q
      ) ?? null
    );
  },

  reviewStaffRequest(
    userId: string,
    decision: 'Approved' | 'Rejected',
    assignedRole: UserRole,
    actorName: string,
    note: string
  ): UserProfile | null {
    const db = readDb();
    const nowIso = new Date().toISOString();
    const idx = db.users.findIndex((u) => u.id === userId);
    if (idx === -1) return null;
    const u = db.users[idx];

    const nextRole: UserRole = decision === 'Approved' ? assignedRole : 'citizen';
    const nextStatus: 'Verified' | 'Pending' | 'Unverified' =
      decision === 'Approved' ? 'Verified' : 'Unverified';

    const nextUser: StoredUser = {
      ...u,
      role: nextRole,
      verificationStatus: nextStatus,
      requestedStaffRole: decision === 'Approved' ? undefined : u.requestedStaffRole,
      accountStatusNote:
        note.trim() ||
        (decision === 'Approved'
          ? `Approved for ${assignedRole} access by ${actorName}.`
          : `Staff request declined by ${actorName}.`),
      activityHistory: [
        {
          id: `act-${Date.now()}`,
          action:
            decision === 'Approved'
              ? `System Admin (${actorName}) approved staff access as ${assignedRole}`
              : `System Admin (${actorName}) declined staff access request`,
          timestamp: nowIso,
        },
        ...(u.activityHistory ?? []),
      ].slice(0, 30),
    };
    db.users[idx] = nextUser;
    db.notifications = [
      {
        id: `notif-${Date.now()}-staffres`,
        userId: u.id,
        roleTargets: [nextRole],
        type: 'system',
        title:
          decision === 'Approved'
            ? `Staff Account Approved (${assignedRole})`
            : 'Staff Access Request Declined',
        message:
          decision === 'Approved'
            ? `Your ACC Commission account has been approved by System Admin. Sign in using ${u.email}.`
            : `Your staff access request was declined: ${note || 'Contact System Administrator.'}`,
        read: false,
        createdAt: nowIso,
      },
      ...db.notifications,
    ];
    saveDb(db);
    accCache.invalidateUserSessions(userId);
    return toUserProfile(nextUser);
  },

  adminResetUserPassword(
    userId: string,
    newPasswordHash: string,
    actorName: string,
    note?: string
  ): UserProfile | null {
    const db = readDb();
    const nowIso = new Date().toISOString();
    const idx = db.users.findIndex((u) => u.id === userId);
    if (idx === -1) return null;
    const u = db.users[idx];
    const nextUser: StoredUser = {
      ...u,
      passwordHash: newPasswordHash,
      accountStatusNote:
        note?.trim() || `Temporary PIN/Password reset issued by System Admin (${actorName}).`,
      activityHistory: [
        {
          id: `act-${Date.now()}`,
          action: `PIN/Password reset by System Admin (${actorName})`,
          timestamp: nowIso,
        },
        ...(u.activityHistory ?? []),
      ].slice(0, 30),
    };
    db.users[idx] = nextUser;
    db.sessions = db.sessions.filter((s) => s.userId !== userId);
    saveDb(db);
    accCache.invalidateUserSessions(userId);
    return toUserProfile(nextUser);
  },

  updateUserVerificationStatus(
    userId: string,
    verificationStatus: 'Verified' | 'Pending' | 'Unverified',
    actorName: string,
    note?: string
  ): UserProfile | null {
    const db = readDb();
    const nowIso = new Date().toISOString();
    const idx = db.users.findIndex((u) => u.id === userId);
    if (idx === -1) return null;
    const u = db.users[idx];
    const nextUser: StoredUser = {
      ...u,
      verificationStatus,
      accountStatusNote: note?.trim() || `Status updated to ${verificationStatus} by ${actorName}.`,
      activityHistory: [
        {
          id: `act-${Date.now()}`,
          action: `Account verification status set to ${verificationStatus} by ${actorName}`,
          timestamp: nowIso,
        },
        ...(u.activityHistory ?? []),
      ].slice(0, 30),
    };
    db.users[idx] = nextUser;
    if (verificationStatus !== 'Verified') {
      db.sessions = db.sessions.filter((s) => s.userId !== userId);
    }
    saveDb(db);
    accCache.invalidateUserSessions(userId);
    return toUserProfile(nextUser);
  },

  createRecoveryTicket(params: {
    issueType: RecoveryIssueType;
    requestedRole: UserRole | 'unknown';
    identifierProvided: string;
    fullNameProvided?: string;
    contactEmailOrPhone: string;
    notes: string;
  }): RecoveryTicket {
    const db = readDb();
    const nowIso = new Date().toISOString();
    const matched = this.findUserByAnyIdentifier(params.identifierProvided);

    const ticket: RecoveryTicket = {
      id: `rec-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      issueType: params.issueType,
      requestedRole: params.requestedRole,
      identifierProvided: params.identifierProvided.trim(),
      fullNameProvided: params.fullNameProvided?.trim() || undefined,
      contactEmailOrPhone: params.contactEmailOrPhone.trim(),
      notes: params.notes.trim(),
      matchedUserId: matched?.id ?? null,
      matchedUserEmail: matched?.email ?? null,
      matchedUserRole: matched?.role ?? null,
      status: 'Open',
      createdAt: nowIso,
    };

    db.recoveryTickets = [ticket, ...db.recoveryTickets].slice(0, 500);
    db.notifications = [
      {
        id: `notif-${Date.now()}-rec`,
        roleTargets: ['admin'],
        type: 'system',
        title: `Troubleshooting Ticket (${params.issueType.replace(/_/g, ' ')})`,
        message: `Account help requested for "${params.identifierProvided.trim()}" (${params.contactEmailOrPhone.trim()}).`,
        read: false,
        createdAt: nowIso,
      },
      ...db.notifications,
    ];
    saveDb(db);
    return ticket;
  },

  listRecoveryTickets(): RecoveryTicket[] {
    return readDb().recoveryTickets;
  },

  resolveRecoveryTicket(
    ticketId: string,
    status: 'Resolved' | 'Dismissed',
    resolutionNote: string,
    actorName: string
  ): RecoveryTicket | null {
    const db = readDb();
    const idx = db.recoveryTickets.findIndex((t) => t.id === ticketId);
    if (idx === -1) return null;
    const updated: RecoveryTicket = {
      ...db.recoveryTickets[idx],
      status,
      resolutionNote: resolutionNote.trim(),
      resolvedBy: actorName,
      resolvedAt: new Date().toISOString(),
    };
    db.recoveryTickets[idx] = updated;
    saveDb(db);
    return updated;
  },
};


