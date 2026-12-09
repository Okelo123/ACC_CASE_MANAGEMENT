import { NextFunction, Request, Response } from 'express';
import { UserRole } from '../src/types/acc';

export type RateLimitCategory = 'citizen' | 'advocate' | 'staff';

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes temporary lockout

export const AUTH_RATE_LIMIT_RULES: Record<
  RateLimitCategory,
  { maxAttempts: number; windowMs: number; lockoutMs: number }
> = {
  citizen: { maxAttempts: 10, windowMs: WINDOW_MS, lockoutMs: LOCKOUT_MS },
  advocate: { maxAttempts: 5, windowMs: WINDOW_MS, lockoutMs: LOCKOUT_MS },
  staff: { maxAttempts: 3, windowMs: WINDOW_MS, lockoutMs: LOCKOUT_MS },
};

const STAFF_ROLE_SET = new Set<UserRole>([
  'investigator',
  'acc_officer',
  'mediator',
  'adt_prosecutor',
  'commissioner',
  'admin',
]);

export function resolveRateLimitCategory(
  authType?: 'standard' | 'advocate',
  userRole?: UserRole | null
): RateLimitCategory {
  if (userRole && STAFF_ROLE_SET.has(userRole)) {
    return 'staff';
  }
  if (authType === 'advocate' || userRole === 'advocate') {
    return 'advocate';
  }
  return 'citizen';
}

export function getClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  if (Array.isArray(xff) && xff.length > 0) {
    return String(xff[0]).trim();
  }
  return req.ip || req.socket?.remoteAddress || '127.0.0.1';
}

export function getSecurityHeadersConfig() {
  const isProd = process.env.NODE_ENV === 'production';
  const scriptSrc = isProd
    ? "script-src 'self' 'unsafe-inline'"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval'";

  const contentSecurityPolicy = [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "connect-src 'self' ws: wss:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self' https://aistudio.google.com https://*.aistudio.google.com https://*.google.com https://*.run.app",
  ].join('; ');

  return {
    contentSecurityPolicy,
    strictTransportSecurity: 'max-age=31536000; includeSubDomains; preload',
    xFrameOptions: 'SAMEORIGIN',
    xContentTypeOptions: 'nosniff',
  };
}

export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction): void {
  const cfg = getSecurityHeadersConfig();
  res.setHeader('Content-Security-Policy', cfg.contentSecurityPolicy);
  res.setHeader('Strict-Transport-Security', cfg.strictTransportSecurity);
  res.setHeader('X-Frame-Options', cfg.xFrameOptions);
  res.setHeader('X-Content-Type-Options', cfg.xContentTypeOptions);
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), microphone=(self)');
  next();
}

interface AttemptBucket {
  attempts: number;
  windowStartedAt: number;
  lockedUntil: number | null;
}

interface IpSprayTracker {
  accounts: Set<string>;
  windowStartedAt: number;
  flagged: boolean;
}

class AuthRateLimiter {
  private ipBuckets = new Map<string, AttemptBucket>();
  private accountBuckets = new Map<string, AttemptBucket>();
  private ipSprayMap = new Map<string, IpSprayTracker>();
  private suspiciousFlagsCount = 0;

  private pruneExpired(): void {
    const now = Date.now();
    for (const [k, b] of this.ipBuckets.entries()) {
      const expiredWindow = now - b.windowStartedAt > WINDOW_MS;
      const expiredLock = !b.lockedUntil || now >= b.lockedUntil;
      if (expiredWindow && expiredLock) {
        this.ipBuckets.delete(k);
      }
    }
    for (const [k, b] of this.accountBuckets.entries()) {
      const expiredWindow = now - b.windowStartedAt > WINDOW_MS;
      const expiredLock = !b.lockedUntil || now >= b.lockedUntil;
      if (expiredWindow && expiredLock) {
        this.accountBuckets.delete(k);
      }
    }
    for (const [k, t] of this.ipSprayMap.entries()) {
      if (now - t.windowStartedAt > WINDOW_MS) {
        this.ipSprayMap.delete(k);
      }
    }
  }

  private getOrResetBucket(map: Map<string, AttemptBucket>, key: string, windowMs: number): AttemptBucket {
    const now = Date.now();
    const existing = map.get(key);
    if (!existing) {
      return { attempts: 0, windowStartedAt: now, lockedUntil: null };
    }
    if (existing.lockedUntil && now < existing.lockedUntil) {
      return existing;
    }
    if (now - existing.windowStartedAt > windowMs || (existing.lockedUntil && now >= existing.lockedUntil)) {
      return { attempts: 0, windowStartedAt: now, lockedUntil: null };
    }
    return existing;
  }

  checkAllowed(
    ip: string,
    accountKey: string,
    category: RateLimitCategory
  ): {
    allowed: boolean;
    retryAfterSeconds: number;
    lockedUntil: string | null;
    remainingAttempts: number;
    reason?: string;
  } {
    this.pruneExpired();
    const rule = AUTH_RATE_LIMIT_RULES[category];
    const ipKey = `ip:${ip}:${category}`;
    const acctKey = `acct:${accountKey.toLowerCase()}`;

    const ipBucket = this.getOrResetBucket(this.ipBuckets, ipKey, rule.windowMs);
    const acctBucket = this.getOrResetBucket(this.accountBuckets, acctKey, rule.windowMs);

    const now = Date.now();
    const ipLockedUntil = ipBucket.lockedUntil && ipBucket.lockedUntil > now ? ipBucket.lockedUntil : 0;
    const acctLockedUntil =
      acctBucket.lockedUntil && acctBucket.lockedUntil > now ? acctBucket.lockedUntil : 0;
    const maxLockedUntil = Math.max(ipLockedUntil, acctLockedUntil);

    if (maxLockedUntil > 0) {
      const retryAfterSeconds = Math.max(1, Math.ceil((maxLockedUntil - now) / 1000));
      const waitMins = Math.max(1, Math.ceil(retryAfterSeconds / 60));
      const scopeLabel =
        category === 'staff'
          ? 'Commission Staff'
          : category === 'advocate'
          ? 'Advocate'
          : 'Citizen';
      return {
        allowed: false,
        retryAfterSeconds,
        lockedUntil: new Date(maxLockedUntil).toISOString(),
        remainingAttempts: 0,
        reason: `Too many failed ${scopeLabel} sign-in attempts (${rule.maxAttempts} allowed per 15 minutes). Access is temporarily locked for ${waitMins} minute${waitMins === 1 ? '' : 's'}.`,
      };
    }

    const used = Math.max(ipBucket.attempts, acctBucket.attempts);
    return {
      allowed: true,
      retryAfterSeconds: 0,
      lockedUntil: null,
      remainingAttempts: Math.max(0, rule.maxAttempts - used),
    };
  }

  recordFailure(
    ip: string,
    accountKey: string,
    category: RateLimitCategory
  ): {
    attempts: number;
    maxAttempts: number;
    remainingAttempts: number;
    lockedNow: boolean;
    lockedUntil: string | null;
    retryAfterSeconds: number;
    suspiciousSpray: boolean;
  } {
    const now = Date.now();
    const rule = AUTH_RATE_LIMIT_RULES[category];
    const ipKey = `ip:${ip}:${category}`;
    const acctKey = `acct:${accountKey.toLowerCase()}`;

    const ipBucket = this.getOrResetBucket(this.ipBuckets, ipKey, rule.windowMs);
    const acctBucket = this.getOrResetBucket(this.accountBuckets, acctKey, rule.windowMs);

    ipBucket.attempts += 1;
    acctBucket.attempts += 1;

    let lockedNow = false;
    if (ipBucket.attempts >= rule.maxAttempts && !ipBucket.lockedUntil) {
      ipBucket.lockedUntil = now + rule.lockoutMs;
      lockedNow = true;
    }
    if (acctBucket.attempts >= rule.maxAttempts && !acctBucket.lockedUntil) {
      acctBucket.lockedUntil = now + rule.lockoutMs;
      lockedNow = true;
    }

    this.ipBuckets.set(ipKey, ipBucket);
    this.accountBuckets.set(acctKey, acctBucket);

    // Suspicious IP spray detection across distinct accounts from same IP
    const existingSpray = this.ipSprayMap.get(ip);
    const sprayTracker: IpSprayTracker =
      existingSpray && now - existingSpray.windowStartedAt <= WINDOW_MS
        ? existingSpray
        : { accounts: new Set<string>(), windowStartedAt: now, flagged: false };

    sprayTracker.accounts.add(accountKey.toLowerCase());
    let suspiciousSpray = false;
    if (sprayTracker.accounts.size >= 4 && !sprayTracker.flagged) {
      sprayTracker.flagged = true;
      suspiciousSpray = true;
      this.suspiciousFlagsCount += 1;
    }
    this.ipSprayMap.set(ip, sprayTracker);

    const maxAttemptsUsed = Math.max(ipBucket.attempts, acctBucket.attempts);
    const lockedUntilTs = Math.max(ipBucket.lockedUntil ?? 0, acctBucket.lockedUntil ?? 0);
    const retryAfterSeconds =
      lockedUntilTs > now ? Math.max(1, Math.ceil((lockedUntilTs - now) / 1000)) : 0;

    return {
      attempts: maxAttemptsUsed,
      maxAttempts: rule.maxAttempts,
      remainingAttempts: Math.max(0, rule.maxAttempts - maxAttemptsUsed),
      lockedNow,
      lockedUntil: lockedUntilTs > now ? new Date(lockedUntilTs).toISOString() : null,
      retryAfterSeconds,
      suspiciousSpray,
    };
  }

  recordSuccess(ip: string, accountKey: string, category: RateLimitCategory): void {
    const acctKey = `acct:${accountKey.toLowerCase()}`;
    const ipKey = `ip:${ip}:${category}`;
    this.accountBuckets.delete(acctKey);
    const ipBucket = this.ipBuckets.get(ipKey);
    if (ipBucket && !ipBucket.lockedUntil) {
      this.ipBuckets.delete(ipKey);
    }
  }

  getMetrics() {
    this.pruneExpired();
    const now = Date.now();
    const lockedKeys = new Set<string>();
    for (const [k, b] of this.ipBuckets.entries()) {
      if (b.lockedUntil && b.lockedUntil > now) lockedKeys.add(k);
    }
    for (const [k, b] of this.accountBuckets.entries()) {
      if (b.lockedUntil && b.lockedUntil > now) lockedKeys.add(k);
    }

    return {
      citizen: {
        maxAttempts: AUTH_RATE_LIMIT_RULES.citizen.maxAttempts,
        windowMinutes: 15,
        lockoutMinutes: 15,
      },
      advocate: {
        maxAttempts: AUTH_RATE_LIMIT_RULES.advocate.maxAttempts,
        windowMinutes: 15,
        lockoutMinutes: 15,
      },
      staff: {
        maxAttempts: AUTH_RATE_LIMIT_RULES.staff.maxAttempts,
        windowMinutes: 15,
        lockoutMinutes: 15,
      },
      activeIpBuckets: this.ipBuckets.size,
      activeAccountBuckets: this.accountBuckets.size,
      currentlyLockedCount: lockedKeys.size,
      suspiciousFlagsCount: this.suspiciousFlagsCount,
    };
  }

  getAccountLockStatus(identity: {
    email?: string;
    nationalId?: string;
    admissionNumber?: string;
  }): { isRateLocked: boolean; lockedUntil: string | null; failedAttemptsInWindow: number } {
    this.pruneExpired();
    const now = Date.now();
    const keys: string[] = [];
    if (identity.email) {
      keys.push(`acct:email:${identity.email.trim().toLowerCase()}`);
    }
    if (identity.nationalId && identity.admissionNumber) {
      keys.push(
        `acct:adv:${identity.nationalId.trim().toLowerCase()}|${identity.admissionNumber
          .trim()
          .toLowerCase()}`
      );
    }

    let maxLockedUntil = 0;
    let maxAttempts = 0;
    for (const k of keys) {
      const b = this.accountBuckets.get(k);
      if (!b) continue;
      maxAttempts = Math.max(maxAttempts, b.attempts);
      if (b.lockedUntil && b.lockedUntil > now) {
        maxLockedUntil = Math.max(maxLockedUntil, b.lockedUntil);
      }
    }

    return {
      isRateLocked: maxLockedUntil > now,
      lockedUntil: maxLockedUntil > now ? new Date(maxLockedUntil).toISOString() : null,
      failedAttemptsInWindow: maxAttempts,
    };
  }

  unlockAccountForUser(identity: {
    email?: string;
    nationalId?: string;
    admissionNumber?: string;
  }): number {
    let cleared = 0;
    const keys: string[] = [];
    if (identity.email) {
      keys.push(`acct:email:${identity.email.trim().toLowerCase()}`);
    }
    if (identity.nationalId && identity.admissionNumber) {
      keys.push(
        `acct:adv:${identity.nationalId.trim().toLowerCase()}|${identity.admissionNumber
          .trim()
          .toLowerCase()}`
      );
    }
    for (const k of keys) {
      if (this.accountBuckets.delete(k)) {
        cleared += 1;
      }
    }
    // Also clear any currently locked IP buckets so an admin-verified unlock lets the user sign in
    const now = Date.now();
    for (const [k, b] of this.ipBuckets.entries()) {
      if (b.lockedUntil && b.lockedUntil > now) {
        this.ipBuckets.delete(k);
        cleared += 1;
      }
    }
    return cleared;
  }
}

export const authRateLimiter = new AuthRateLimiter();
