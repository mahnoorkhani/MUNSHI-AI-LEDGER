export const TEN_MINUTES_MS = 10 * 60 * 1000;

interface CacheEntry<T> {
  value: T;
  expiresAtMs: number;
}

export class ClientTtlCache<T> {
  private readonly store = new Map<string, CacheEntry<T>>();

  constructor(
    private readonly ttlMs: number = TEN_MINUTES_MS,
    private readonly maxEntries: number = 200
  ) {}

  get(key: string, nowMs: number = Date.now()): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (nowMs >= entry.expiresAtMs) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  set(key: string, value: T, nowMs: number = Date.now()): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, {
      value,
      expiresAtMs: nowMs + this.ttlMs,
    });
  }

  clear(): void {
    this.store.clear();
  }
}

export const dashboardSummaryCache = new ClientTtlCache<string>(TEN_MINUTES_MS);
export const reminderDraftCache = new ClientTtlCache<string>(TEN_MINUTES_MS);
