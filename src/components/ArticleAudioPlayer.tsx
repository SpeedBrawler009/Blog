"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Headphones, Pause, Play, SkipBack, SkipForward, Square } from "lucide-react";

const SPEEDS = [0.9, 1.0, 1.15, 1.35, 1.5] as const;

function pickBestVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const en = voices.filter((v) => v.lang.toLowerCase().startsWith("en"));
  const pool = en.length > 0 ? en : voices;
  const preferred = pool.find((v) =>
    /natural|neural|aria|guy|jenny|google us english|samantha/i.test(v.name)
  );
  return preferred || pool[0] || null;
}

export function ArticleAudioPlayer({
  title,
  content,
}: {
  title: string;
  content: string;
}) {
  const [supported, setSupported] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceName, setSelectedVoiceName] = useState<string>("");
  const [sentences, setSentences] = useState<string[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [status, setStatus] = useState<"idle" | "loading" | "playing" | "paused">("idle");
  const [rate, setRate] = useState<number>(1.0);

  const sentencesRef = useRef<string[]>([]);
  const rateRef = useRef<number>(1.0);
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const cancelledRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    setSupported(true);

    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      if (list.length > 0) {
        setVoices(list);
        const best = pickBestVoice(list);
        if (best) {
          setSelectedVoiceName((prev) => prev || best.name);
          if (!voiceRef.current) voiceRef.current = best;
        }
      }
    };

    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;

    return () => {
      cancelledRef.current = true;
      window.speechSynthesis.cancel();
    };
  }, []);

  useEffect(() => {
    rateRef.current = rate;
  }, [rate]);

  useEffect(() => {
    const match = voices.find((v) => v.name === selectedVoiceName);
    if (match) voiceRef.current = match;
  }, [selectedVoiceName, voices]);

  const speakFrom = useCallback((idx: number, list: string[]) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (idx >= list.length) {
      setStatus("idle");
      setCurrentIdx(0);
      return;
    }

    cancelledRef.current = false;
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(list[idx]);
    utterance.rate = rateRef.current;
    utterance.pitch = 1.0;
    if (voiceRef.current) utterance.voice = voiceRef.current;

    utterance.onend = () => {
      if (cancelledRef.current) return;
      const next = idx + 1;
      setCurrentIdx(next);
      if (next < list.length) {
        speakFrom(next, list);
      } else {
        setStatus("idle");
        setCurrentIdx(0);
      }
    };

    utterance.onerror = () => {
      if (!cancelledRef.current) {
        setStatus("idle");
      }
    };

    setCurrentIdx(idx);
    setStatus("playing");
    window.speechSynthesis.speak(utterance);
  }, []);

  const startListening = async () => {
    if (status === "paused") {
      window.speechSynthesis.resume();
      setStatus("playing");
      return;
    }

    if (sentencesRef.current.length > 0) {
      speakFrom(currentIdx, sentencesRef.current);
      return;
    }

    setStatus("loading");
    try {
      const res = await fetch("/api/speech-script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, content }),
      });
      const data = await res.json();
      const list: string[] = Array.isArray(data.sentences) ? data.sentences : [title];
      sentencesRef.current = list;
      setSentences(list);
      speakFrom(0, list);
    } catch {
      setStatus("idle");
    }
  };

  const pauseListening = () => {
    window.speechSynthesis.pause();
    setStatus("paused");
  };

  const stopListening = () => {
    cancelledRef.current = true;
    window.speechSynthesis.cancel();
    setStatus("idle");
    setCurrentIdx(0);
  };

  const jumpTo = (delta: number) => {
    const list = sentencesRef.current;
    if (!list.length) return;
    const next = Math.max(0, Math.min(list.length - 1, currentIdx + delta));
    speakFrom(next, list);
  };

  if (!supported) return null;

  const progressPct =
    sentences.length > 0 ? Math.round(((currentIdx + 1) / sentences.length) * 100) : 0;

  return (
    <div className="mb-6 rounded-2xl border border-zinc-200/80 bg-white/80 p-3.5 dark:border-zinc-800/80 dark:bg-zinc-900/50">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {status === "playing" ? (
            <button
              type="button"
              onClick={pauseListening}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-zinc-900 px-3.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
            >
              <Pause className="h-3.5 w-3.5" />
              <span>Pause</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={status === "loading"}
              onClick={startListening}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-zinc-900 px-3.5 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              {status === "paused" ? (
                <Play className="h-3.5 w-3.5" />
              ) : (
                <Headphones className="h-3.5 w-3.5" />
              )}
              <span>
                {status === "loading"
                  ? "Preparing..."
                  : status === "paused"
                  ? "Resume"
                  : "Listen"}
              </span>
            </button>
          )}

          {(status === "playing" || status === "paused") && (
            <>
              <button
                type="button"
                onClick={() => jumpTo(-1)}
                title="Previous sentence"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                <SkipBack className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => jumpTo(1)}
                title="Next sentence"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                <SkipForward className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={stopListening}
                title="Stop"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                <Square className="h-3 w-3" />
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const nextSpeed = SPEEDS[(SPEEDS.indexOf(rate as (typeof SPEEDS)[number]) + 1) % SPEEDS.length];
              setRate(nextSpeed);
              rateRef.current = nextSpeed;
              if (status === "playing") speakFrom(currentIdx, sentencesRef.current);
            }}
            className="rounded-full border border-zinc-200 px-2.5 py-1 font-mono text-[11px] text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            {rate}x
          </button>

          {voices.length > 0 && (
            <select
              aria-label="Select voice"
              value={selectedVoiceName}
              onChange={(e) => {
                setSelectedVoiceName(e.target.value);
                const match = voices.find((v) => v.name === e.target.value);
                if (match) voiceRef.current = match;
                if (status === "playing") speakFrom(currentIdx, sentencesRef.current);
              }}
              className="max-w-[160px] truncate rounded-full border border-zinc-200 bg-transparent px-2.5 py-1 text-[11px] text-zinc-600 outline-none dark:border-zinc-800 dark:text-zinc-400"
            >
              {voices
                .filter((v) => v.lang.toLowerCase().startsWith("en"))
                .slice(0, 12)
                .map((v) => (
                  <option key={v.name} value={v.name} className="bg-white dark:bg-zinc-900">
                    {v.name}
                  </option>
                ))}
            </select>
          )}
        </div>
      </div>

      {(status === "playing" || status === "paused") && sentences[currentIdx] && (
        <div className="mt-3 space-y-1.5 border-t border-zinc-200/70 pt-2.5 dark:border-zinc-800/70">
          <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
            <div
              className="h-full bg-zinc-900 transition-all dark:bg-zinc-100"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <p className="line-clamp-2 text-xs text-zinc-600 dark:text-zinc-400">
            {sentences[currentIdx]}
          </p>
        </div>
      )}
    </div>
  );
}
