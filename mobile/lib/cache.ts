const TTL_MS = 5 * 60 * 1000;
const MAX_ENTRIES = 80;

const postCache = new Map<string, { data: unknown; ts: number }>();

export function getCachedMobilePost<T>(id: string): T | null {
  const entry = postCache.get(id);
  if (!entry) return null;
  if (Date.now() - entry.ts > TTL_MS) {
    postCache.delete(id);
    return null;
  }
  return entry.data as T;
}

export function setCachedMobilePost<T>(id: string, data: T): void {
  postCache.set(id, { data, ts: Date.now() });
  if (postCache.size > MAX_ENTRIES) {
    const oldest = postCache.keys().next().value;
    if (oldest) postCache.delete(oldest);
  }
}

export function invalidateMobilePost(id: string): void {
  postCache.delete(id);
}
