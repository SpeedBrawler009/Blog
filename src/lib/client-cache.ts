const DEFAULT_TTL_MS = 5 * 60 * 1000;
const MAX_ENTRIES = 100;

interface CacheEntry<T> {
  data: T;
  ts: number;
}

const feedCache = new Map<string, CacheEntry<unknown>>();
const postCache = new Map<string, CacheEntry<unknown>>();
const inflightPosts = new Map<string, Promise<unknown | null>>();

function pruneOldest(map: Map<string, CacheEntry<unknown>>) {
  if (map.size <= MAX_ENTRIES) return;
  const oldestKey = map.keys().next().value;
  if (oldestKey) map.delete(oldestKey);
}

export function getCachedFeed<T>(key: string, ttlMs = DEFAULT_TTL_MS): T | null {
  const entry = feedCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > ttlMs) {
    feedCache.delete(key);
    return null;
  }
  return entry.data as T;
}

export function setCachedFeed<T>(key: string, data: T): void {
  feedCache.set(key, { data, ts: Date.now() });
  pruneOldest(feedCache);
}

export function invalidateFeedCache(): void {
  feedCache.clear();
}

export function getCachedPost<T>(id: string, ttlMs = DEFAULT_TTL_MS): T | null {
  const entry = postCache.get(id);
  if (!entry) return null;
  if (Date.now() - entry.ts > ttlMs) {
    postCache.delete(id);
    return null;
  }
  return entry.data as T;
}

export function setCachedPost<T>(id: string, data: T): void {
  postCache.set(id, { data, ts: Date.now() });
  pruneOldest(postCache);
}

export function invalidatePostCache(id?: string): void {
  if (id) {
    postCache.delete(id);
  } else {
    postCache.clear();
  }
}

export function prefetchPost(id: string): void {
  if (!id || typeof window === "undefined") return;
  if (getCachedPost(id) || inflightPosts.has(id)) return;

  const req = fetch(`/api/posts/${id}`)
    .then(async (res) => {
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.post) {
        setCachedPost(id, data.post);
        return data.post;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      inflightPosts.delete(id);
    });

  inflightPosts.set(id, req);
}
