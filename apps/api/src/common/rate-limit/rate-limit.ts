import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

export const RATE_LIMIT_KEY = 'rateLimit';

export interface RateLimitRule {
  /** Requests allowed in the window. */
  limit: number;
  windowMs: number;
}

/** Tighter limit for a sensitive route (password change, data export, account deletion, uploads). */
export const RateLimit = (limit: number, windowMs: number) => SetMetadata(RATE_LIMIT_KEY, { limit, windowMs } satisfies RateLimitRule);

/** Defaults for every other route, per signed-in user (or per IP address for guests). */
export const DEFAULT_READ_LIMIT: RateLimitRule = { limit: 300, windowMs: 60_000 };
export const DEFAULT_WRITE_LIMIT: RateLimitRule = { limit: 60, windowMs: 60_000 };

/**
 * Sliding-window counter kept in memory. Good for one API instance; when the API runs on several
 * instances, swap the store for Redis (same interface) so limits are shared.
 */
export class RateLimitStore {
  private hits = new Map<string, number[]>();
  private lastSweep = 0;

  /** Records a hit; returns how many seconds to wait, or 0 when allowed. */
  hit(key: string, rule: RateLimitRule, now = Date.now()): number {
    this.sweep(now);
    const since = now - rule.windowMs;
    const list = (this.hits.get(key) ?? []).filter((t) => t > since);
    if (list.length >= rule.limit) {
      this.hits.set(key, list);
      return Math.max(1, Math.ceil((list[0] + rule.windowMs - now) / 1000));
    }
    list.push(now);
    this.hits.set(key, list);
    return 0;
  }

  private sweep(now: number) {
    if (now - this.lastSweep < 60_000) return;
    this.lastSweep = now;
    for (const [k, list] of this.hits) {
      const fresh = list.filter((t) => t > now - 3_600_000);
      if (fresh.length === 0) this.hits.delete(k);
      else this.hits.set(k, fresh);
    }
  }
}

interface Req {
  method: string;
  ip?: string;
  route?: { path?: string };
  url?: string;
  user?: { id: string };
  socket?: { remoteAddress?: string };
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly store = new RateLimitStore();

  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest() as Req;
    const custom = this.reflector.getAllAndOverride<RateLimitRule | undefined>(RATE_LIMIT_KEY, [ctx.getHandler(), ctx.getClass()]);
    const write = req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS';
    const rule = custom ?? (write ? DEFAULT_WRITE_LIMIT : DEFAULT_READ_LIMIT);
    const who = req.user?.id ?? `ip:${req.ip ?? req.socket?.remoteAddress ?? 'unknown'}`;
    // Custom limits count per route; defaults count all reads (or all writes) together.
    const bucket = custom ? `${req.method} ${req.route?.path ?? req.url ?? ''}` : write ? 'write' : 'read';
    const wait = this.store.hit(`${who}|${bucket}`, rule);
    if (wait > 0) {
      throw new HttpException({ statusCode: 429, message: `Too many requests. Please wait ${wait} seconds and try again.`, retryAfter: wait }, HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }
}
