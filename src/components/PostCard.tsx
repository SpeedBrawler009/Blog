"use client";

import Link from "next/link";
import { Bookmark, EyeOff, Heart } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "./AuthProvider";
import { invalidateFeedCache, invalidatePostCache, prefetchPost } from "@/lib/client-cache";
import { useRouter } from "next/navigation";

export interface PostSummary {
  id: string;
  title: string;
  content: string;
  tldr: string[];
  pillars: string[];
  tags: string[];
  readTime: number;
  published: boolean;
  createdAt: string;
  likeCount: number;
  saveCount: number;
  liked: boolean;
  saved: boolean;
  neutral: boolean;
  author: {
    id: string;
    uid: string;
    name: string;
    image: string | null;
  };
}

const PILLAR_STYLES: Record<string, string> = {
  Tech: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20",
  Finance: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
  Math: "bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/20",
};

export function PostCard({
  post,
  onNeutralHide,
}: {
  post: PostSummary;
  onNeutralHide?: (postId: string) => void;
}) {
  const { user } = useAuth();
  const router = useRouter();
  const [liked, setLiked] = useState(post.liked);
  const [likeCount, setLikeCount] = useState(post.likeCount);
  const [saved, setSaved] = useState(post.saved);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLiked(post.liked);
    setLikeCount(post.likeCount);
    setSaved(post.saved);
  }, [post.id, post.liked, post.likeCount, post.saved]);

  const toggleInteraction = async (type: "LIKE" | "SAVE" | "NEUTRAL") => {
    if (!user) {
      router.push("/auth");
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/interactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId: post.id, type }),
      });
      if (res.ok) {
        const data = await res.json();
        if (type === "LIKE") {
          setLiked(data.active);
          setLikeCount(data.count);
        } else if (type === "SAVE") {
          setSaved(data.active);
        } else if (type === "NEUTRAL" && data.active) {
          onNeutralHide?.(post.id);
        }
        invalidatePostCache(post.id);
        invalidateFeedCache();
      }
    } finally {
      setBusy(false);
    }
  };

  const excerpt =
    post.tldr?.[0] ||
    post.content.replace(/[#*`>$]/g, "").slice(0, 160).trim() + "...";

  const formattedDate = new Date(post.createdAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });

  return (
    <article className="group rounded-2xl border border-zinc-200/80 bg-white p-4 transition hover:border-zinc-300 dark:border-zinc-800/80 dark:bg-zinc-900/50 dark:hover:border-zinc-700 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`/profile/${post.author.uid}`}
          className="flex items-center gap-2 text-xs text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          {post.author.image ? (
            <img
              src={post.author.image}
              alt={post.author.name}
              className="h-5 w-5 rounded-full object-cover"
            />
          ) : (
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-zinc-200 text-[10px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
              {post.author.name[0]?.toUpperCase()}
            </span>
          )}
          <span className="font-medium text-zinc-800 dark:text-zinc-200">
            {post.author.name}
          </span>
          <span className="text-zinc-400">·</span>
          <span>{formattedDate}</span>
          <span className="text-zinc-400">·</span>
          <span>{post.readTime} min read</span>
        </Link>

        <div className="flex items-center gap-1.5">
          {post.pillars.map((pillar) => (
            <span
              key={pillar}
              className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                PILLAR_STYLES[pillar] || "border-zinc-200 text-zinc-600 dark:border-zinc-700 dark:text-zinc-400"
              }`}
            >
              {pillar}
            </span>
          ))}
        </div>
      </div>

      <Link
        href={`/posts/${post.id}`}
        onMouseEnter={() => prefetchPost(post.id)}
        onFocus={() => prefetchPost(post.id)}
        className="block"
      >
        <h2 className="mb-1.5 text-lg font-semibold tracking-tight text-zinc-900 transition group-hover:text-zinc-600 dark:text-zinc-100 dark:group-hover:text-zinc-300">
          {post.title}
        </h2>
        <p className="mb-4 line-clamp-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
          {excerpt}
        </p>
      </Link>

      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {post.tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-600 dark:bg-zinc-800/80 dark:text-zinc-400"
            >
              #{tag.replace(/\s+/g, "")}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => toggleInteraction("LIKE")}
            title="Like"
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs transition ${
              liked
                ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                : "text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${liked ? "fill-current" : ""}`} />
            <span>{likeCount}</span>
          </button>

          <button
            onClick={() => toggleInteraction("SAVE")}
            title="Save to reading list"
            className={`inline-flex items-center rounded-full p-1.5 text-xs transition ${
              saved
                ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                : "text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${saved ? "fill-current" : ""}`} />
          </button>

          <button
            onClick={() => toggleInteraction("NEUTRAL")}
            title="Not interested (don't recommend similar)"
            className="inline-flex items-center rounded-full p-1.5 text-xs text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <EyeOff className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </article>
  );
}
