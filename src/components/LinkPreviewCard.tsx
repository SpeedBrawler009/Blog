"use client";

import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";

interface LinkMeta {
  url: string;
  domain: string;
  title: string;
  description: string;
  image: string | null;
}

export function LinkPreviewCard({ url }: { url: string }) {
  const [meta, setMeta] = useState<LinkMeta | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/link-preview?url=${encodeURIComponent(url)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data?.title) setMeta(data);
        else setFailed(true);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (failed || !meta) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className="inline-flex items-center gap-1.5 text-sm underline"
      >
        <span>{url}</span>
        <ExternalLink className="h-3.5 w-3.5" />
      </a>
    );
  }

  return (
    <a
      href={meta.url}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="not-prose my-4 flex items-center justify-between gap-4 overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/60 dark:hover:border-zinc-700"
    >
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center gap-1.5 text-[11px] text-zinc-500">
          <ExternalLink className="h-3 w-3 shrink-0" />
          <span className="truncate">{meta.domain}</span>
        </div>
        <div className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          {meta.title}
        </div>
        {meta.description && (
          <p className="mt-1 line-clamp-2 text-xs text-zinc-600 dark:text-zinc-400">
            {meta.description}
          </p>
        )}
      </div>
      {meta.image && (
        <img
          src={meta.image}
          alt={meta.title}
          loading="lazy"
          className="h-20 w-28 shrink-0 rounded-lg object-cover"
        />
      )}
    </a>
  );
}
