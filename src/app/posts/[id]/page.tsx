"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Bookmark, EyeOff, Heart, Pencil, Trash2, UserPlus, UserCheck } from "lucide-react";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { ArticleAudioPlayer } from "@/components/ArticleAudioPlayer";
import { useAuth } from "@/components/AuthProvider";
import { extractHeadings } from "@/lib/utils";
import {
  getCachedPost,
  invalidateFeedCache,
  invalidatePostCache,
  setCachedPost,
} from "@/lib/client-cache";

interface PostDetail {
  id: string;
  title: string;
  content: string;
  tldr: string[];
  pillars: string[];
  tags: string[];
  readTime: number;
  published: boolean;
  authorId: string;
  createdAt: string;
  likeCount: number;
  saveCount: number;
  liked: boolean;
  saved: boolean;
  neutral: boolean;
  isFollowing: boolean;
  author: {
    id: string;
    uid: string;
    name: string;
    image: string | null;
    bio: string | null;
    socials: Record<string, string>;
  };
}

export default function PostDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();

  const initialCached = getCachedPost<PostDetail>(id);
  const [post, setPost] = useState<PostDetail | null>(() => initialCached);
  const [loading, setLoading] = useState(() => !initialCached);
  const [progress, setProgress] = useState(0);

  const loadPost = useCallback(async () => {
    const cached = getCachedPost<PostDetail>(id);
    if (cached) {
      setPost(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const res = await fetch(`/api/posts/${id}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setPost(data.post);
        if (data.post) setCachedPost(id, data.post);
      } else if (!cached) {
        setPost(null);
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadPost();
  }, [loadPost]);

  useEffect(() => {
    const onScroll = () => {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) return;
      setProgress(Math.min(100, Math.max(0, (window.scrollY / docHeight) * 100)));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const toggleInteraction = async (type: "LIKE" | "SAVE" | "NEUTRAL") => {
    if (!user) {
      router.push("/auth");
      return;
    }
    if (!post) return;
    const res = await fetch("/api/interactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ postId: post.id, type }),
    });
    if (res.ok) {
      const data = await res.json();
      setPost((prev) => {
        if (!prev) return prev;
        let next = prev;
        if (type === "LIKE") next = { ...prev, liked: data.active, likeCount: data.count };
        else if (type === "SAVE") next = { ...prev, saved: data.active, saveCount: data.count };
        else if (type === "NEUTRAL") next = { ...prev, neutral: data.active };
        setCachedPost(prev.id, next);
        return next;
      });
      invalidateFeedCache();
    }
  };

  const toggleFollow = async () => {
    if (!user) {
      router.push("/auth");
      return;
    }
    if (!post) return;
    const res = await fetch("/api/follow", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetUserId: post.author.id }),
    });
    if (res.ok) {
      const data = await res.json();
      setPost((prev) => (prev ? { ...prev, isFollowing: data.following } : prev));
    }
  };

  const handleDelete = async () => {
    if (!post || !confirm("Delete this article permanently?")) return;
    const res = await fetch(`/api/posts/${post.id}`, { method: "DELETE" });
    if (res.ok) {
      invalidatePostCache(post.id);
      invalidateFeedCache();
      router.push("/");
    }
  };

  if (loading) {
    return <div className="mx-auto max-w-3xl text-xs text-zinc-500">Loading article...</div>;
  }

  if (!post) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-zinc-200 p-8 text-center dark:border-zinc-800">
        <p className="mb-3 text-sm font-medium">Article not found.</p>
        <Link href="/" className="text-xs underline">
          Back to feed
        </Link>
      </div>
    );
  }

  const headings = extractHeadings(post.content);
  const isOwner = user?.id === post.authorId;

  return (
    <>
      <div
        className="fixed left-0 top-14 z-30 h-0.5 bg-zinc-900 transition-all dark:bg-zinc-100"
        style={{ width: `${progress}%` }}
      />

      <div className="mx-auto flex max-w-5xl gap-10">
        <article className="min-w-0 flex-1 max-w-3xl">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {post.pillars.map((p) => (
              <span
                key={p}
                className="rounded-full border border-zinc-200 px-2.5 py-0.5 text-[11px] font-medium text-zinc-700 dark:border-zinc-800 dark:text-zinc-300"
              >
                {p}
              </span>
            ))}
            {!post.published && (
              <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                Draft
              </span>
            )}
          </div>

          <h1 className="mb-4 text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-4xl">
            {post.title}
          </h1>

          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-5 dark:border-zinc-800">
            <div className="flex items-center gap-3">
              <Link href={`/profile/${post.author.uid}`} className="flex items-center gap-2.5">
                {post.author.image ? (
                  <img
                    src={post.author.image}
                    alt={post.author.name}
                    className="h-9 w-9 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-200 text-xs font-semibold dark:bg-zinc-800">
                    {post.author.name[0]?.toUpperCase()}
                  </span>
                )}
                <div>
                  <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    {post.author.name}
                  </div>
                  <div className="text-xs text-zinc-500">
                    @{post.author.uid} · {new Date(post.createdAt).toLocaleDateString()} · {post.readTime} min read
                  </div>
                </div>
              </Link>

              {!isOwner && (
                <button
                  onClick={toggleFollow}
                  className={`ml-2 inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition ${
                    post.isFollowing
                      ? "border border-zinc-200 text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
                      : "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  }`}
                >
                  {post.isFollowing ? (
                    <>
                      <UserCheck className="h-3 w-3" /> Following
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-3 w-3" /> Follow
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => toggleInteraction("LIKE")}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition ${
                  post.liked
                    ? "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400"
                    : "border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900"
                }`}
              >
                <Heart className={`h-3.5 w-3.5 ${post.liked ? "fill-current" : ""}`} />
                <span>{post.likeCount}</span>
              </button>

              <button
                onClick={() => toggleInteraction("SAVE")}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition ${
                  post.saved
                    ? "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                    : "border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900"
                }`}
              >
                <Bookmark className={`h-3.5 w-3.5 ${post.saved ? "fill-current" : ""}`} />
                <span>{post.saved ? "Saved" : "Save"}</span>
              </button>

              <button
                onClick={() => toggleInteraction("NEUTRAL")}
                title="Mark neutral (don't recommend similar)"
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-xs transition ${
                  post.neutral
                    ? "border-zinc-400 bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
                    : "border-zinc-200 text-zinc-500 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900"
                }`}
              >
                <EyeOff className="h-3.5 w-3.5" />
              </button>

              {isOwner && (
                <>
                  <Link
                    href={`/posts/${post.id}/edit`}
                    className="inline-flex items-center gap-1 rounded-full border border-zinc-200 px-3 py-1.5 text-xs text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
                  >
                    <Pencil className="h-3 w-3" /> Edit
                  </Link>
                  <button
                    onClick={handleDelete}
                    className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 px-3 py-1.5 text-xs text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                  >
                    <Trash2 className="h-3 w-3" /> Delete
                  </button>
                </>
              )}
            </div>
          </div>

          {post.tldr.length > 0 && (
            <div className="mb-6 rounded-2xl border border-zinc-200/80 bg-zinc-100/60 p-4 dark:border-zinc-800 dark:bg-zinc-900/60 sm:p-5">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                TL;DR
              </div>
              <MarkdownRenderer
                content={post.tldr.map((bullet) => `- ${bullet}`).join("\n")}
                compact
              />
            </div>
          )}

          <ArticleAudioPlayer title={post.title} content={post.content} />

          {headings.length > 0 && (
            <details className="mb-6 rounded-2xl border border-zinc-200/80 bg-white/60 p-3.5 dark:border-zinc-800/80 dark:bg-zinc-900/40 lg:hidden">
              <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wider text-zinc-500">
                On this page ({headings.length})
              </summary>
              <nav className="mt-2.5 space-y-1.5 text-xs">
                {headings.map((h) => (
                  <a
                    key={h.id}
                    href={`#${h.id}`}
                    className={`block truncate text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 ${
                      h.level === 3 ? "pl-3" : ""
                    }`}
                  >
                    {h.text}
                  </a>
                ))}
              </nav>
            </details>
          )}

          <MarkdownRenderer content={post.content} />

          {post.tags.length > 0 && (
            <div className="mt-10 flex flex-wrap gap-2 border-t border-zinc-200 pt-6 dark:border-zinc-800">
              {post.tags.map((tag) => (
                <Link
                  key={tag}
                  href={`/?q=${encodeURIComponent(tag)}`}
                  className="rounded-full bg-zinc-100 px-3 py-1 text-xs text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
                >
                  #{tag.replace(/\s+/g, "")}
                </Link>
              ))}
            </div>
          )}
        </article>

        {headings.length > 0 && (
          <aside className="hidden w-56 shrink-0 lg:block">
            <div className="sticky top-24 rounded-2xl border border-zinc-200/80 bg-white/60 p-4 dark:border-zinc-800/80 dark:bg-zinc-900/40">
              <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                On this page
              </div>
              <nav className="space-y-1.5 text-xs">
                {headings.map((h) => (
                  <a
                    key={h.id}
                    href={`#${h.id}`}
                    className={`block truncate text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 ${
                      h.level === 3 ? "pl-3" : ""
                    }`}
                  >
                    {h.text}
                  </a>
                ))}
              </nav>
            </div>
          </aside>
        )}
      </div>
    </>
  );
}
