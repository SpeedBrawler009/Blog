"use client";

import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { PostEditor } from "@/components/PostEditor";

export default function WritePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  if (!loading && !user) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-zinc-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900/50">
        <p className="mb-4 text-sm text-zinc-600 dark:text-zinc-400">
          Sign in to write and publish articles.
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

  return <PostEditor key="new-draft" mode="create" />;
}
