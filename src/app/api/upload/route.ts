import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { getCurrentUser } from "@/lib/auth";
import { checkRateLimit, verifySameOrigin } from "@/lib/security";
import { detectImageExtension } from "@/lib/ssrf";

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

const CONTENT_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
};

async function uploadToSupabaseStorage(
  bytes: Uint8Array,
  filename: string,
  ext: string
): Promise<string | null> {
  const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) return null;

  const bucket = process.env.SUPABASE_STORAGE_BUCKET || "uploads";
  const contentType = CONTENT_TYPES[ext] || "application/octet-stream";

  const res = await fetch(`${supabaseUrl}/storage/v1/object/${bucket}/${filename}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${serviceKey}`,
      apikey: serviceKey,
      "Content-Type": contentType,
      "x-upsert": "false",
    },
    body: Buffer.from(bytes),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Supabase Storage upload failed (${res.status}): ${errText}`);
  }

  return `${supabaseUrl}/storage/v1/object/public/${bucket}/${filename}`;
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(`upload:${user.id}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Upload rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file provided." }, { status: 400 });
    }

    if (file.size === 0 || file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "File must be between 1 byte and 5 MB." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    const ext = detectImageExtension(bytes);

    if (!ext) {
      return NextResponse.json(
        { error: "Unsupported or invalid image format. Allowed: PNG, JPEG, WebP, GIF." },
        { status: 400 }
      );
    }

    const filename = `${crypto.randomUUID()}.${ext}`;

    // Use Supabase Storage when configured (persistent across serverless/cloud deploys)
    const remoteUrl = await uploadToSupabaseStorage(bytes, filename, ext);
    if (remoteUrl) {
      return NextResponse.json({ url: remoteUrl }, { status: 201 });
    }

    // Fallback to local disk in local dev
    const uploadsDir = path.join(process.cwd(), "public", "uploads");
    await fs.mkdir(uploadsDir, { recursive: true });
    await fs.writeFile(path.join(uploadsDir, filename), bytes);

    return NextResponse.json({ url: `/uploads/${filename}` }, { status: 201 });
  } catch (err) {
    console.error("Upload error:", err);
    return NextResponse.json({ error: "Failed to upload image." }, { status: 500 });
  }
}
