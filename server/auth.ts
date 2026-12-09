import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { UserProfile, UserRole } from '../src/types/acc';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  return process.env.SESSION_SECRET || EPHEMERAL_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createSessionToken(userId: string, role: UserRole): {
  token: string;
  tokenHash: string;
  expiresAt: string;
} {
  const nonce = crypto.randomBytes(24).toString('hex');
  const expMs = Date.now() + 1000 * 60 * 60 * 12; // 12h session
  const payload = Buffer.from(JSON.stringify({ uid: userId, role, exp: expMs, n: nonce })).toString(
    'base64url'
  );
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');
  const token = `${payload}.${sig}`;
  return {
    token,
    tokenHash: hashToken(token),
    expiresAt: new Date(expMs).toISOString(),
  };
}

export function verifySessionTokenFormat(
  token: string
): { uid: string; role: UserRole; exp: number } | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid: string;
      role: UserRole;
      exp: number;
    };
    if (!parsed.uid || !parsed.role || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function signFileUrl(bucket: 'evidence' | 'advocates' | 'avatars', fileName: string): string {
  const expires = Date.now() + 1000 * 60 * 60 * 4; // 4-hour signed URL
  const data = `${bucket}/${fileName}:${expires}`;
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(data).digest('hex');
  return `/api/files/${encodeURIComponent(bucket)}/${encodeURIComponent(
    fileName
  )}?expires=${expires}&sig=${sig}`;
}

export function verifyFileSignature(
  bucket: string,
  fileName: string,
  expiresStr: string,
  sig: string
): boolean {
  const expires = Number(expiresStr);
  if (!Number.isFinite(expires) || expires < Date.now()) return false;
  const data = `${bucket}/${fileName}:${expires}`;
  const expected = crypto.createHmac('sha256', getSigningSecret()).update(data).digest('hex');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export interface AuthenticatedRequest extends Request {
  authUser?: UserProfile;
  authToken?: string;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }
  next();
}

export function requireRoles(...allowed: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowed.includes(req.authUser.role)) {
      res.status(403).json({
        error: `Access denied. Required role: ${allowed.join(' or ')}.`,
      });
      return;
    }
    next();
  };
}

const usedChallengeNonces = new Map<string, number>();

function pruneUsedChallenges(): void {
  const now = Date.now();
  for (const [nonce, exp] of usedChallengeNonces.entries()) {
    if (exp <= now) {
      usedChallengeNonces.delete(nonce);
    }
  }
}

export function createHumanChallenge(): {
  prompt: string;
  challengeToken: string;
  expiresAt: string;
} {
  pruneUsedChallenges();
  const a = 2 + Math.floor(Math.random() * 8);
  const b = 1 + Math.floor(Math.random() * 9);
  const answer = String(a + b);
  const nonce = crypto.randomBytes(12).toString('hex');
  const expMs = Date.now() + 1000 * 60 * 5; // 5-minute challenge validity
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`human:${nonce}:${answer}:${expMs}`)
    .digest('hex');

  return {
    prompt: `Security check: What is ${a} + ${b}?`,
    challengeToken: `${nonce}.${expMs}.${sig}`,
    expiresAt: new Date(expMs).toISOString(),
  };
}

export function verifyHumanChallenge(challengeToken: string, userAnswer: string): boolean {
  pruneUsedChallenges();
  if (!challengeToken || !userAnswer) return false;
  const parts = String(challengeToken).trim().split('.');
  if (parts.length !== 3) return false;

  const [nonce, expStr, sig] = parts;
  const expMs = Number(expStr);
  if (!nonce || !Number.isFinite(expMs) || expMs < Date.now()) {
    return false;
  }
  if (usedChallengeNonces.has(nonce)) {
    return false;
  }

  const normalized = String(userAnswer).trim();
  if (!/^\d{1,3}$/.test(normalized)) {
    return false;
  }

  const expected = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`human:${nonce}:${normalized}:${expMs}`)
    .digest('hex');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return false;
  }

  usedChallengeNonces.set(nonce, expMs);
  return true;
}

