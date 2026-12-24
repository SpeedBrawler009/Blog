"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Link2, Sparkles, X } from "lucide-react";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { useAuth } from "./AuthProvider";
import { estimateReadTime } from "@/lib/utils";

const PILLARS = ["Tech", "Finance", "Math"] as const;

interface PostEditorProps {
  mode: "create" | "edit";
  postId?: string;
  initialTitle?: string;
  initialContent?: string;
  initialPillars?: string[];
}

export function PostEditor({
  mode,
  postId,
  initialTitle = "",
  initialContent = "",
  initialPillars = [],
}: PostEditorProps) {
  const { user } = useAuth();
  const router = useRouter();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState(initialTitle);
  const [content, setContent] = useState(initialContent);
  const [userPillars, setUserPillars] = useState<string[]>(initialPillars);
  const [view, setView] = useState<"write" | "split" | "preview">("write");
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestedPillars, setSuggestedPillars] = useState<string[]>([]);

  // Reed AI Writer state
  const [reedOpen, setReedOpen] = useState(false);
  const [reedPrompt, setReedPrompt] = useState("");
  const [reedStyle, setReedStyle] = useState<"technical" | "explainer" | "tutorial">("technical");
  const [reedImages, setReedImages] = useState<string[]>([]);
  const [reedLinks, setReedLinks] = useState("");
  const [reedBusy, setReedBusy] = useState(false);
  const reedFileInputRef = useRef<HTMLInputElement>(null);

  const insertAtCursor = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      setContent((prev) => `${prev}${snippet}`);
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const next = content.slice(0, start) + snippet + content.slice(end);
    setContent(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const uploadImageFile = async (file: File) => {
    setError(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Image upload failed.");
        return;
      }
      insertAtCursor(`\n![${file.name.replace(/\.[^.]+$/, "")}](${data.url})\n`);
    } finally {
      setUploading(false);
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imageItem = items.find((item) => item.type.startsWith("image/"));
    if (imageItem) {
      const file = imageItem.getAsFile();
      if (file) {
        e.preventDefault();
        await uploadImageFile(file);
      }
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLTextAreaElement>) => {
    const file = Array.from(e.dataTransfer?.files || []).find((f) =>
      f.type.startsWith("image/")
    );
    if (file) {
      e.preventDefault();
      await uploadImageFile(file);
    }
  };

  const togglePillar = (pillar: string) => {
    setUserPillars((prev) =>
      prev.includes(pillar) ? prev.filter((p) => p !== pillar) : [...prev, pillar]
    );
  };

  const submitPost = async (published: boolean) => {
    setError(null);
    setSuggestedPillars([]);
    setSubmitting(true);
    try {
      const endpoint = mode === "create" ? "/api/posts" : `/api/posts/${postId}`;
      const method = mode === "create" ? "POST" : "PATCH";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, content, userPillars, published }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not save article.");
        if (Array.isArray(data.suggestedPillars) && data.suggestedPillars.length > 0) {
          setSuggestedPillars(data.suggestedPillars);
        }
        return;
      }

      const targetId = mode === "create" ? data.post.id : postId;
      router.push(published ? `/posts/${targetId}` : `/profile/${user?.uid}`);
    } finally {
      setSubmitting(false);
    }
  };

  const runReed = async () => {
    setError(null);
    setReedBusy(true);
    try {
      const links = reedLinks
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean);
      const res = await fetch("/api/ai/reed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: reedPrompt,
          style: reedStyle,
          images: reedImages,
          links,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Reed could not generate the article.");
        return;
      }
      setTitle(data.title || "");
      setContent(data.content || "");
      if (Array.isArray(data.pillars) && data.pillars.length > 0) {
        setUserPillars(data.pillars);
      }
      setReedOpen(false);
    } finally {
      setReedBusy(false);
    }
  };

  const wordCount = content.trim().split(/\s+/).filter(Boolean).length;
  const readTime = estimateReadTime(content);

  return (
    <div className={view === "split" ? "mx-auto max-w-6xl" : "mx-auto max-w-3xl"}>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-full border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-900">
            {(["write", "split", "preview"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`rounded-full px-3.5 py-1 text-xs font-medium capitalize transition ${
                  view === v
                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                    : "text-zinc-500"
                } ${v === "split" ? "hidden md:inline-block" : ""}`}
              >
                {v}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setReedOpen((v) => !v)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition ${
              reedOpen
                ? "border-violet-500 bg-violet-500/10 text-violet-700 dark:text-violet-300"
                : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Ask Reed</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={submitting || !title.trim() || !content.trim()}
            onClick={() => submitPost(false)}
            className="rounded-full border border-zinc-200 px-4 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
          >
            {mode === "create" ? "Save draft" : "Save as draft"}
          </button>
          <button
            type="button"
            disabled={submitting || !title.trim() || !content.trim()}
            onClick={() => submitPost(true)}
            className="rounded-full bg-zinc-900 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            {submitting
              ? "Analyzing..."
              : mode === "create"
              ? "Publish"
              : "Update & publish"}
          </button>
        </div>
      </div>

      {reedOpen && (
        <div className="mb-6 rounded-2xl border border-violet-500/30 bg-violet-500/5 p-5 dark:bg-violet-950/20">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-violet-700 dark:text-violet-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Reed — AI Technical Writer</span>
            </div>
            <button
              type="button"
              onClick={() => setReedOpen(false)}
              className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <textarea
            value={reedPrompt}
            onChange={(e) => setReedPrompt(e.target.value)}
            rows={4}
            placeholder="Tell Reed what to write about, paste rough notes, key formulas, or bullet points..."
            className="mb-3 w-full rounded-xl border border-zinc-200 bg-white p-3 text-xs leading-relaxed outline-none focus:border-violet-500 dark:border-zinc-800 dark:bg-zinc-950"
          />

          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-zinc-500">Style:</span>
            {(
              [
                { id: "technical", label: "Deep Technical" },
                { id: "explainer", label: "Concise Explainer" },
                { id: "tutorial", label: "Tutorial" },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setReedStyle(s.id)}
                className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${
                  reedStyle === s.id
                    ? "border-violet-600 bg-violet-600 text-white"
                    : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
                }`}
              >
                {s.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => reedFileInputRef.current?.click()}
              className="ml-auto inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-white px-3 py-1 text-[11px] text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
            >
              <ImagePlus className="h-3 w-3" />
              <span>Attach Image/GIF ({reedImages.length})</span>
            </button>
            <input
              ref={reedFileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const fd = new FormData();
                fd.append("file", file);
                const res = await fetch("/api/upload", { method: "POST", body: fd });
                if (res.ok) {
                  const data = await res.json();
                  if (data.url) setReedImages((prev) => [...prev, data.url]);
                }
                e.target.value = "";
              }}
            />
          </div>

          <input
            type="text"
            value={reedLinks}
            onChange={(e) => setReedLinks(e.target.value)}
            placeholder="Optional reference URLs (e.g. https://arxiv.org/abs/1706.03762)"
            className="mb-3 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs outline-none focus:border-violet-500 dark:border-zinc-800 dark:bg-zinc-950"
          />

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-zinc-500">
              Reed will draft the title, sections, LaTeX, code, and embed your media.
            </span>
            <button
              type="button"
              disabled={reedBusy || reedPrompt.trim().length < 10}
              onClick={runReed}
              className="inline-flex items-center gap-1.5 rounded-full bg-violet-600 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-violet-700 disabled:opacity-40"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{reedBusy ? "Writing..." : "Generate with Reed"}</span>
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="mb-5 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs leading-relaxed text-rose-700 dark:text-rose-300">
          <strong className="mb-1 block font-semibold">Topic &amp; Quality Check</strong>
          <p>{error}</p>
          {suggestedPillars.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setUserPillars(suggestedPillars);
                setError(null);
                setSuggestedPillars([]);
              }}
              className="mt-2.5 inline-flex items-center rounded-full bg-rose-700 px-3 py-1 text-[11px] font-medium text-white hover:bg-rose-800 dark:bg-rose-500 dark:hover:bg-rose-400"
            >
              Use detected tags: {suggestedPillars.join(", ")}
            </button>
          )}
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-xs text-zinc-500 dark:text-zinc-400">
          Main tags (verified by AI, or leave blank to auto-assign):
        </span>
        {PILLARS.map((pillar) => {
          const active = userPillars.includes(pillar);
          return (
            <button
              key={pillar}
              type="button"
              onClick={() => togglePillar(pillar)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                active
                  ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                  : "border-zinc-200 text-zinc-600 dark:border-zinc-800 dark:text-zinc-400"
              }`}
            >
              {pillar}
            </button>
          );
        })}
      </div>

      <div className={view === "split" ? "grid gap-6 md:grid-cols-2" : ""}>
        {view !== "preview" && (
          <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900/50">
            <div className="flex flex-wrap items-center gap-1.5 border-b border-zinc-200/80 pb-3 dark:border-zinc-800/80">
              <button
                type="button"
                onClick={() => insertAtCursor("\n## Section Heading\n")}
                className="rounded-md border border-zinc-200 px-2.5 py-1 text-[11px] text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                Heading
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor(" $x^2 + y^2 = z^2$ ")}
                className="rounded-md border border-zinc-200 px-2.5 py-1 font-mono text-[11px] text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                Inline LaTeX
              </button>
              <button
                type="button"
                onClick={() =>
                  insertAtCursor("\n$$\n\\int_{0}^{\\infty} e^{-x^2} dx = \\frac{\\sqrt{\\pi}}{2}\n$$\n")
                }
                className="rounded-md border border-zinc-200 px-2.5 py-1 font-mono text-[11px] text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                Block LaTeX
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor("\n```python\n# code here\n```\n")}
                className="rounded-md border border-zinc-200 px-2.5 py-1 font-mono text-[11px] text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                Code
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-[11px] text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                <ImagePlus className="h-3 w-3" />
                <span>{uploading ? "Uploading..." : "Image / GIF"}</span>
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor("\nhttps://example.com\n")}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-[11px] text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                <Link2 className="h-3 w-3" />
                <span>Link Card</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) await uploadImageFile(file);
                  e.target.value = "";
                }}
              />
            </div>

            <input
              type="text"
              autoComplete="off"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Article title..."
              className="w-full bg-transparent text-2xl font-semibold tracking-tight outline-none placeholder:text-zinc-400"
            />
            <textarea
              ref={textareaRef}
              autoComplete="off"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              onPaste={handlePaste}
              onDrop={handleDrop}
              rows={18}
              placeholder="Write in Markdown... Supports LaTeX ($...$, $$...$$), code blocks, drag-and-drop/paste images & GIFs, and standalone URL link cards."
              className="w-full resize-y bg-transparent font-mono text-sm leading-relaxed outline-none placeholder:text-zinc-400"
            />

            <div className="flex items-center justify-between border-t border-zinc-200/80 pt-2.5 text-[11px] text-zinc-400 dark:border-zinc-800/80">
              <span>Drag &amp; drop or paste images/GIFs directly</span>
              <span>
                {wordCount} words · {readTime} min read
              </span>
            </div>
          </div>
        )}

        {view !== "write" && (
          <div className="rounded-2xl border border-zinc-200 bg-white p-8 dark:border-zinc-800 dark:bg-zinc-900/50">
            <h1 className="mb-6 text-3xl font-bold tracking-tight">
              {title || "Untitled Article"}
            </h1>
            <MarkdownRenderer content={content || "*Nothing to preview yet.*"} />
          </div>
        )}
      </div>
    </div>
  );
}
