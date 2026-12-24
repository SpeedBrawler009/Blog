const SERVER_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_POST_CACHE = 200;

interface CacheEntry<T> {
  data: T;
  ts: number;
}

const g = globalThis as unknown as {
  __axiomFeedCache?: CacheEntry<unknown> | null;
  __axiomPostCache?: Map<string, CacheEntry<unknown>>;
};

if (!g.__axiomPostCache) {
  g.__axiomPostCache = new Map();
}

export function getCachedPublishedFeed<T>(): T | null {
  const entry = g.__axiomFeedCache;
  if (!entry) return null;
  if (Date.now() - entry.ts > SERVER_CACHE_TTL_MS) {
    g.__axiomFeedCache = null;
    return null;
  }
  return entry.data as T;
}

export function setCachedPublishedFeed<T>(data: T): void {
  g.__axiomFeedCache = { data, ts: Date.now() };
}

export function getCachedPostDetail<T>(id: string): T | null {
  const map = g.__axiomPostCache!;
  const entry = map.get(id);
  if (!entry) return null;
  if (Date.now() - entry.ts > SERVER_CACHE_TTL_MS) {
    map.delete(id);
    return null;
  }
  return entry.data as T;
}

export function setCachedPostDetail<T>(id: string, data: T): void {
  const map = g.__axiomPostCache!;
  map.set(id, { data, ts: Date.now() });
  if (map.size > MAX_POST_CACHE) {
    const oldest = map.keys().next().value;
    if (oldest) map.delete(oldest);
  }
}

export function invalidateServerPostCaches(postId?: string): void {
  g.__axiomFeedCache = null;
  if (postId) {
    g.__axiomPostCache?.delete(postId);
  } else {
    g.__axiomPostCache?.clear();
  }
}
