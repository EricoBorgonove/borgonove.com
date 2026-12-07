/**
 * Fixed-window rate limiter kept in memory (one container, one process).
 * hit(key) returns false once the key used up `limit` hits in the window.
 */
export function createRateLimiter({ limit = 5, windowMs = 15 * 60 * 1000, now = Date.now } = {}) {
  const hits = new Map();
  let lastSweep = now();

  function sweep(current) {
    if (current - lastSweep < windowMs) return;
    lastSweep = current;
    for (const [key, entry] of hits) {
      if (entry.resetAt <= current) hits.delete(key);
    }
  }

  return {
    hit(key = "unknown") {
      const current = now();
      sweep(current);
      const entry = hits.get(key);
      if (!entry || entry.resetAt <= current) {
        hits.set(key, { count: 1, resetAt: current + windowMs });
        return true;
      }
      if (entry.count >= limit) return false;
      entry.count += 1;
      return true;
    },
    reset() {
      hits.clear();
    },
  };
}
