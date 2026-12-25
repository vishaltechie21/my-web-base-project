/**
 * In-memory cache for lookups repeated on every request.
 *
 * Simultaneous misses for one key share a single load. A page opening fires
 * many requests at once; without this each of them misses and runs the same
 * query.
 */
export class TtlCache<T> {
  private readonly entries = new Map<string, { value: T; expiresAt: number }>();
  private readonly loading = new Map<string, Promise<T>>();

  constructor(
    private readonly ttlMs: number,
    private readonly maxEntries = 5000
  ) {}

  /**
   * @param shouldCache return false for results that must be looked up again
   *   next time, such as a fallback used because the query failed.
   */
  get(
    key: string,
    load: () => Promise<T>,
    shouldCache: (value: T) => boolean = () => true
  ): Promise<T> {
    const cached = this.entries.get(key);
    if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.value);

    const pending = this.loading.get(key);
    if (pending) return pending;

    const promise: Promise<T> = load()
      .then((value) => {
        // A delete() during the load removes it from `loading`; what it read
        // may already be out of date, so it is not stored.
        if (this.loading.get(key) === promise && shouldCache(value)) this.store(key, value);
        return value;
      })
      .finally(() => {
        if (this.loading.get(key) === promise) this.loading.delete(key);
      });
    this.loading.set(key, promise);
    return promise;
  }

  delete(key: string): void {
    this.entries.delete(key);
    this.loading.delete(key);
  }

  deleteWhere(matches: (key: string) => boolean): void {
    for (const key of [...this.entries.keys(), ...this.loading.keys()]) {
      if (matches(key)) this.delete(key);
    }
  }

  clear(): void {
    this.entries.clear();
    this.loading.clear();
  }

  private store(key: string, value: T): void {
    if (this.entries.size >= this.maxEntries) {
      const now = Date.now();
      for (const [existing, entry] of this.entries) {
        if (entry.expiresAt <= now) this.entries.delete(existing);
      }
      const oldest = this.entries.keys().next().value;
      if (this.entries.size >= this.maxEntries && oldest !== undefined) this.entries.delete(oldest);
    }
    this.entries.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }
}
