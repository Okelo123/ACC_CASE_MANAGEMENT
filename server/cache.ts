import { Response } from 'express';

export const TTL_POLICIES = {
  PUBLIC_ADVOCATE_VERIFY_MS: 10 * 60 * 1000, // 10 minutes
  EXECUTIVE_ANALYTICS_MS: 5 * 60 * 1000, // 5 minutes
  USER_SESSION_MS: 30 * 60 * 1000, // 30 minutes
} as const;

export const STRICTLY_EXCLUDED_CACHE_RESOURCES = [
  'Complaint details (/api/cases, /api/cases/:ref)',
  'Evidence files (/api/files/*)',
  'Investigation notes (/api/cases/:id/notes)',
  'Private citizen information (/api/profile, /api/auth/me)',
];

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  userId?: string;
}

const MAX_CACHE_ENTRIES = 2000;

class AccTtlCacheService {
  private store = new Map<string, CacheEntry<unknown>>();
  private hits = 0;
  private misses = 0;
  private invalidations = 0;

  get<T>(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) {
      this.misses += 1;
      return null;
    }
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      this.misses += 1;
      return null;
    }
    this.hits += 1;
    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlMs: number, options?: { userId?: string }): void {
    if (ttlMs <= 0) return;
    if (this.store.size >= MAX_CACHE_ENTRIES && !this.store.has(key)) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
      userId: options?.userId,
    });
  }

  del(key: string): void {
    if (this.store.delete(key)) {
      this.invalidations += 1;
    }
  }

  invalidatePrefix(prefix: string): number {
    let removed = 0;
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
        removed += 1;
      }
    }
    this.invalidations += removed;
    return removed;
  }

  invalidateUserSessions(userId: string): number {
    let removed = 0;
    for (const [key, entry] of this.store.entries()) {
      if (key.startsWith('session:') && entry.userId === userId) {
        this.store.delete(key);
        removed += 1;
      }
    }
    this.invalidations += removed;
    return removed;
  }

  pruneExpired(): void {
    const now = Date.now();
    for (const [key, entry] of this.store.entries()) {
      if (now > entry.expiresAt) {
        this.store.delete(key);
      }
    }
  }

  getStats() {
    this.pruneExpired();
    return {
      backend: process.env.REDIS_URL ? 'Redis-Compatible TTL Store (Configured)' : 'In-Memory Redis-Compatible TTL Store',
      entriesCount: this.store.size,
      hits: this.hits,
      misses: this.misses,
      invalidations: this.invalidations,
      ttlPolicies: {
        publicAdvocateVerifyMinutes: Math.round(TTL_POLICIES.PUBLIC_ADVOCATE_VERIFY_MS / 60000),
        executiveAnalyticsMinutes: Math.round(TTL_POLICIES.EXECUTIVE_ANALYTICS_MS / 60000),
        userSessionVerifyMinutes: Math.round(TTL_POLICIES.USER_SESSION_MS / 60000),
      },
      strictlyExcluded: STRICTLY_EXCLUDED_CACHE_RESOURCES,
    };
  }
}

export const accCache = new AccTtlCacheService();

/**
 * Enforces strict no-store headers on endpoints returning complaint details,
 * evidence files, investigation notes, or private citizen information.
 */
export function applyNoStoreHeaders(res: Response): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
}
