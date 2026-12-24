import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, verifySameOrigin } from "@/lib/security";

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "http://127.0.0.1:8000";

function fallbackSpeechSentences(title: string, content: string): string[] {
  const cleaned = content
    .replace(/```([a-zA-Z0-9_+-]*)\n[\s\S]*?```/g, (_m, lang) => `\nHere is a ${lang || "code"} snippet.\n`)
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, (_m, alt) => (alt ? `\nFigure: ${alt}.\n` : "\n"))
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/https?:\/\/([^\s/]+)\S*/g, "Reference link to $1.")
    .replace(/^#{1,6}\s+(.+)$/gm, "\nSection: $1.\n")
    .replace(/\$\$([\s\S]*?)\$\$/g, " equation. ")
    .replace(/\$([^\$]+)\$/g, " $1 ")
    .replace(/[`*_>~\\{}]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const parts = cleaned.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
  return [`${title.trim()}.`, ...parts];
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const rl = checkRateLimit(`speech:${getClientIp(req)}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const body = await req.json();
    const title = String(body.title || "").trim().slice(0, 200);
    const content = String(body.content || "").trim().slice(0, 100_000);

    if (!title || !content) {
      return NextResponse.json({ error: "Title and content are required." }, { status: 400 });
    }

    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (process.env.AI_SERVICE_SECRET) {
        headers["X-AI-Secret"] = process.env.AI_SERVICE_SECRET;
      }
      const res = await fetch(`${AI_SERVICE_URL}/speech-script`, {
        method: "POST",
        headers,
        body: JSON.stringify({ title, content }),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.sentences) && data.sentences.length > 0) {
          return NextResponse.json({ sentences: data.sentences });
        }
      }
    } catch {
      // Fall back to TypeScript preprocessor
    }

    return NextResponse.json({ sentences: fallbackSpeechSentences(title, content) });
  } catch {
    return NextResponse.json({ error: "Failed to prepare audio script." }, { status: 500 });
  }
}
