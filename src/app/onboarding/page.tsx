"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";

const TOPIC_OPTIONS = [
  "Artificial Intelligence",
  "Algotrading",
  "Quantitative Finance",
  "Markets & Investing",
  "Crypto & Blockchain",
  "Cybersecurity",
  "Cloud & AWS",
  "Databases & DBMS",
  "Operating Systems",
  "Data Structures & Algorithms",
  "Quantum Computing",
  "Linear Algebra",
  "Calculus & Optimization",
  "Probability & Statistics",
];

export default function OnboardingPage() {
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  const { refreshUser } = useAuth();

  const toggle = (topic: string) => {
    setSelected((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic]
    );
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ interests: selected }),
      });
      await refreshUser();
      router.push("/");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900/60">
      <h1 className="mb-1.5 text-lg font-semibold tracking-tight">
        Pick your starter interests
      </h1>
      <p className="mb-6 text-xs text-zinc-500 dark:text-zinc-400">
        Select 3 or more topics across Tech, Finance, and Math to tune your initial For You feed.
      </p>

      <div className="mb-6 flex flex-wrap gap-2">
        {TOPIC_OPTIONS.map((topic) => {
          const active = selected.includes(topic);
          return (
            <button
              key={topic}
              type="button"
              onClick={() => toggle(topic)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                active
                  ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                  : "border-zinc-200 text-zinc-600 hover:border-zinc-400 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-zinc-600"
              }`}
            >
              {topic}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => router.push("/")}
          className="text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
        >
          Skip for now
        </button>

        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="rounded-full bg-zinc-900 px-5 py-2 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          {saving ? "Saving..." : `Continue (${selected.length})`}
        </button>
      </div>
    </div>
  );
}
