import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp, sanitizeHttpUrl } from "@/lib/security";
import { assertSafeExternalUrl } from "@/lib/ssrf";

interface LinkMeta {
  url: string;
  domain: string;
  title: string;
  description: string;
  image: string | null;
}

const previewCache = new Map<string, { data: LinkMeta; expiresAt: number }>();

function extractMetaTag(html: string, pattern: RegExp): string {
  const match = pattern.exec(html);
  return match?.[1]?.replace(/\s+/g, " ").trim() || "";
}

export async function GET(req: NextRequest) {
  const rl = checkRateLimit(`preview:${getClientIp(req)}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }

  const rawUrl = (req.nextUrl.searchParams.get("url") || "").trim();
  if (!rawUrl || rawUrl.length > 2048) {
    return NextResponse.json({ error: "Invalid or missing url parameter." }, { status: 400 });
  }

  if (previewCache.size > 500) {
    const now = Date.now();
    for (const [k, v] of previewCache.entries()) {
      if (now > v.expiresAt) previewCache.delete(k);
    }
  }

  const cached = previewCache.get(rawUrl);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(cached.data);
  }

  try {
    const safeUrl = await assertSafeExternalUrl(rawUrl);
    const res = await fetch(safeUrl.toString(), {
      method: "GET",
      redirect: "manual",
      headers: {
        "User-Agent": "AxiomBlogBot/1.0 (+https://localhost)",
        Accept: "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(4000),
    });

    if (!res.ok) {
      return NextResponse.json({ error: "Unable to fetch link preview." }, { status: 422 });
    }

    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("text/html")) {
      return NextResponse.json({ error: "URL is not an HTML page." }, { status: 422 });
    }

    const reader = res.body?.getReader();
    let html = "";
    if (reader) {
      const decoder = new TextDecoder();
      let total = 0;
      while (total < 262_144) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        html += decoder.decode(value, { stream: true });
        if (html.includes("</head>")) break;
      }
      reader.cancel().catch(() => {});
    }

    const ogTitle =
      extractMetaTag(html, /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
      extractMetaTag(html, /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i) ||
      extractMetaTag(html, /<title[^>]*>([^<]+)<\/title>/i) ||
      safeUrl.hostname;

    const ogDesc =
      extractMetaTag(html, /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i) ||
      extractMetaTag(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);

    const rawImage =
      extractMetaTag(html, /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
      extractMetaTag(html, /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);

    const data: LinkMeta = {
      url: safeUrl.toString(),
      domain: safeUrl.hostname.replace(/^www\./, ""),
      title: ogTitle.replace(/[\x00-\x1f\x7f]/g, "").slice(0, 140),
      description: ogDesc.replace(/[\x00-\x1f\x7f]/g, "").slice(0, 220),
      image: sanitizeHttpUrl(rawImage),
    };

    previewCache.set(rawUrl, { data, expiresAt: Date.now() + 5 * 60_000 });
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: "Link preview unavailable." }, { status: 422 });
  }
}
