"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { PostCard, PostSummary } from "@/components/PostCard";
import { useAuth } from "@/components/AuthProvider";
import { getCachedFeed, setCachedFeed } from "@/lib/client-cache";

const TABS = [
  { id: "for-you", label: "For You" },
  { id: "latest", label: "Latest" },
  { id: "following", label: "Following" },
] as const;

const PILLARS = ["All", "Tech", "Finance", "Math"] as const;

interface SemanticPostSummary extends PostSummary {
  similarity?: number;
}

interface CachedFeedPayload {
  posts: PostSummary[];
  similarPosts: SemanticPostSummary[];
  hasMore: boolean;
}

function FeedContent() {
  const searchParams = useSearchParams();
  const q = searchParams.get("q") || "";
  const { user } = useAuth();

  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("for-you");
  const [pillar, setPillar] = useState<(typeof PILLARS)[number]>("All");
  const cacheKey = `${user?.id || "anon"}|${tab}|${pillar}|${q}`;
  const initialCached = getCachedFeed<CachedFeedPayload>(cacheKey);

  const [posts, setPosts] = useState<PostSummary[]>(() => initialCached?.posts ?? []);
  const [similarPosts, setSimilarPosts] = useState<SemanticPostSummary[]>(
    () => initialCached?.similarPosts ?? []
  );
  const [loading, setLoading] = useState(() => !initialCached);
  const [hasMore, setHasMore] = useState(() => initialCached?.hasMore ?? false);
  const [loadingMore, setLoadingMore] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const loadPosts = useCallback(async () => {
    const cached = getCachedFeed<CachedFeedPayload>(cacheKey);
    if (cached) {
      setPosts(cached.posts);
      setSimilarPosts(cached.similarPosts);
      setHasMore(cached.hasMore);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const params = new URLSearchParams({ tab, pillar, offset: "0", limit: "10" });
      if (q) params.set("q", q);
      const res = await fetch(`/api/posts?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const nextPosts: PostSummary[] = data.posts || [];
        const nextSimilar: SemanticPostSummary[] = data.similarPosts || [];
        const nextHasMore = Boolean(data.hasMore);
        setPosts(nextPosts);
        setSimilarPosts(nextSimilar);
        setHasMore(nextHasMore);
        setCachedFeed<CachedFeedPayload>(cacheKey, {
          posts: nextPosts,
          similarPosts: nextSimilar,
          hasMore: nextHasMore,
        });
      }
    } finally {
      setLoading(false);
    }
  }, [tab, pillar, q, cacheKey]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const params = new URLSearchParams({
        tab,
        pillar,
        offset: String(posts.length),
        limit: "10",
      });
      if (q) params.set("q", q);
      const res = await fetch(`/api/posts?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const next: PostSummary[] = data.posts || [];
        setPosts((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...next.filter((p) => !seen.has(p.id))];
        });
        setHasMore(Boolean(data.hasMore));
      }
    } finally {
      setLoadingMore(false);
    }
  }, [tab, pillar, q, posts.length, loadingMore, hasMore]);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: "200px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loadMore]);

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6 flex flex-col gap-3 border-b border-zinc-200/80 pb-4 dark:border-zinc-800/80 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                tab === t.id
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {PILLARS.map((p) => (
            <button
              key={p}
              onClick={() => setPillar(p)}
              className={`rounded-full border px-3 py-1 text-xs transition ${
                pillar === p
                  ? "border-zinc-900 bg-zinc-900/5 font-medium text-zinc-900 dark:border-zinc-200 dark:bg-zinc-100/10 dark:text-zinc-100"
                  : "border-transparent text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {q && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
          <span>
            Search results for <strong className="text-zinc-900 dark:text-zinc-100">&ldquo;{q}&rdquo;</strong>
          </span>
          <Link href="/" className="underline hover:text-zinc-900 dark:hover:text-zinc-100">
            Clear
          </Link>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-36 animate-pulse rounded-2xl border border-zinc-200/70 bg-white/60 dark:border-zinc-800/70 dark:bg-zinc-900/40"
            />
          ))}
        </div>
      ) : posts.length === 0 && similarPosts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 p-10 text-center dark:border-zinc-800">
          <p className="mb-2 text-sm font-medium text-zinc-800 dark:text-zinc-200">
            {tab === "following" && !user
              ? "Sign in to follow authors and see their articles here."
              : "No articles found yet."}
          </p>
          <p className="mb-4 text-xs text-zinc-500 dark:text-zinc-400">
            Share something on Technology, Finance, or Mathematics to get started.
          </p>
          <Link
            href={user ? "/write" : "/auth"}
            className="inline-flex h-8 items-center rounded-full bg-zinc-900 px-4 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
          >
            {user ? "Write an article" : "Sign in"}
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {posts.length > 0 && (
            <div className="space-y-4">
              {q && (
                <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Matching Articles
                </div>
              )}
              {posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  onNeutralHide={(id) => setPosts((prev) => prev.filter((p) => p.id !== id))}
                />
              ))}
              {hasMore && (
                <div ref={sentinelRef} className="py-4 text-center text-xs text-zinc-400">
                  {loadingMore ? "Loading more articles..." : ""}
                </div>
              )}
            </div>
          )}

          {q && similarPosts.length > 0 && (
            <div className="space-y-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Related Articles
              </div>
              {similarPosts.map((post) => (
                <div key={post.id} className="relative">
                  <PostCard
                    post={post}
                    onNeutralHide={(id) =>
                      setSimilarPosts((prev) => prev.filter((p) => p.id !== id))
                    }
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-3xl text-xs text-zinc-500">Loading feed...</div>}>
      <FeedContent />
    </Suspense>
  );
}
