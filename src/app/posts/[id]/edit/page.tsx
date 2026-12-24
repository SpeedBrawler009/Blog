"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { PostEditor } from "@/components/PostEditor";
import { useAuth } from "@/components/AuthProvider";

export default function EditPostPage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [loaded, setLoaded] = useState<{
    title: string;
    content: string;
    pillars: string[];
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    fetch(`/api/posts/${encodeURIComponent(id)}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.post) {
          setLoaded({
            title: data.post.title,
            content: data.post.content,
            pillars: data.post.pillars || [],
          });
        }
      })
      .finally(() => setLoading(false));
  }, [id, user, authLoading]);

  if (!authLoading && !user) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-zinc-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900/50">
        <p className="mb-4 text-sm text-zinc-600 dark:text-zinc-400">
          Sign in to edit your articles.
        </p>
        <button
          onClick={() => router.push("/auth")}
          className="rounded-full bg-zinc-900 px-5 py-2 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
        >
          Go to Sign in
        </button>
      </div>
    );
  }

  if (loading || authLoading) {
    return <div className="mx-auto max-w-3xl text-xs text-zinc-500">Loading editor...</div>;
  }

  if (!loaded) {
    return <div className="mx-auto max-w-3xl text-xs text-zinc-500">Article not found.</div>;
  }

  return (
    <PostEditor
      key={id}
      mode="edit"
      postId={id}
      initialTitle={loaded.title}
      initialContent={loaded.content}
      initialPillars={loaded.pillars}
    />
  );
}
