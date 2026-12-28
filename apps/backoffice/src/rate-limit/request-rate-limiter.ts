import { Injectable } from '@nestjs/common';
import { RequestLimit } from '../config/configuration';

const SWEEP_EVERY_MS = 60 * 1000;

/**
 * Counts requests per scope and IP address in memory. Each running instance keeps its own counts,
 * which is enough for these coarse limits; the failed login limits are shared through the database.
 */
@Injectable()
export class RequestRateLimiter {
  private readonly windows = new Map<
    string,
    { count: number; resetsAt: number }
  >();
  private lastSweep = Date.now();

  /** Counts one request. Returns how many seconds to wait, or 0 when it is allowed. */
  consume(scope: string, ip: string, limit: RequestLimit): number {
    const now = Date.now();
    this.sweep(now);

    const key = `${scope}:${ip}`;
    let window = this.windows.get(key);
    if (!window || window.resetsAt <= now) {
      window = { count: 0, resetsAt: now + limit.windowSeconds * 1000 };
      this.windows.set(key, window);
    }
    window.count++;

    return window.count > limit.maxRequests
      ? Math.ceil((window.resetsAt - now) / 1000)
      : 0;
  }

  private sweep(now: number): void {
    if (now - this.lastSweep < SWEEP_EVERY_MS) return;
    this.lastSweep = now;
    for (const [key, window] of this.windows) {
      if (window.resetsAt <= now) this.windows.delete(key);
    }
  }
}
