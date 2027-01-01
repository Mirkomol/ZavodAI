const MAX_FAILURES = 10;
const WINDOW_MS = 15 * 60_000;

/**
 * Parol topishga qarshi cheklov, hisob böyicha. Kutubxonaning IP böyicha cheklovi yetarli emas:
 * IP manzil sörov sarlavhasidan olinadi va uni soxtalashtirish mumkin.
 */
export class LoginThrottle {
  private readonly failures = new Map<string, { count: number; until: number }>();

  isBlocked(account: string, now = Date.now()): boolean {
    const entry = this.failures.get(account);
    return entry !== undefined && entry.until > now && entry.count >= MAX_FAILURES;
  }

  fail(account: string, now = Date.now()): void {
    for (const [key, { until }] of this.failures) if (until <= now) this.failures.delete(key);
    const count = (this.failures.get(account)?.count ?? 0) + 1;
    this.failures.set(account, { count, until: now + WINDOW_MS });
  }

  clear(account: string): void {
    this.failures.delete(account);
  }
}
