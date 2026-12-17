/**
 * Lightweight per-socket sliding-window rate limiter for sensitive events.
 */
export const createSocketRateLimiter = ({
  windowMs = 10000,
  maxEvents = 30,
} = {}) => {
  const buckets = new Map();

  const allow = (socketId, eventName) => {
    const key = `${socketId}:${eventName}`;
    const now = Date.now();
    const timestamps = buckets.get(key) || [];
    const fresh = timestamps.filter((ts) => now - ts < windowMs);

    if (fresh.length >= maxEvents) {
      buckets.set(key, fresh);
      return false;
    }

    fresh.push(now);
    buckets.set(key, fresh);
    return true;
  };

  const clearSocket = (socketId) => {
    const prefix = `${socketId}:`;
    for (const key of buckets.keys()) {
      if (key.startsWith(prefix)) {
        buckets.delete(key);
      }
    }
  };

  return { allow, clearSocket };
};

export default createSocketRateLimiter;
