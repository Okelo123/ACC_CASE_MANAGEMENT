import dotenv from 'dotenv';
import express, { NextFunction, Response } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import {
  AuthenticatedRequest,
  createHumanChallenge,
  createSessionToken,
  hashPassword,
  requireAuth,
  requireRoles,
  signFileUrl,
  verifyFileSignature,
  verifyHumanChallenge,
  verifyPassword,
  verifySessionTokenFormat,
} from './server/auth';
import { accCache, applyNoStoreHeaders, TTL_POLICIES } from './server/cache';
import {
  dbRepo,
  saveUploadedBuffer,
  toCitizenCaseView,
  toOfficerCaseView,
  toUserProfile,
  UPLOADS_BASE_DIR,
} from './server/db';
import {
  analyzeComplaintWithGemini,
  draftStatutoryDocumentWithGemini,
  queryAiAssistant,
  transcribeVoiceComplaint,
  verifyAdvocateDocumentsWithGemini,
} from './server/geminiTriage';
import {
  authRateLimiter,
  getClientIp,
  getSecurityHeadersConfig,
  resolveRateLimitCategory,
  securityHeadersMiddleware,
} from './server/security';
import { isStaffRole } from './src/lib/caseHelpers';
import {
  Advocate,
  AdvocateApplication,
  AnalyticsResponse,
  CaseRecord,
  CaseStatus,
  CaseTrack,
  EvidenceFile,
  RecoveryIssueType,
  SecurityAuditEventType,
  UserRole,
} from './src/types/acc';

dotenv.config();

const STAFF_ROLES: UserRole[] = [
  'investigator',
  'acc_officer',
  'mediator',
  'adt_prosecutor',
  'commissioner',
  'admin',
];

const DECISION_ROLES: UserRole[] = [
  'investigator',
  'acc_officer',
  'mediator',
  'adt_prosecutor',
  'commissioner',
  'admin',
];

const uploadMemory = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 12 },
});

async function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(securityHeadersMiddleware);
  app.use(express.json({ limit: '6mb' }));

  // Attach authenticated user from Authorization: Bearer header if present
  app.use((req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      const parsed = verifySessionTokenFormat(token);
      if (parsed) {
        const user = dbRepo.getUserBySessionToken(token);
        if (user) {
          req.authUser = toUserProfile(user);
          req.authToken = token;
        }
      }
    }
    next();
  });

  // === HEALTH & AUTH BOOTSTRAP STATUS ===
  app.get('/api/health', (_req, res) => {
    const cases = dbRepo.listCases();
    const advocates = dbRepo.getAdvocates();
    res.json({
      status: 'ok',
      registryCases: cases.length,
      rollAdvocates: advocates.length,
      hasAdminUser: dbRepo.hasAdminUser(),
      geminiConfigured:
        Boolean(process.env.GEMINI_API_KEY) &&
        process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY',
    });
  });

  app.get('/api/auth/bootstrap-status', (_req, res) => {
    res.json({
      needsAdminBootstrap: !dbRepo.hasAdminUser(),
      passcodeConfigured: Boolean(process.env.ACC_ADMIN_PASSCODE?.trim()),
    });
  });

  // One-time atomic first-run Commission Admin setup when no Admin user exists yet
  app.post('/api/auth/bootstrap-admin', (req, res) => {
    if (dbRepo.hasAdminUser()) {
      res.status(409).json({
        error: 'Commission Admin account is already configured. Please sign in normally.',
      });
      return;
    }

    const { fullName, email, phone, password } = req.body as {
      fullName?: string;
      email?: string;
      phone?: string;
      password?: string;
    };

    if (!fullName?.trim() || !email?.trim() || !password || password.length < 8) {
      res.status(400).json({
        error: 'Full name, email, and a password of at least 8 characters are required.',
      });
      return;
    }

    if (dbRepo.findUserByEmail(email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const created = dbRepo.createUser({
      fullName,
      email,
      phone: phone || '+254700000000',
      passwordHash: hashPassword(password),
      role: 'admin',
      verificationStatus: 'Verified',
    });

    const session = createSessionToken(created.id, created.role);
    dbRepo.saveSession(session.token, created.id, session.expiresAt);

    res.status(201).json({
      token: session.token,
      user: toUserProfile(created),
    });
  });

  // Server-signed "Are You Human?" Security Challenge
  app.get('/api/auth/human-challenge', (_req, res) => {
    applyNoStoreHeaders(res);
    res.json(createHumanChallenge());
  });

  // Citizen Self-Registration (strictly assigns 'citizen' role + requires human check)
  app.post('/api/auth/register', (req, res) => {
    const { fullName, email, phone, password, humanChallengeToken, humanAnswer } = req.body as {
      fullName?: string;
      email?: string;
      phone?: string;
      password?: string;
      humanChallengeToken?: string;
      humanAnswer?: string;
    };

    if (!verifyHumanChallenge(humanChallengeToken || '', humanAnswer || '')) {
      res.status(400).json({
        error: 'Please complete the "Are you human?" security verification check correctly.',
      });
      return;
    }

    if (!fullName?.trim() || !email?.trim() || !phone?.trim() || !password || password.length < 8) {
      res.status(400).json({
        error: 'Full name, email, mobile phone, and password (min 8 chars) are required.',
      });
      return;
    }

    if (dbRepo.findUserByEmail(email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const created = dbRepo.createUser({
      fullName,
      email,
      phone,
      passwordHash: hashPassword(password),
      role: 'citizen',
      verificationStatus: 'Verified',
    });

    const session = createSessionToken(created.id, created.role);
    dbRepo.saveSession(session.token, created.id, session.expiresAt);

    res.status(201).json({
      token: session.token,
      user: toUserProfile(created),
    });
  });

  // Staff Member Onboarding Request (requires Admin Approval; never self-assigns staff role)
  app.post('/api/auth/staff-request', (req, res) => {
    const ip = getClientIp(req);
    const {
      fullName,
      email,
      phone,
      password,
      requestedStaffRole,
      staffNumber,
      humanChallengeToken,
      humanAnswer,
    } = req.body as {
      fullName?: string;
      email?: string;
      phone?: string;
      password?: string;
      requestedStaffRole?: UserRole;
      staffNumber?: string;
      humanChallengeToken?: string;
      humanAnswer?: string;
    };

    if (!verifyHumanChallenge(humanChallengeToken || '', humanAnswer || '')) {
      res.status(400).json({
        error: 'Please complete the "Are you human?" security verification check correctly.',
      });
      return;
    }

    const validStaffRoles: UserRole[] = [
      'acc_officer',
      'investigator',
      'mediator',
      'adt_prosecutor',
      'commissioner',
      'admin',
    ];

    if (
      !fullName?.trim() ||
      !email?.trim() ||
      !phone?.trim() ||
      !password ||
      password.length < 8 ||
      !requestedStaffRole ||
      !validStaffRoles.includes(requestedStaffRole)
    ) {
      res.status(400).json({
        error:
          'Full name, official email, phone, password (min 8 chars), and target Commission role are required.',
      });
      return;
    }

    if (dbRepo.findUserByEmail(email)) {
      res.status(409).json({ error: 'An account with this email already exists. Check account status or sign in.' });
      return;
    }

    const created = dbRepo.createUser({
      fullName,
      email,
      phone,
      passwordHash: hashPassword(password),
      role: 'citizen', // Enforced: staff privileges granted ONLY after System Admin approval
      verificationStatus: 'Pending',
      requestedStaffRole,
      staffNumber: staffNumber?.trim() || 'PF-PENDING',
    });

    dbRepo.addSecurityAudit({
      eventType: 'PERMISSION_CHANGED',
      severity: 'info',
      actorUserId: created.id,
      actorEmail: created.email,
      actorName: created.fullName,
      actorRole: 'citizen',
      targetResource: `/api/auth/staff-request (${requestedStaffRole})`,
      ipAddress: ip,
      details: `Staff onboarding request submitted for "${requestedStaffRole}" (awaiting System Admin approval).`,
    });

    res.status(201).json({
      ok: true,
      message:
        'Your Commission staff access request is Pending System Admin Approval. Use "Check Account Status" anytime to confirm activation before signing in.',
      user: toUserProfile(created),
    });
  });

  // Public Account & Approval Status Check (Rate-limited + Are-You-Human protected; masked output)
  app.post('/api/auth/account-check', (req, res) => {
    applyNoStoreHeaders(res);
    const ip = getClientIp(req);
    const { identifier, humanChallengeToken, humanAnswer } = req.body as {
      identifier?: string;
      humanChallengeToken?: string;
      humanAnswer?: string;
    };

    if (!verifyHumanChallenge(humanChallengeToken || '', humanAnswer || '')) {
      res.status(400).json({
        error: 'Please complete the "Are you human?" security verification check correctly.',
      });
      return;
    }

    if (!identifier?.trim()) {
      res.status(400).json({ error: 'Enter your email, National ID, Admission No., or Staff ID.' });
      return;
    }

    const gate = authRateLimiter.checkAllowed(ip, `chk:${identifier.trim().toLowerCase()}`, 'citizen');
    if (!gate.allowed) {
      res.status(429).json({ error: gate.reason });
      return;
    }

    const user = dbRepo.findUserByAnyIdentifier(identifier);
    if (!user) {
      authRateLimiter.recordFailure(ip, `chk:${identifier.trim().toLowerCase()}`, 'citizen');
      res.json({
        found: false,
        message:
          'No registered Citizen, Advocate, or Commission Staff account matched that identifier. Citizens may register; Advocates should use Direct Onboarding.',
      });
      return;
    }

    const lockInfo = authRateLimiter.getAccountLockStatus({
      email: user.email,
      nationalId: user.nationalId,
      admissionNumber: user.admissionNumber,
    });
    const emailParts = user.email.split('@');
    const maskedEmail =
      emailParts.length === 2
        ? `${emailParts[0].slice(0, 2)}***@${emailParts[1]}`
        : '***';

    const openTickets = dbRepo
      .listRecoveryTickets()
      .filter((t) => t.matchedUserId === user.id && t.status === 'Open').length;

    res.json({
      found: true,
      verificationStatus: user.verificationStatus,
      assignedRole: user.role,
      requestedStaffRole: user.requestedStaffRole ?? null,
      maskedEmail,
      isAdvocateIdentity: Boolean(user.nationalId && user.admissionNumber),
      isRateLocked: lockInfo.isRateLocked,
      lockedUntil: lockInfo.lockedUntil,
      openRecoveryTickets: openTickets,
      statusNote: user.accountStatusNote || null,
      guidance:
        lockInfo.isRateLocked
          ? 'Your account is temporarily rate-locked due to failed sign-in attempts. Wait 15 minutes or submit a troubleshooting request for System Admin unlock.'
          : user.verificationStatus === 'Pending'
          ? user.requestedStaffRole
            ? `Your ${user.requestedStaffRole} staff request is Pending System Admin approval.`
            : 'Your Advocate verification dossier is Pending System Admin approval.'
          : user.verificationStatus === 'Unverified'
          ? 'Your account is currently suspended/unverified. Contact System Admin via Forgot PIN / Account Help.'
          : Boolean(user.nationalId && user.admissionNumber)
          ? 'Approved & Active. Sign in on the Advocate tab using your National ID Number, Admission Number, and Password.'
          : 'Verified & Active. Sign in on your role portal using your email and password.',
    });
  });

  // Forgot PIN / Password / Username Troubleshooting Ticket Submission
  app.post('/api/auth/recover-request', (req, res) => {
    const ip = getClientIp(req);
    const {
      issueType,
      requestedRole,
      identifierProvided,
      fullNameProvided,
      contactEmailOrPhone,
      notes,
      humanChallengeToken,
      humanAnswer,
    } = req.body as {
      issueType?: RecoveryIssueType;
      requestedRole?: UserRole | 'unknown';
      identifierProvided?: string;
      fullNameProvided?: string;
      contactEmailOrPhone?: string;
      notes?: string;
      humanChallengeToken?: string;
      humanAnswer?: string;
    };

    if (!verifyHumanChallenge(humanChallengeToken || '', humanAnswer || '')) {
      res.status(400).json({
        error: 'Please complete the "Are you human?" security verification check correctly.',
      });
      return;
    }

    if (!identifierProvided?.trim() || !contactEmailOrPhone?.trim()) {
      res.status(400).json({
        error: 'Please provide your account identifier (email, name, National ID, or Admission No.) and a contact email or phone.',
      });
      return;
    }

    const ticket = dbRepo.createRecoveryTicket({
      issueType: issueType || 'forgot_pin_password',
      requestedRole: requestedRole || 'unknown',
      identifierProvided,
      fullNameProvided,
      contactEmailOrPhone,
      notes: notes || 'Requested System Admin account recovery / PIN reset assistance.',
    });

    dbRepo.addSecurityAudit({
      eventType: 'SENSITIVE_DATA_ACCESS',
      severity: 'warning',
      actorEmail: contactEmailOrPhone.trim(),
      actorRole: 'anonymous',
      targetResource: `/api/auth/recover-request (${ticket.id})`,
      ipAddress: ip,
      details: `Submitted "${ticket.issueType}" recovery ticket for "${identifierProvided.trim()}".`,
    });

    res.status(201).json({
      ok: true,
      ticketId: ticket.id,
      message:
        'Your troubleshooting ticket has been dispatched to the ACC System Administrator. Once verified, System Admin can reset your PIN/password, confirm your username, or unlock your account.',
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const ip = getClientIp(req);
    const userAgent = String(req.headers['user-agent'] || '').slice(0, 180);
    const {
      authType,
      email,
      nationalId,
      admissionNumber,
      password,
      humanChallengeToken,
      humanAnswer,
    } = req.body as {
      authType?: 'standard' | 'advocate';
      email?: string;
      nationalId?: string;
      admissionNumber?: string;
      password?: string;
      humanChallengeToken?: string;
      humanAnswer?: string;
    };

    if (!verifyHumanChallenge(humanChallengeToken || '', humanAnswer || '')) {
      res.status(400).json({
        error: 'Please complete the "Are you human?" security check before signing in.',
      });
      return;
    }

    const isAdvocateLogin =
      authType === 'advocate' || (Boolean(nationalId?.trim()) && Boolean(admissionNumber?.trim()));

    const lookupUser = isAdvocateLogin
      ? nationalId && admissionNumber
        ? dbRepo.findUserByProfessionalIdentity(nationalId, admissionNumber)
        : null
      : email
      ? dbRepo.findUserByEmail(email)
      : null;

    const category = resolveRateLimitCategory(
      isAdvocateLogin ? 'advocate' : 'standard',
      lookupUser?.role ?? null
    );
    const accountKey = isAdvocateLogin
      ? `adv:${(nationalId || '').trim().toLowerCase()}|${(admissionNumber || '').trim().toLowerCase()}`
      : `email:${(email || '').trim().toLowerCase()}`;

    // Check dual IP + Account rate limits before processing credentials
    const gate = authRateLimiter.checkAllowed(ip, accountKey, category);
    if (!gate.allowed) {
      res.setHeader('Retry-After', String(gate.retryAfterSeconds));
      dbRepo.addSecurityAudit({
        eventType: 'SUSPICIOUS_ACTIVITY',
        severity: 'critical',
        actorUserId: lookupUser?.id ?? null,
        actorEmail: lookupUser?.email || email?.trim().toLowerCase() || accountKey,
        actorRole: lookupUser?.role ?? 'anonymous',
        targetResource: '/api/auth/login',
        ipAddress: ip,
        userAgent,
        details: `Blocked ${category} login attempt while temporarily locked out (${gate.reason})`,
      });
      res.status(429).json({
        error: gate.reason,
        retryAfterSeconds: gate.retryAfterSeconds,
        lockedUntil: gate.lockedUntil,
      });
      return;
    }

    if (isAdvocateLogin) {
      if (!nationalId?.trim() || !admissionNumber?.trim() || !password) {
        res.status(400).json({
          error: 'National ID Number, Advocate Admission Number, and password are required.',
        });
        return;
      }

      const advUser = lookupUser;
      if (!advUser || !verifyPassword(password, advUser.passwordHash)) {
        const failInfo = authRateLimiter.recordFailure(ip, accountKey, category);
        if (failInfo.lockedNow && advUser) {
          dbRepo.revokeAllUserSessions(advUser.id);
        }
        dbRepo.addSecurityAudit({
          eventType: failInfo.lockedNow ? 'ACCOUNT_LOCKED' : 'LOGIN_FAILED',
          severity: failInfo.lockedNow || failInfo.suspiciousSpray ? 'critical' : 'warning',
          actorUserId: advUser?.id ?? null,
          actorEmail: advUser?.email || `${nationalId.trim()}|${admissionNumber.trim()}`,
          actorRole: advUser?.role ?? 'advocate',
          targetResource: '/api/auth/login (advocate)',
          ipAddress: ip,
          userAgent,
          details: failInfo.lockedNow
            ? `Advocate login locked for 15 minutes after ${failInfo.attempts}/${failInfo.maxAttempts} failed attempts.`
            : `Failed Advocate sign-in attempt (${failInfo.attempts}/${failInfo.maxAttempts}; ${failInfo.remainingAttempts} remaining).`,
        });
        if (failInfo.suspiciousSpray) {
          dbRepo.addSecurityAudit({
            eventType: 'SUSPICIOUS_ACTIVITY',
            severity: 'critical',
            actorRole: 'anonymous',
            targetResource: '/api/auth/login',
            ipAddress: ip,
            userAgent,
            details: `Suspicious multi-account credential failure burst detected from IP ${ip}.`,
          });
        }
        const status = failInfo.lockedNow ? 429 : 401;
        if (failInfo.lockedNow && failInfo.retryAfterSeconds > 0) {
          res.setHeader('Retry-After', String(failInfo.retryAfterSeconds));
        }
        res.status(status).json({
          error: failInfo.lockedNow
            ? `Too many failed Advocate sign-in attempts (${failInfo.maxAttempts} allowed per 15 minutes). Account temporarily locked for 15 minutes.`
            : `Invalid National ID Number, Admission Number, or password. ${failInfo.remainingAttempts} attempt${failInfo.remainingAttempts === 1 ? '' : 's'} remaining before temporary lockout.`,
          remainingAttempts: failInfo.remainingAttempts,
          lockedUntil: failInfo.lockedUntil,
        });
        return;
      }

      authRateLimiter.recordSuccess(ip, accountKey, category);
      const session = createSessionToken(advUser.id, advUser.role);
      dbRepo.saveSession(session.token, advUser.id, session.expiresAt);
      dbRepo.recordUserActivity(
        advUser.id,
        `Signed in via Advocate Professional Identity (Adm ${admissionNumber.trim()})`
      );
      dbRepo.addSecurityAudit({
        eventType: 'LOGIN_SUCCESS',
        severity: 'info',
        actorUserId: advUser.id,
        actorEmail: advUser.email,
        actorName: advUser.fullName,
        actorRole: advUser.role,
        targetResource: '/api/auth/login (advocate)',
        ipAddress: ip,
        userAgent,
        details: `Successful Advocate identity sign-in (Adm ${admissionNumber.trim()}).`,
      });
      const refreshed = dbRepo.findUserById(advUser.id) ?? advUser;
      res.json({ token: session.token, user: toUserProfile(refreshed) });
      return;
    }

    if (!email?.trim() || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const user = lookupUser;
    const configuredAdminPasscode = process.env.ACC_ADMIN_PASSCODE?.trim();

    if (!user) {
      // Optional env-configured initial admin passcode login if no admin exists yet
      if (
        configuredAdminPasscode &&
        !dbRepo.hasAdminUser() &&
        password === configuredAdminPasscode
      ) {
        const created = dbRepo.createUser({
          fullName: 'Commission Administrator',
          email,
          phone: '+254202224029',
          passwordHash: hashPassword(password),
          role: 'admin',
          verificationStatus: 'Verified',
        });
        authRateLimiter.recordSuccess(ip, accountKey, 'staff');
        const session = createSessionToken(created.id, created.role);
        dbRepo.saveSession(session.token, created.id, session.expiresAt);
        dbRepo.addSecurityAudit({
          eventType: 'LOGIN_SUCCESS',
          severity: 'info',
          actorUserId: created.id,
          actorEmail: created.email,
          actorName: created.fullName,
          actorRole: created.role,
          targetResource: '/api/auth/login',
          ipAddress: ip,
          userAgent,
          details: 'Initial Commission Administrator signed in via configured bootstrap passcode.',
        });
        res.json({ token: session.token, user: toUserProfile(created) });
        return;
      }

      const failInfo = authRateLimiter.recordFailure(ip, accountKey, category);
      dbRepo.addSecurityAudit({
        eventType: failInfo.lockedNow ? 'ACCOUNT_LOCKED' : 'LOGIN_FAILED',
        severity: failInfo.lockedNow || failInfo.suspiciousSpray ? 'critical' : 'warning',
        actorEmail: email.trim().toLowerCase(),
        actorRole: 'anonymous',
        targetResource: '/api/auth/login',
        ipAddress: ip,
        userAgent,
        details: `Failed sign-in for unknown email (${failInfo.attempts}/${failInfo.maxAttempts}).`,
      });
      if (failInfo.suspiciousSpray) {
        dbRepo.addSecurityAudit({
          eventType: 'SUSPICIOUS_ACTIVITY',
          severity: 'critical',
          actorRole: 'anonymous',
          targetResource: '/api/auth/login',
          ipAddress: ip,
          userAgent,
          details: `Suspicious multi-account credential failure burst detected from IP ${ip}.`,
        });
      }
      const status = failInfo.lockedNow ? 429 : 401;
      if (failInfo.lockedNow && failInfo.retryAfterSeconds > 0) {
        res.setHeader('Retry-After', String(failInfo.retryAfterSeconds));
      }
      res.status(status).json({
        error: failInfo.lockedNow
          ? `Too many failed sign-in attempts. Access is temporarily locked for 15 minutes.`
          : `Invalid email or password. ${failInfo.remainingAttempts} attempt${failInfo.remainingAttempts === 1 ? '' : 's'} remaining before temporary lockout.`,
        remainingAttempts: failInfo.remainingAttempts,
        lockedUntil: failInfo.lockedUntil,
      });
      return;
    }

    // Enforce professional identity authentication for advocates & pending advocate applicants
    if (
      user.role === 'advocate' ||
      (user.verificationStatus === 'Pending' && Boolean(user.admissionNumber) && Boolean(user.nationalId))
    ) {
      res.status(403).json({
        error:
          'Advocates must sign in using their National ID Number and Advocate Admission Number on the Advocate Sign In tab.',
      });
      return;
    }

    if (user.verificationStatus === 'Pending' && user.requestedStaffRole) {
      res.status(403).json({
        error: `Your Commission Staff request (${user.requestedStaffRole}) is Pending System Admin approval. Use "Check Account Status" to track activation.`,
      });
      return;
    }

    if (user.verificationStatus === 'Unverified') {
      res.status(403).json({
        error:
          user.accountStatusNote ||
          'This account is currently deactivated or declined. Submit a troubleshooting ticket under Forgot PIN / Username for System Admin assistance.',
      });
      return;
    }

    const validPassword =
      verifyPassword(password, user.passwordHash) ||
      (user.role === 'admin' &&
        Boolean(configuredAdminPasscode) &&
        password === configuredAdminPasscode);

    if (!validPassword) {
      const failInfo = authRateLimiter.recordFailure(ip, accountKey, category);
      if (failInfo.lockedNow) {
        dbRepo.revokeAllUserSessions(user.id);
      }
      dbRepo.addSecurityAudit({
        eventType: failInfo.lockedNow ? 'ACCOUNT_LOCKED' : 'LOGIN_FAILED',
        severity: failInfo.lockedNow || category === 'staff' ? 'critical' : 'warning',
        actorUserId: user.id,
        actorEmail: user.email,
        actorName: user.fullName,
        actorRole: user.role,
        targetResource: `/api/auth/login (${category})`,
        ipAddress: ip,
        userAgent,
        details: failInfo.lockedNow
          ? `${category.toUpperCase()} account locked for 15 minutes after ${failInfo.attempts}/${failInfo.maxAttempts} failed login attempts.`
          : `Invalid password for ${category} account (${failInfo.attempts}/${failInfo.maxAttempts}; ${failInfo.remainingAttempts} remaining).`,
      });
      if (failInfo.suspiciousSpray) {
        dbRepo.addSecurityAudit({
          eventType: 'SUSPICIOUS_ACTIVITY',
          severity: 'critical',
          actorUserId: user.id,
          actorEmail: user.email,
          actorRole: user.role,
          targetResource: '/api/auth/login',
          ipAddress: ip,
          userAgent,
          details: `Suspicious multi-account login failure pattern from IP ${ip}.`,
        });
      }
      const status = failInfo.lockedNow ? 429 : 401;
      if (failInfo.lockedNow && failInfo.retryAfterSeconds > 0) {
        res.setHeader('Retry-After', String(failInfo.retryAfterSeconds));
      }
      res.status(status).json({
        error: failInfo.lockedNow
          ? `Too many failed ${category === 'staff' ? 'Commission Staff' : 'Citizen'} sign-in attempts (${failInfo.maxAttempts} allowed per 15 minutes). Access is temporarily locked for 15 minutes.`
          : `Invalid email or password. ${failInfo.remainingAttempts} attempt${failInfo.remainingAttempts === 1 ? '' : 's'} remaining before temporary lockout.`,
        remainingAttempts: failInfo.remainingAttempts,
        lockedUntil: failInfo.lockedUntil,
      });
      return;
    }

    authRateLimiter.recordSuccess(ip, accountKey, category);
    const session = createSessionToken(user.id, user.role);
    dbRepo.saveSession(session.token, user.id, session.expiresAt);
    dbRepo.recordUserActivity(user.id, 'Signed in to ACC Legal Integrity Platform');
    dbRepo.addSecurityAudit({
      eventType: 'LOGIN_SUCCESS',
      severity: 'info',
      actorUserId: user.id,
      actorEmail: user.email,
      actorName: user.fullName,
      actorRole: user.role,
      targetResource: `/api/auth/login (${category})`,
      ipAddress: ip,
      userAgent,
      details: `Successful ${category} sign-in.`,
    });

    const refreshed = dbRepo.findUserById(user.id) ?? user;
    res.json({
      token: session.token,
      user: toUserProfile(refreshed),
    });
  });

  app.post('/api/auth/logout', (req: AuthenticatedRequest, res) => {
    const ip = getClientIp(req);
    if (req.authToken) {
      dbRepo.revokeSession(req.authToken);
      if (req.authUser) {
        dbRepo.addSecurityAudit({
          eventType: 'SESSION_REVOKED',
          severity: 'info',
          actorUserId: req.authUser.id,
          actorEmail: req.authUser.email,
          actorName: req.authUser.fullName,
          actorRole: req.authUser.role,
          targetResource: '/api/auth/logout',
          ipAddress: ip,
          details: 'User signed out and cached session invalidated.',
        });
      }
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    applyNoStoreHeaders(res);
    const fresh = dbRepo.findUserById(req.authUser!.id);
    if (!fresh) {
      res.status(401).json({ error: 'Session no longer valid.' });
      return;
    }
    res.json({ user: toUserProfile(fresh) });
  });

  // Admin User & Staff Role Provisioning & Management
  app.get('/api/admin/users', requireRoles('admin'), (req: AuthenticatedRequest, res) => {
    applyNoStoreHeaders(res);
    dbRepo.addSecurityAudit({
      eventType: 'SENSITIVE_DATA_ACCESS',
      severity: 'info',
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.role,
      targetResource: 'GET /api/admin/users',
      ipAddress: getClientIp(req),
      details: 'System Admin inspected Commission user & RBAC roster.',
    });
    res.json({ users: dbRepo.listUsers() });
  });

  app.post('/api/admin/users', requireRoles('admin'), (req: AuthenticatedRequest, res) => {
    const { fullName, email, phone, password, role } = req.body as {
      fullName?: string;
      email?: string;
      phone?: string;
      password?: string;
      role?: UserRole;
    };

    const allowedRoles: UserRole[] = [
      'citizen',
      'advocate',
      'investigator',
      'acc_officer',
      'mediator',
      'adt_prosecutor',
      'commissioner',
      'admin',
    ];

    if (!fullName?.trim() || !email?.trim() || !password || password.length < 8 || !role || !allowedRoles.includes(role)) {
      res.status(400).json({
        error: 'Valid fullName, email, password (min 8 chars), and official role are required.',
      });
      return;
    }

    if (dbRepo.findUserByEmail(email)) {
      res.status(409).json({ error: 'Email already registered.' });
      return;
    }

    const created = dbRepo.createUser({
      fullName,
      email,
      phone: phone || '+254202224029',
      passwordHash: hashPassword(password),
      role,
      verificationStatus: 'Verified',
    });

    dbRepo.recordUserActivity(req.authUser!.id, `Provisioned ${role} account for ${email}`);
    dbRepo.addSecurityAudit({
      eventType: 'PERMISSION_CHANGED',
      severity: 'warning',
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.role,
      targetUserId: created.id,
      targetResource: created.email,
      ipAddress: getClientIp(req),
      details: `System Admin provisioned account with initial role "${role}".`,
    });
    res.status(201).json({ user: toUserProfile(created) });
  });

  app.patch('/api/admin/users/:id/role', requireRoles('admin'), (req: AuthenticatedRequest, res) => {
    const { role } = req.body as { role?: UserRole };
    const allowedRoles: UserRole[] = [
      'citizen',
      'advocate',
      'investigator',
      'acc_officer',
      'mediator',
      'adt_prosecutor',
      'commissioner',
      'admin',
    ];
    if (!role || !allowedRoles.includes(role)) {
      res.status(400).json({ error: 'Valid target role is required.' });
      return;
    }
    if (req.params.id === req.authUser!.id && role !== 'admin') {
      res.status(400).json({ error: 'System Administrators cannot demote their own active session.' });
      return;
    }

    const updated = dbRepo.updateUserRole(req.params.id, role, req.authUser!.fullName);
    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    dbRepo.addSecurityAudit({
      eventType: 'ROLE_CHANGED',
      severity: 'warning',
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.role,
      targetUserId: updated.user.id,
      targetResource: updated.user.email,
      ipAddress: getClientIp(req),
      details: `Role updated from "${updated.previousRole}" to "${role}"; active session cache invalidated.`,
    });
    res.json({ user: updated.user });
  });

  // === SYSTEM ADMIN UNIFIED OVERVIEW & TROUBLESHOOTING SUITE ===
  app.get('/api/admin/overview', requireRoles('admin'), (req: AuthenticatedRequest, res) => {
    applyNoStoreHeaders(res);
    const rawUsers = dbRepo.listUsers();
    const managedUsers = rawUsers.map((u) => {
      const lock = authRateLimiter.getAccountLockStatus({
        email: u.email,
        nationalId: u.nationalId,
        admissionNumber: u.admissionNumber,
      });
      return {
        ...u,
        isRateLocked: lock.isRateLocked,
        lockedUntil: lock.lockedUntil,
        failedAttemptsInWindow: lock.failedAttemptsInWindow,
      };
    });

    const advocateApplications = dbRepo.listAdvocateApplications(req.authUser);
    const recoveryTickets = dbRepo.listRecoveryTickets();
    const cases = dbRepo.listCases().map(toOfficerCaseView);
    const securityLogs = dbRepo.listSecurityAuditLogs({ limit: 200 });
    const securityStatus = {
      headersEnforced: getSecurityHeadersConfig(),
      rateLimits: authRateLimiter.getMetrics(),
      cache: accCache.getStats(),
      auditSummary: dbRepo.getSecurityAuditSummary(),
    };

    res.json({
      summary: {
        totalUsers: managedUsers.length,
        pendingAdvocates: advocateApplications.filter((a) => a.status === 'Pending').length,
        pendingStaff: managedUsers.filter(
          (u) => u.verificationStatus === 'Pending' && Boolean(u.requestedStaffRole)
        ).length,
        openRecoveryTickets: recoveryTickets.filter((t) => t.status === 'Open').length,
        lockedAccounts: managedUsers.filter((u) => u.isRateLocked).length,
        totalCases: cases.length,
        activeSessions: dbRepo.getActiveSessionCount(),
      },
      users: managedUsers,
      advocateApplications,
      recoveryTickets,
      cases,
      securityLogs,
      securityStatus,
    });
  });

  app.post('/api/admin/staff/:id/review', requireRoles('admin'), (req: AuthenticatedRequest, res) => {
    applyNoStoreHeaders(res);
    const { decision, assignedRole, note } = req.body as {
      decision?: 'Approved' | 'Rejected';
      assignedRole?: UserRole;
      note?: string;
    };
    const allowedStaffRoles: UserRole[] = [
      'acc_officer',
      'investigator',
      'mediator',
      'adt_prosecutor',
      'commissioner',
      'admin',
    ];
    if (decision !== 'Approved' && decision !== 'Rejected') {
      res.status(400).json({ error: 'Decision must be Approved or Rejected.' });
      return;
    }
    const targetUser = dbRepo.findUserById(req.params.id);
    if (!targetUser) {
      res.status(404).json({ error: 'Staff applicant account not found.' });
      return;
    }
    const finalRole = assignedRole || targetUser.requestedStaffRole || 'acc_officer';
    if (decision === 'Approved' && !allowedStaffRoles.includes(finalRole)) {
      res.status(400).json({ error: 'Valid official staff role is required for approval.' });
      return;
    }

    const updated = dbRepo.reviewStaffRequest(
      targetUser.id,
      decision,
      finalRole,
      req.authUser!.fullName,
      note || ''
    );

    dbRepo.addSecurityAudit({
      eventType: decision === 'Approved' ? 'ROLE_CHANGED' : 'PERMISSION_CHANGED',
      severity: 'warning',
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.role,
      targetUserId: targetUser.id,
      targetResource: targetUser.email,
      ipAddress: getClientIp(req),
      details:
        decision === 'Approved'
          ? `System Admin approved staff onboarding for ${targetUser.email} as "${finalRole}".`
          : `System Admin declined staff onboarding for ${targetUser.email}.`,
    });

    res.json({ user: updated });
  });

  app.post('/api/admin/users/:id/reset-password', requireRoles('admin'), (req: AuthenticatedRequest, res) => {
    applyNoStoreHeaders(res);
    const { newPassword, note, ticketId } = req.body as {
      newPassword?: string;
      note?: string;
      ticketId?: string;
    };

    if (!newPassword || newPassword.length < 6) {
      res.status(400).json({ error: 'Temporary PIN / Password must be at least 6 characters.' });
      return;
    }

    const target = dbRepo.findUserById(req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Target user not found.' });
      return;
    }

    const updated = dbRepo.adminResetUserPassword(
      target.id,
      hashPassword(newPassword),
      req.authUser!.fullName,
      note
    );
    authRateLimiter.unlockAccountForUser({
      email: target.email,
      nationalId: target.nationalId,
      admissionNumber: target.admissionNumber,
    });

    if (ticketId) {
      dbRepo.resolveRecoveryTicket(
        ticketId,
        'Resolved',
        note || `Temporary PIN/password reset issued & lockouts cleared by ${req.authUser!.fullName}.`,
        req.authUser!.fullName
      );
    }

    dbRepo.addSecurityAudit({
      eventType: 'PASSWORD_CHANGED',
      severity: 'warning',
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.role,
      targetUserId: target.id,
      targetResource: target.email,
      ipAddress: getClientIp(req),
      details: `System Admin issued temporary PIN/password reset and cleared lockouts for ${target.email}.`,
    });

    res.json({ ok: true, user: updated });
  });

  app.post('/api/admin/users/:id/unlock', requireRoles('admin'), (req: AuthenticatedRequest, res) => {
    applyNoStoreHeaders(res);
    const target = dbRepo.findUserById(req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const cleared = authRateLimiter.unlockAccountForUser({
      email: target.email,
      nationalId: target.nationalId,
      admissionNumber: target.admissionNumber,
    });
    dbRepo.recordUserActivity(target.id, `Rate-limit lockouts cleared by System Admin (${req.authUser!.fullName})`);
    dbRepo.addSecurityAudit({
      eventType: 'PERMISSION_CHANGED',
      severity: 'info',
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.role,
      targetUserId: target.id,
      targetResource: target.email,
      ipAddress: getClientIp(req),
      details: `System Admin unlocked rate-limited account (${cleared} bucket(s) cleared).`,
    });
    res.json({ ok: true, clearedBuckets: cleared });
  });

  app.patch('/api/admin/users/:id/status', requireRoles('admin'), (req: AuthenticatedRequest, res) => {
    applyNoStoreHeaders(res);
    const { verificationStatus, note } = req.body as {
      verificationStatus?: 'Verified' | 'Pending' | 'Unverified';
      note?: string;
    };
    if (
      verificationStatus !== 'Verified' &&
      verificationStatus !== 'Pending' &&
      verificationStatus !== 'Unverified'
    ) {
      res.status(400).json({ error: 'Invalid verificationStatus.' });
      return;
    }
    if (req.params.id === req.authUser!.id && verificationStatus !== 'Verified') {
      res.status(400).json({ error: 'System Administrators cannot suspend their own active session.' });
      return;
    }

    const updated = dbRepo.updateUserVerificationStatus(
      req.params.id,
      verificationStatus,
      req.authUser!.fullName,
      note
    );
    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    dbRepo.addSecurityAudit({
      eventType: 'PERMISSION_CHANGED',
      severity: 'warning',
      actorUserId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      actorName: req.authUser!.fullName,
      actorRole: req.authUser!.role,
      targetUserId: updated.id,
      targetResource: updated.email,
      ipAddress: getClientIp(req),
      details: `System Admin updated account verification status to "${verificationStatus}".`,
    });
    res.json({ user: updated });
  });

  app.post('/api/admin/recovery-tickets/:id/resolve', requireRoles('admin'), (req: AuthenticatedRequest, res) => {
    applyNoStoreHeaders(res);
    const { status, resolutionNote } = req.body as {
      status?: 'Resolved' | 'Dismissed';
      resolutionNote?: string;
    };
    if (status !== 'Resolved' && status !== 'Dismissed') {
      res.status(400).json({ error: 'Status must be Resolved or Dismissed.' });
      return;
    }
    const updated = dbRepo.resolveRecoveryTicket(
      req.params.id,
      status,
      resolutionNote || `Ticket ${status.toLowerCase()} by System Admin.`,
      req.authUser!.fullName
    );
    if (!updated) {
      res.status(404).json({ error: 'Recovery ticket not found.' });
      return;
    }
    res.json({ ticket: updated });
  });

  // === PROFILE, PASSWORD CHANGE & AVATAR ===
  app.get('/api/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    applyNoStoreHeaders(res);
    const user = dbRepo.findUserById(req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    res.json({ user: toUserProfile(user) });
  });

  app.patch('/api/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    applyNoStoreHeaders(res);
    const { fullName, phone } = req.body as { fullName?: string; phone?: string };
    const updated = dbRepo.updateUserProfile(req.authUser!.id, { fullName, phone });
    if (!updated) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    res.json({ user: updated });
  });

  app.post('/api/profile/password', requireAuth, (req: AuthenticatedRequest, res) => {
    applyNoStoreHeaders(res);
    const { currentPassword, newPassword } = req.body as {
      currentPassword?: string;
      newPassword?: string;
    };
    if (!currentPassword || !newPassword || newPassword.length < 8) {
      res.status(400).json({
        error: 'Current password and a new password of at least 8 characters are required.',
      });
      return;
    }
    const stored = dbRepo.findUserById(req.authUser!.id);
    if (!stored || !verifyPassword(currentPassword, stored.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    dbRepo.changeUserPassword(stored.id, hashPassword(newPassword));
    dbRepo.addSecurityAudit({
      eventType: 'PASSWORD_CHANGED',
      severity: 'info',
      actorUserId: stored.id,
      actorEmail: stored.email,
      actorName: stored.fullName,
      actorRole: stored.role,
      targetResource: '/api/profile/password',
      ipAddress: getClientIp(req),
      details: 'User updated account password; session cache invalidated.',
    });
    res.json({ ok: true, message: 'Password updated securely and audit event recorded.' });
  });

  app.post(
    '/api/profile/avatar',
    requireAuth,
    uploadMemory.single('avatar'),
    (req: AuthenticatedRequest, res) => {
      applyNoStoreHeaders(res);
      if (!req.file) {
        res.status(400).json({ error: 'Avatar image file is required.' });
        return;
      }
      if (!req.file.mimetype.startsWith('image/')) {
        res.status(400).json({ error: 'Only image files are allowed for profile avatars.' });
        return;
      }
      const storedName = saveUploadedBuffer('avatars', req.file.originalname, req.file.buffer);
      const updated = dbRepo.updateUserProfile(req.authUser!.id, { avatarFileName: storedName });
      res.json({ user: updated });
    }
  );

  // === ADVOCATE VERIFICATION & REGISTRATION (10-MIN TTL CACHE FOR PUBLIC SEARCH) ===
  app.post('/api/verify-advocate', (req, res) => {
    const query = String((req.body as { query?: string })?.query ?? '');
    const cacheKey = `verify_advocate:${query.trim().toLowerCase()}`;
    const cached = accCache.get<Advocate[]>(cacheKey);
    if (cached) {
      res.setHeader('X-ACC-Cache', 'HIT');
      res.json({ query, results: cached });
      return;
    }
    const results = dbRepo.verifyAdvocates(query);
    accCache.set(cacheKey, results, TTL_POLICIES.PUBLIC_ADVOCATE_VERIFY_MS);
    res.setHeader('X-ACC-Cache', 'MISS');
    res.json({ query, results });
  });

  app.get('/api/verify-advocate', (req, res) => {
    const query = String(req.query.q ?? '');
    const cacheKey = `verify_advocate:${query.trim().toLowerCase()}`;
    const cached = accCache.get<Advocate[]>(cacheKey);
    if (cached) {
      res.setHeader('X-ACC-Cache', 'HIT');
      res.json({ query, results: cached });
      return;
    }
    const results = dbRepo.verifyAdvocates(query);
    accCache.set(cacheKey, results, TTL_POLICIES.PUBLIC_ADVOCATE_VERIFY_MS);
    res.setHeader('X-ACC-Cache', 'MISS');
    res.json({ query, results });
  });

  app.get('/api/advocates', (_req, res) => {
    res.json({ advocates: dbRepo.getAdvocates() });
  });

  app.get('/api/advocates/applications', requireAuth, (req: AuthenticatedRequest, res) => {
    const apps = dbRepo.listAdvocateApplications(req.authUser);
    res.json({ applications: apps });
  });

  app.post(
    '/api/advocates/applications/:id/ai-verify',
    requireRoles('admin'),
    async (req: AuthenticatedRequest, res) => {
      const appRecord = dbRepo.findAdvocateApplicationById(req.params.id);
      if (!appRecord) {
        res.status(404).json({ error: 'Advocate application not found.' });
        return;
      }

      const bucketDir = path.resolve(UPLOADS_BASE_DIR, 'advocates');
      const loadDoc = (ref: AdvocateApplication['documents']['practicingCert']) => {
        const storedName =
          ref.storedName ||
          decodeURIComponent(ref.signedUrl.match(/\/api\/files\/advocates\/([^?]+)/)?.[1] || '');
        const resolvedPath = path.resolve(bucketDir, storedName);
        if (!storedName || !resolvedPath.startsWith(bucketDir + path.sep) || !fs.existsSync(resolvedPath)) {
          return { buffer: Buffer.alloc(0), mimeType: 'application/octet-stream', fileName: ref.fileName };
        }
        const ext = path.extname(ref.fileName).toLowerCase();
        const mimeType =
          ext === '.pdf'
            ? 'application/pdf'
            : ext === '.png'
            ? 'image/png'
            : ext === '.webp'
            ? 'image/webp'
            : 'image/jpeg';
        return { buffer: fs.readFileSync(resolvedPath), mimeType, fileName: ref.fileName };
      };

      try {
        const aiVerification = await verifyAdvocateDocumentsWithGemini({
          fullName: appRecord.fullName,
          nationalId: appRecord.nationalId,
          email: appRecord.email,
          admissionNumber: appRecord.admissionNumber,
          lskMembershipNumber: appRecord.lskMembershipNumber,
          lskNumber: appRecord.lskNumber,
          lawFirm: appRecord.lawFirm,
          practiceArea: appRecord.practiceArea,
          documents: {
            nationalIdDoc: loadDoc(appRecord.documents.identificationDoc),
            admissionCertDoc: loadDoc(appRecord.documents.admissionCert),
            practicingCertDoc: loadDoc(appRecord.documents.practicingCert),
          },
        });
        const updated = dbRepo.updateAdvocateApplicationAi(appRecord.id, aiVerification, undefined);
        dbRepo.recordUserActivity(
          req.authUser!.id,
          `Ran AI verification check on advocate application ${appRecord.id}`
        );
        res.json({ application: updated });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to run AI document verification.';
        dbRepo.updateAdvocateApplicationAi(appRecord.id, undefined, message);
        const status = message.includes('GEMINI_API_KEY') ? 503 : 502;
        res.status(status).json({ error: message });
      }
    }
  );

  // System Admin ONLY makes final approval; approval creates Advocate role & enables dashboard
  app.post(
    '/api/advocates/applications/:id/review',
    requireRoles('admin'),
    (req: AuthenticatedRequest, res) => {
      const { decision, reviewNote } = req.body as {
        decision?: 'Approved' | 'Rejected';
        reviewNote?: string;
      };
      if (decision !== 'Approved' && decision !== 'Rejected') {
        res.status(400).json({ error: 'Decision must be Approved or Rejected.' });
        return;
      }
      const result = dbRepo.reviewAdvocateApplication(
        req.params.id,
        decision,
        req.authUser!.fullName,
        reviewNote || ''
      );
      if (!result) {
        res.status(404).json({ error: 'Advocate application not found.' });
        return;
      }
      dbRepo.recordUserActivity(
        req.authUser!.id,
        `${decision} advocate application ${req.params.id} (Admin Final Approval)`
      );
      dbRepo.addSecurityAudit({
        eventType: decision === 'Approved' ? 'ROLE_CHANGED' : 'PERMISSION_CHANGED',
        severity: 'warning',
        actorUserId: req.authUser!.id,
        actorEmail: req.authUser!.email,
        actorName: req.authUser!.fullName,
        actorRole: req.authUser!.role,
        targetUserId: result.application.userId,
        targetResource: result.application.email,
        ipAddress: getClientIp(req),
        details:
          decision === 'Approved'
            ? `System Admin approved Advocate verification (${result.application.admissionNumber}); promoted user role to "advocate" and invalidated public verification & analytics caches.`
            : `System Admin rejected Advocate verification (${result.application.admissionNumber}).`,
      });
      res.json(result);
    }
  );

  app.get('/api/advocates/:id', (req, res) => {
    const adv = dbRepo.getAdvocateById(req.params.id);
    if (!adv) {
      res.status(404).json({ error: 'Advocate record not found.' });
      return;
    }
    res.json({ advocate: adv });
  });

  // Dedicated Advocate Registration (status = Pending Verification; NEVER self-assigns advocate role)
  app.post(
    '/api/advocates/register',
    uploadMemory.fields([
      { name: 'practicingCert', maxCount: 1 },
      { name: 'admissionCert', maxCount: 1 },
      { name: 'identificationDoc', maxCount: 1 },
    ]),
    async (req: AuthenticatedRequest, res) => {
      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const body = req.body as {
        fullName?: string;
        nationalId?: string;
        phone?: string;
        email?: string;
        password?: string;
        admissionNumber?: string;
        lskMembershipNumber?: string;
        lskNumber?: string;
        lawFirm?: string;
        county?: string;
        practiceArea?: string;
        yearsOfPractice?: string;
      };

      if (
        !body.fullName?.trim() ||
        !body.nationalId?.trim() ||
        !body.email?.trim() ||
        !body.admissionNumber?.trim() ||
        !body.lskMembershipNumber?.trim() ||
        !body.lskNumber?.trim() ||
        !body.lawFirm?.trim() ||
        !body.practiceArea?.trim()
      ) {
        res.status(400).json({
          error:
            'National ID, Full Name, Email, Admission Number, LSK Membership Number, Practicing Certificate Number, Law Firm, and Practice Area are required.',
        });
        return;
      }

      const pcFile = files?.practicingCert?.[0];
      const admFile = files?.admissionCert?.[0];
      const idFile = files?.identificationDoc?.[0];

      if (!pcFile || !admFile || !idFile) {
        res.status(400).json({
          error:
            'All three mandatory documents are required: National ID, Admission Certificate, and Practicing Certificate.',
        });
        return;
      }

      let userId = req.authUser?.id;
      let issuedToken: string | undefined;
      let userProfile = req.authUser;

      if (!userId) {
        if (!body.password || body.password.length < 8) {
          res.status(400).json({
            error:
              'Create a password of at least 8 characters to secure your Advocate Verification login.',
          });
          return;
        }
        if (dbRepo.findUserByEmail(body.email)) {
          res.status(409).json({
            error: 'An account with this email already exists. Please sign in first.',
          });
          return;
        }
        if (dbRepo.findUserByProfessionalIdentity(body.nationalId, body.admissionNumber)) {
          res.status(409).json({
            error:
              'An Advocate application with this National ID and Admission Number already exists. Sign in using your National ID and Admission Number.',
          });
          return;
        }

        // Security invariant: role starts strictly as 'citizen' (Pending Verification).
        // Advocate role & dashboard access are granted ONLY after System Admin approval.
        const createdUser = dbRepo.createUser({
          fullName: body.fullName,
          email: body.email,
          phone: body.phone?.trim() || '+254700000000',
          passwordHash: hashPassword(body.password),
          role: 'citizen',
          verificationStatus: 'Pending',
          nationalId: body.nationalId,
          admissionNumber: body.admissionNumber,
          lskMembershipNumber: body.lskMembershipNumber,
        });
        userId = createdUser.id;
        userProfile = toUserProfile(createdUser);
        const session = createSessionToken(createdUser.id, createdUser.role);
        dbRepo.saveSession(session.token, createdUser.id, session.expiresAt);
        issuedToken = session.token;
      }

      const pcStored = saveUploadedBuffer('advocates', pcFile.originalname, pcFile.buffer);
      const admStored = saveUploadedBuffer('advocates', admFile.originalname, admFile.buffer);
      const idStored = saveUploadedBuffer('advocates', idFile.originalname, idFile.buffer);

      let aiVerification;
      let aiVerificationError: string | undefined;
      try {
        aiVerification = await verifyAdvocateDocumentsWithGemini({
          fullName: body.fullName.trim(),
          nationalId: body.nationalId.trim(),
          email: body.email.trim().toLowerCase(),
          admissionNumber: body.admissionNumber.trim(),
          lskMembershipNumber: body.lskMembershipNumber.trim(),
          lskNumber: body.lskNumber.trim(),
          lawFirm: body.lawFirm.trim(),
          practiceArea: body.practiceArea.trim(),
          documents: {
            nationalIdDoc: {
              buffer: idFile.buffer,
              mimeType: idFile.mimetype || 'application/pdf',
              fileName: idFile.originalname,
            },
            admissionCertDoc: {
              buffer: admFile.buffer,
              mimeType: admFile.mimetype || 'application/pdf',
              fileName: admFile.originalname,
            },
            practicingCertDoc: {
              buffer: pcFile.buffer,
              mimeType: pcFile.mimetype || 'application/pdf',
              fileName: pcFile.originalname,
            },
          },
        });
      } catch (err) {
        aiVerificationError =
          err instanceof Error
            ? err.message
            : 'AI verification could not be completed during upload.';
      }

      const appRecord: AdvocateApplication = {
        id: `advapp-${Date.now()}`,
        userId,
        fullName: body.fullName.trim(),
        nationalId: body.nationalId.trim(),
        phone: body.phone?.trim() || '+254700000000',
        email: body.email.trim().toLowerCase(),
        admissionNumber: body.admissionNumber.trim(),
        lskMembershipNumber: body.lskMembershipNumber.trim(),
        lskNumber: body.lskNumber.trim(),
        lawFirm: body.lawFirm.trim(),
        county: body.county?.trim() || 'Nairobi',
        practiceArea: body.practiceArea.trim(),
        yearsOfPractice: Math.max(0, Number(body.yearsOfPractice) || 1),
        documents: {
          practicingCert: {
            fileName: pcFile.originalname,
            storedName: pcStored,
            signedUrl: signFileUrl('advocates', pcStored),
            sizeKb: Math.max(1, Math.round(pcFile.size / 1024)),
          },
          admissionCert: {
            fileName: admFile.originalname,
            storedName: admStored,
            signedUrl: signFileUrl('advocates', admStored),
            sizeKb: Math.max(1, Math.round(admFile.size / 1024)),
          },
          identificationDoc: {
            fileName: idFile.originalname,
            storedName: idStored,
            signedUrl: signFileUrl('advocates', idStored),
            sizeKb: Math.max(1, Math.round(idFile.size / 1024)),
          },
        },
        aiVerification,
        aiVerificationError,
        status: 'Pending',
        submittedAt: new Date().toISOString(),
      };

      const saved = dbRepo.submitAdvocateApplication(appRecord);
      const refreshedUser = userId ? dbRepo.findUserById(userId) : null;
      res.status(201).json({
        application: saved,
        token: issuedToken,
        user: refreshedUser ? toUserProfile(refreshedUser) : userProfile,
      });
    }
  );

  // === VERIFIED ADVOCATE DASHBOARD ===
  app.get('/api/advocate/dashboard', requireRoles('advocate'), (req: AuthenticatedRequest, res) => {
    if (req.authUser!.verificationStatus !== 'Verified') {
      res.status(403).json({
        error:
          'Advocate Dashboard is locked until your application passes System Admin verification.',
      });
      return;
    }
    res.json(dbRepo.getAdvocateDashboardData(req.authUser!));
  });

  app.post('/api/advocate/respond', requireRoles('advocate'), (req: AuthenticatedRequest, res) => {
    if (req.authUser!.verificationStatus !== 'Verified') {
      res.status(403).json({ error: 'Verified Advocate status is required.' });
      return;
    }
    const { caseId, responseText } = req.body as { caseId?: string; responseText?: string };
    if (!caseId?.trim() || !responseText?.trim()) {
      res.status(400).json({ error: 'caseId and responseText are required.' });
      return;
    }
    const updated = dbRepo.submitAdvocateResponse(caseId, req.authUser!, responseText.trim());
    if (!updated) {
      res.status(404).json({ error: 'Assigned complaint file not found.' });
      return;
    }
    res.json({ ok: true, fileRefNo: updated.fileRefNo });
  });

  // === VOICE COMPLAINT INTAKE (GEMINI TRANSCRIPTION) ===
  app.post(
    '/api/transcribe',
    uploadMemory.single('audio'),
    async (req: AuthenticatedRequest, res) => {
      if (!req.file) {
        res.status(400).json({ error: 'Audio recording file (audio) is required.' });
        return;
      }

      try {
        const languageHint = String((req.body as { languageHint?: string })?.languageHint || 'auto');
        const result = await transcribeVoiceComplaint({
          audioBuffer: req.file.buffer,
          mimeType: req.file.mimetype || 'audio/webm',
          languageHint,
        });
        res.json(result);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to transcribe audio complaint.';
        const status = message.includes('GEMINI_API_KEY') ? 503 : 502;
        res.status(status).json({ error: message });
      }
    }
  );

  // === SUBMIT COMPLAINT (MULTIPART/FORM-DATA) ===
  app.post(
    '/api/submit-case',
    uploadMemory.array('files', 10),
    async (req: AuthenticatedRequest, res) => {
      try {
        const rawPayload = (req.body as { payload?: string })?.payload;
        const parsedBody = rawPayload
          ? (JSON.parse(rawPayload) as Partial<CaseRecord> & { docTypes?: string[] })
          : (req.body as Partial<CaseRecord> & { docTypes?: string[] });

        if (
          !parsedBody.complainantName?.trim() ||
          !parsedBody.complainantPhone?.trim() ||
          !parsedBody.respondentNameRaw?.trim() ||
          !parsedBody.complaintText?.trim() ||
          !parsedBody.declarationSignature?.trim()
        ) {
          res.status(400).json({
            error:
              'Missing required statutory fields (complainantName, complainantPhone, respondentNameRaw, complaintText, declarationSignature).',
          });
          return;
        }

        const matchedAdvocate = parsedBody.advocateId
          ? dbRepo.getAdvocateById(parsedBody.advocateId)
          : null;

        const uploadedFiles = (req.files as Express.Multer.File[]) || [];
        const docTypes = Array.isArray(parsedBody.docTypes) ? parsedBody.docTypes : [];
        const nowIso = new Date().toISOString();

        const evidenceFiles: EvidenceFile[] = uploadedFiles.map((f, idx) => {
          const storedName = saveUploadedBuffer('evidence', f.originalname, f.buffer);
          const docType = docTypes[idx] || 'Supporting Document';
          return {
            id: `ev-${Date.now()}-${idx}`,
            docType,
            fileName: f.originalname,
            uploadedAt: nowIso,
            fileSizeKb: Math.max(1, Math.round(f.size / 1024)),
            ocrTextRaw: `Uploaded ${docType}: ${f.originalname} (${Math.max(
              1,
              Math.round(f.size / 1024)
            )} KB).`,
            isVerified: false,
            signedUrl: signFileUrl('evidence', storedName),
          };
        });

        const assessment = await analyzeComplaintWithGemini({
          complaintText: parsedBody.complaintText,
          respondentNameRaw: parsedBody.respondentNameRaw,
          respondentPcStatus:
            matchedAdvocate?.pcStatus ?? parsedBody.respondentPcStatus ?? 'unregistered_suspect',
          matterCategory: parsedBody.matterCategory || 'general',
          uploadedDocTypes: evidenceFiles.map((e) => e.docType),
          advocateSuedForFees: parsedBody.advocateSuedForFees || 'no',
          feeDisputeOnlyAmount: Boolean(parsedBody.feeDisputeOnlyAmount),
          isThirdPartyFiling: Boolean(parsedBody.isThirdPartyFiling),
          authorizationLetterAttached: Boolean(parsedBody.authorizationLetterAttached),
        });

        const randomDigits = Math.floor(1000 + Math.random() * 9000);
        const trackingCode = `ACC-TRK-${randomDigits}`;
        const countyPrefix = (parsedBody.county || 'NRB').slice(0, 3).toUpperCase();
        const fileRefNo = `ACC/2026/${countyPrefix}/0${Math.floor(470 + Math.random() * 500)}`;
        const initialStatus: CaseStatus =
          assessment.recommendedTrack === 'REJECT_OR_REDIRECT' ? 'UNDER_REVIEW' : 'RECEIVED';

        const assignedOfficer =
          assessment.recommendedTrack === 'ADR_RECONCILIATION'
            ? 'IHADR Mediation Officer'
            : 'Review & Investigation Counsel';

        const deadlineDt = new Date();
        deadlineDt.setDate(deadlineDt.getDate() + 14);

        const createdCase: CaseRecord = {
          id: `case-${Date.now()}`,
          submittedByUserId: req.authUser?.id,
          fileRefNo,
          trackingCode,
          complainantName: parsedBody.complainantName.trim(),
          complainantPhone: parsedBody.complainantPhone.trim(),
          complainantIdNumber: parsedBody.complainantIdNumber?.trim() || 'Pending ID',
          county: parsedBody.county || 'Nairobi',
          advocateId: matchedAdvocate?.id ?? parsedBody.advocateId ?? null,
          respondentNameRaw: parsedBody.respondentNameRaw.trim(),
          respondentLskRaw:
            parsedBody.respondentLskRaw || matchedAdvocate?.lskPNumber || 'Pending Verification',
          respondentPcStatus:
            matchedAdvocate?.pcStatus ?? parsedBody.respondentPcStatus ?? 'unregistered_suspect',
          respondentCategory: parsedBody.respondentCategory || 'private_advocate',
          complaintText: parsedBody.complaintText.trim(),
          language: parsedBody.language || 'en',
          status: initialStatus,
          aiRecommendedTrack: assessment.recommendedTrack,
          officerAssignedTrack: null,
          assignedOfficer,
          assignedDate: nowIso.slice(0, 10),
          deadlineDate: deadlineDt.toISOString().slice(0, 10),
          priorityScore: assessment.priorityScore ?? 72,
          severity: assessment.severity ?? 'Medium',
          investigationNotes: [],
          isThirdPartyFiling: Boolean(parsedBody.isThirdPartyFiling),
          thirdPartyRelation: parsedBody.thirdPartyRelation,
          authorizationLetterAttached: Boolean(parsedBody.authorizationLetterAttached),
          matterCategory: parsedBody.matterCategory || 'general',
          priorWrittenComplaint: Boolean(parsedBody.priorWrittenComplaint),
          advocateSuedForFees: parsedBody.advocateSuedForFees || 'no',
          feeDisputeOnlyAmount: Boolean(parsedBody.feeDisputeOnlyAmount),
          newAdvocateContactConsent: Boolean(parsedBody.newAdvocateContactConsent),
          desiredRemedies: parsedBody.desiredRemedies || [],
          structuredMatterDetails: parsedBody.structuredMatterDetails || {},
          declarationSignedAt: nowIso,
          declarationSignature: parsedBody.declarationSignature.trim(),
          adtCauseNumber: null,
          advocateResponseDueAt: null,
          createdAt: nowIso,
          updatedAt: nowIso,
          evidenceFiles,
          aiAssessment: assessment,
          auditLogs: [
            {
              id: `aud-${Date.now()}`,
              actorName: req.authUser?.fullName || 'ACC Digital Registry',
              actorRole: req.authUser?.role || 'citizen',
              action: `Complaint Registered & Gemini AI Triaged (${
                assessment.classificationCategory || assessment.recommendedTrack
              } · Priority ${assessment.priorityScore ?? 72})`,
              previousState: null,
              newState: initialStatus,
              createdAt: nowIso,
            },
          ],
          smsFeed: [
            {
              id: `sms-${Date.now()}`,
              channel: 'SMS',
              recipientMasked: `${parsedBody.complainantPhone.slice(0, 5)} *** ${parsedBody.complainantPhone.slice(-3)}`,
              messageEn: `ACC Registry: Complaint ${fileRefNo} registered. Tracking Code: ${trackingCode}.`,
              messageSw: `Tume ya ACC: Malalamishi ${fileRefNo} yamesajiliwa. Nambari ya ufuatiliaji: ${trackingCode}.`,
              sentAt: nowIso,
            },
          ],
        };

        const saved = dbRepo.createCase(createdCase);
        accCache.invalidatePrefix('analytics:');
        accCache.invalidatePrefix('verify_advocate:');
        if (req.authUser) {
          dbRepo.recordUserActivity(req.authUser.id, `Submitted complaint ${saved.fileRefNo}`);
        }
        applyNoStoreHeaders(res);
        res.status(201).json({
          caseRecord: saved,
          citizenView: toCitizenCaseView(saved),
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to submit and analyze complaint.';
        const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
        res.status(status).json({ error: message });
      }
    }
  );

  // === CASE QUEUE & TRACKING VIEWS (STRICTLY NEVER CACHED) ===
  app.get('/api/cases', requireAuth, (req: AuthenticatedRequest, res) => {
    applyNoStoreHeaders(res);
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const track = typeof req.query.track === 'string' ? req.query.track : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;

    const cases = dbRepo.listCases({
      status,
      track,
      search,
      user: req.authUser!,
    });

    if (isStaffRole(req.authUser!.role)) {
      res.json({ cases: cases.map(toOfficerCaseView) });
    } else {
      res.json({ cases: cases.map(toCitizenCaseView) });
    }
  });

  app.get('/api/cases/:ref', (req: AuthenticatedRequest, res) => {
    applyNoStoreHeaders(res);
    const viewMode = String(req.query.view || '');
    const found = dbRepo.getCaseByRefOrId(req.params.ref);
    if (!found) {
      res.status(404).json({ error: 'No registry file found for that reference or tracking code.' });
      return;
    }

    if (viewMode === 'officer') {
      if (!req.authUser || !isStaffRole(req.authUser.role)) {
        res.status(403).json({
          error: 'Officer dossier view requires an authenticated Commission officer or investigator.',
        });
        return;
      }
      dbRepo.addSecurityAudit({
        eventType: 'SENSITIVE_DATA_ACCESS',
        severity: 'info',
        actorUserId: req.authUser.id,
        actorEmail: req.authUser.email,
        actorName: req.authUser.fullName,
        actorRole: req.authUser.role,
        targetResource: found.fileRefNo,
        ipAddress: getClientIp(req),
        details: `Accessed unmasked officer dossier & investigation notes for ${found.fileRefNo}.`,
      });
      res.json({ caseRecord: toOfficerCaseView(found) });
      return;
    }

    // Default or ?view=citizen strictly enforces DPA 2019 sanitization
    res.json({ citizenView: toCitizenCaseView(found) });
  });

  app.post(
    '/api/cases/:id/evidence',
    uploadMemory.single('file'),
    (req: AuthenticatedRequest, res) => {
      applyNoStoreHeaders(res);
      const body = req.body as { docType?: string; fileName?: string; fileSizeKb?: number };
      const docType = body.docType?.trim();
      if (!docType) {
        res.status(400).json({ error: 'docType is required.' });
        return;
      }

      let signedUrl: string | undefined;
      let fileName = body.fileName;
      let fileSizeKb = body.fileSizeKb || 256;

      if (req.file) {
        const storedName = saveUploadedBuffer('evidence', req.file.originalname, req.file.buffer);
        signedUrl = signFileUrl('evidence', storedName);
        fileName = req.file.originalname;
        fileSizeKb = Math.max(1, Math.round(req.file.size / 1024));
      }

      const updated = dbRepo.addEvidence(req.params.id, docType, fileName, fileSizeKb, signedUrl);
      if (!updated) {
        res.status(404).json({ error: 'Case not found.' });
        return;
      }
      accCache.invalidatePrefix('analytics:');
      res.json({
        caseRecord: req.authUser && isStaffRole(req.authUser.role) ? toOfficerCaseView(updated) : undefined,
        citizenView: toCitizenCaseView(updated),
      });
    }
  );

  app.post('/api/cases/:id/notes', requireRoles(...STAFF_ROLES), (req: AuthenticatedRequest, res) => {
    applyNoStoreHeaders(res);
    const { note } = req.body as { note?: string };
    if (!note || !note.trim()) {
      res.status(400).json({ error: 'Investigation note text is required.' });
      return;
    }
    const updated = dbRepo.addInvestigationNote(
      req.params.id,
      req.authUser!.fullName,
      req.authUser!.role,
      note.trim()
    );
    if (!updated) {
      res.status(404).json({ error: 'Case not found.' });
      return;
    }
    res.json({ caseRecord: toOfficerCaseView(updated) });
  });

  // === OFFICER DECISIONS ===
  app.post('/api/officer-decision', requireRoles(...DECISION_ROLES), (req: AuthenticatedRequest, res) => {
    const body = req.body as {
      caseId?: string;
      decisionAction?: 'Approve' | 'Reject' | 'Request evidence' | 'Escalate' | 'Close case' | 'Update';
      newStatus?: CaseStatus;
      assignedTrack?: CaseTrack;
      assignedOfficer?: string;
      hearingDate?: string | null;
      actionLabel?: string;
      overrideReason?: string;
      dueDate?: string;
      adtCauseNumber?: string;
      adtComplianceStatus?: CaseRecord['adtComplianceStatus'];
      smsMessageEn?: string;
      smsMessageSw?: string;
    };

    if (!body.caseId) {
      res.status(400).json({ error: 'caseId is required.' });
      return;
    }

    const existing = dbRepo.getCaseByRefOrId(body.caseId);
    if (!existing) {
      res.status(404).json({ error: 'Case not found.' });
      return;
    }

    let derivedStatus: CaseStatus = body.newStatus || existing.status;
    let derivedTrack: CaseTrack | undefined = body.assignedTrack;
    let derivedLabel = body.actionLabel || '';

    if (body.decisionAction === 'Approve') {
      derivedTrack = derivedTrack ?? existing.aiRecommendedTrack;
      derivedStatus =
        body.newStatus ||
        (derivedTrack === 'ADR_RECONCILIATION'
          ? 'IHADR_MEDIATION'
          : derivedTrack === 'REJECT_OR_REDIRECT'
          ? 'REJECTED_CLOSED'
          : 'UNDER_REVIEW');
      derivedLabel = derivedLabel || `${req.authUser!.fullName}: Approved Intake & Track (${derivedTrack})`;
    } else if (body.decisionAction === 'Reject') {
      derivedStatus = 'REJECTED_CLOSED';
      derivedTrack = 'REJECT_OR_REDIRECT';
      derivedLabel = derivedLabel || `${req.authUser!.fullName}: Rejected / Redirected Complaint`;
    } else if (body.decisionAction === 'Request evidence') {
      derivedStatus = body.newStatus || 'AWAITING_ADVOCATE_RESPONSE';
      derivedLabel = derivedLabel || `${req.authUser!.fullName}: Requested Supporting Evidence`;
    } else if (body.decisionAction === 'Escalate') {
      derivedStatus = 'PROSECUTION_ADT';
      derivedTrack = 'INVESTIGATION_TO_ADT';
      derivedLabel = derivedLabel || `${req.authUser!.fullName}: Escalated to ADT Prosecution`;
    } else if (body.decisionAction === 'Close case') {
      derivedStatus = 'RESOLVED';
      derivedLabel = derivedLabel || `${req.authUser!.fullName}: Closed Case as Resolved`;
    }

    const updated = dbRepo.applyDecision(existing.id, {
      role: req.authUser!.role,
      actorName: req.authUser!.fullName,
      newStatus: derivedStatus,
      assignedTrack: derivedTrack,
      assignedOfficer: body.assignedOfficer,
      hearingDate: body.hearingDate,
      actionLabel: derivedLabel || `${req.authUser!.fullName}: Updated Case Status to ${derivedStatus}`,
      overrideReason: body.overrideReason,
      dueDate: body.dueDate,
      adtCauseNumber: body.adtCauseNumber,
      adtComplianceStatus: body.adtComplianceStatus,
      smsMessageEn: body.smsMessageEn,
      smsMessageSw: body.smsMessageSw,
    });

    dbRepo.recordUserActivity(
      req.authUser!.id,
      `${body.decisionAction || 'Updated'} decision on ${existing.fileRefNo}`
    );
    accCache.invalidatePrefix('analytics:');

    res.json({ caseRecord: updated ? toOfficerCaseView(updated) : null });
  });

  // === AI DOCUMENT DRAFTING ===
  app.post('/api/draft-document', requireRoles(...STAFF_ROLES), async (req: AuthenticatedRequest, res) => {
    const { caseId, documentType, deadlineDate } = req.body as {
      caseId?: string;
      documentType?: 'notice_to_advocate' | 'affidavit_of_charge';
      deadlineDate?: string;
    };

    if (!caseId || (documentType !== 'notice_to_advocate' && documentType !== 'affidavit_of_charge')) {
      res.status(400).json({
        error: 'caseId and documentType (notice_to_advocate | affidavit_of_charge) are required.',
      });
      return;
    }

    const existing = dbRepo.getCaseByRefOrId(caseId);
    if (!existing) {
      res.status(404).json({ error: 'Case not found.' });
      return;
    }

    try {
      const advocate = existing.advocateId ? dbRepo.getAdvocateById(existing.advocateId) : null;
      const draft = await draftStatutoryDocumentWithGemini({
        documentType,
        caseRecord: existing,
        advocate,
        deadlineDate,
      });
      dbRepo.recordUserActivity(req.authUser!.id, `Drafted ${documentType} for ${existing.fileRefNo}`);
      res.json(draft);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to generate statutory draft.';
      const status = message.includes('GEMINI_API_KEY') ? 503 : 502;
      res.status(status).json({ error: message });
    }
  });

  // === GEMINI TRIAGE & ROLE-BASED AI ASSISTANT ===
  app.post('/api/triage/analyze', requireRoles(...STAFF_ROLES), async (req, res) => {
    const { caseId } = req.body as { caseId?: string };
    const existing = caseId ? dbRepo.getCaseByRefOrId(caseId) : null;
    if (!existing) {
      res.status(404).json({ error: 'Case not found for analysis.' });
      return;
    }

    try {
      const assessment = await analyzeComplaintWithGemini({
        complaintText: existing.complaintText,
        respondentNameRaw: existing.respondentNameRaw,
        respondentPcStatus: existing.respondentPcStatus,
        matterCategory: existing.matterCategory,
        uploadedDocTypes: existing.evidenceFiles.map((e) => e.docType),
        advocateSuedForFees: existing.advocateSuedForFees,
        feeDisputeOnlyAmount: existing.feeDisputeOnlyAmount,
        isThirdPartyFiling: existing.isThirdPartyFiling,
        authorizationLetterAttached: existing.authorizationLetterAttached,
      });

      const updatedCase = dbRepo.updateAssessment(existing.id, assessment);
      accCache.invalidatePrefix('analytics:');
      res.json({ assessment, caseRecord: updatedCase ? toOfficerCaseView(updatedCase) : null });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to complete statutory triage analysis.';
      const statusCode = message.includes('GEMINI_API_KEY') ? 503 : 502;
      res.status(statusCode).json({ error: message });
    }
  });

  app.post('/api/ai/assistant', async (req: AuthenticatedRequest, res) => {
    const { question, caseId } = req.body as { question?: string; caseId?: string };
    if (!question || !question.trim()) {
      res.status(400).json({ error: 'A question is required for the AI assistant.' });
      return;
    }

    try {
      const role: UserRole = req.authUser?.role ?? 'citizen';
      const scopedCases = req.authUser
        ? dbRepo.listCases({ user: req.authUser })
        : [];
      const requestedCase = caseId ? dbRepo.getCaseByRefOrId(caseId) : null;
      const canViewRequested =
        requestedCase &&
        (isStaffRole(role) ||
          (req.authUser && requestedCase.submittedByUserId === req.authUser.id) ||
          (requestedCase.trackingCode.toLowerCase() === String(caseId).toLowerCase()));

      const answer = await queryAiAssistant({
        question: question.trim(),
        userRole: role,
        activeCase: canViewRequested ? requestedCase : scopedCases[0] ?? null,
        allCases: isStaffRole(role) ? scopedCases : [],
      });
      res.json({ answer });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to reach Gemini AI assistant.';
      const statusCode = message.includes('GEMINI_API_KEY') ? 503 : 502;
      res.status(statusCode).json({ error: message });
    }
  });

  // === EXECUTIVE ANALYTICS (5-MIN TTL CACHE) ===
  app.get('/api/analytics', requireRoles(...STAFF_ROLES), (_req, res) => {
    const cacheKey = 'analytics:executive';
    const cached = accCache.get<AnalyticsResponse>(cacheKey);
    if (cached) {
      res.setHeader('X-ACC-Cache', 'HIT');
      res.json(cached);
      return;
    }
    const analytics = dbRepo.getAnalytics();
    accCache.set(cacheKey, analytics, TTL_POLICIES.EXECUTIVE_ANALYTICS_MS);
    res.setHeader('X-ACC-Cache', 'MISS');
    res.json(analytics);
  });

  // === SECURITY TELEMETRY & AUDIT LOGS ===
  app.get('/api/security/status', requireRoles('admin', 'commissioner'), (_req, res) => {
    applyNoStoreHeaders(res);
    res.json({
      headersEnforced: getSecurityHeadersConfig(),
      rateLimits: authRateLimiter.getMetrics(),
      cache: accCache.getStats(),
      auditSummary: dbRepo.getSecurityAuditSummary(),
    });
  });

  app.get('/api/security/audit-logs', requireRoles('admin', 'commissioner'), (req, res) => {
    applyNoStoreHeaders(res);
    const eventType =
      typeof req.query.eventType === 'string'
        ? (req.query.eventType as SecurityAuditEventType | 'ALL')
        : 'ALL';
    const severity =
      typeof req.query.severity === 'string'
        ? (req.query.severity as 'info' | 'warning' | 'critical' | 'ALL')
        : 'ALL';
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const logs = dbRepo.listSecurityAuditLogs({ eventType, severity, search, limit: 200 });
    res.json({ logs });
  });

  // === NOTIFICATIONS ===
  app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
    applyNoStoreHeaders(res);
    const notifications = dbRepo.listNotificationsForUser(req.authUser!);
    res.json({ notifications });
  });

  app.patch('/api/notifications/:id/read', requireAuth, (req, res) => {
    const updated = dbRepo.markNotificationRead(req.params.id);
    if (!updated) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    res.json({ notification: updated });
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
    dbRepo.markAllNotificationsRead(req.authUser!);
    res.json({ ok: true });
  });

  app.delete('/api/notifications/:id', requireAuth, (req, res) => {
    dbRepo.deleteNotification(req.params.id);
    res.json({ ok: true });
  });

  // === SIGNED FILE SERVING (PATH-CONFINED + HMAC VERIFIED + STRICTLY NO-STORE) ===
  app.get('/api/files/:bucket/:fileName', (req: AuthenticatedRequest, res) => {
    applyNoStoreHeaders(res);
    const bucket = String(req.params.bucket || '');
    const fileName = String(req.params.fileName || '');
    const expires = String(req.query.expires || '');
    const sig = String(req.query.sig || '');

    if (bucket !== 'evidence' && bucket !== 'advocates' && bucket !== 'avatars') {
      res.status(400).json({ error: 'Invalid file bucket.' });
      return;
    }
    if (!verifyFileSignature(bucket, fileName, expires, sig)) {
      res.status(403).json({ error: 'Signed file URL is invalid or expired.' });
      return;
    }

    const bucketDir = path.resolve(UPLOADS_BASE_DIR, bucket);
    const resolvedPath = path.resolve(bucketDir, fileName);
    if (!resolvedPath.startsWith(bucketDir + path.sep) || !fs.existsSync(resolvedPath)) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }

    if (bucket === 'evidence' || bucket === 'advocates') {
      dbRepo.addSecurityAudit({
        eventType: 'SENSITIVE_DATA_ACCESS',
        severity: 'info',
        actorUserId: req.authUser?.id ?? null,
        actorEmail: req.authUser?.email,
        actorName: req.authUser?.fullName || 'Signed Link Holder',
        actorRole: req.authUser?.role || 'anonymous',
        targetResource: `${bucket}/${fileName}`,
        ipAddress: getClientIp(req),
        details: `Downloaded signed ${bucket} document (${fileName}).`,
      });
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(resolvedPath);
  });

  // Vite dev middleware or production static assets
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`ACC Case Management Server listening on http://0.0.0.0:${port}`);
  });
}

createApp();
