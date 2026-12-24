import { NextRequest } from "next/server";

const rateStore = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  if (rateStore.size > 2000) {
    for (const [k, v] of rateStore.entries()) {
      if (now > v.resetAt) rateStore.delete(k);
    }
  }

  const entry = rateStore.get(key);
  if (!entry || now > entry.resetAt) {
    rateStore.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }

  if (entry.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((entry.resetAt - now) / 1000),
    };
  }

  entry.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

export function getClientIp(req: NextRequest): string {
  if (process.env.TRUST_PROXY === "true") {
    const xff = req.headers.get("x-forwarded-for");
    if (xff) {
      return xff.split(",")[0].trim();
    }
    const realIp = req.headers.get("x-real-ip");
    if (realIp) return realIp.trim();
  }
  return req.headers.get("x-real-ip")?.trim() || "127.0.0.1";
}

export function verifySameOrigin(req: NextRequest): boolean {
  // Mobile/API clients authenticating with explicit Bearer token are not vulnerable to cookie CSRF
  const authHeader = req.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) return true;

  const host = req.headers.get("host");
  if (!host) return false;

  const origin = req.headers.get("origin");
  if (origin) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }

  const referer = req.headers.get("referer");
  if (referer) {
    try {
      return new URL(referer).host === host;
    } catch {
      return false;
    }
  }

  return process.env.NODE_ENV !== "production";
}

export function sanitizeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeSocials(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object") return {};
  const allowedKeys = ["github", "twitter", "linkedin", "website"] as const;
  const input = raw as Record<string, unknown>;
  const out: Record<string, string> = {};

  for (const key of allowedKeys) {
    const val = input[key];
    if (typeof val === "string") {
      const cleaned = val.trim().slice(0, 120);
      if (cleaned) {
        out[key] = cleaned;
      }
    }
  }
  return out;
}
