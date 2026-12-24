import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createSessionToken, hashPassword, setSessionCookie } from "@/lib/auth";
import { embedText } from "@/lib/ai";
import { checkRateLimit, getClientIp, sanitizeHttpUrl, sanitizeSocials, verifySameOrigin } from "@/lib/security";

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const rl = checkRateLimit(`register:${getClientIp(req)}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const body = await req.json();
    const name = String(body.name || "").trim().slice(0, 80);
    const email = String(body.email || "").trim().toLowerCase().slice(0, 160);
    const password = String(body.password || "");
    const rawUid = String(body.uid || "").trim().toLowerCase();
    const uid = rawUid.replace(/[^a-z0-9_-]/g, "").slice(0, 30);
    const image = sanitizeHttpUrl(body.image ? String(body.image) : null);
    const bio = body.bio ? String(body.bio).trim().slice(0, 300) : null;
    const socials = sanitizeSocials(body.socials);
    const interests: string[] = Array.isArray(body.interests)
      ? body.interests.slice(0, 20).map((i: unknown) => String(i).slice(0, 50))
      : [];

    if (!name || !email || !password || uid.length < 2) {
      return NextResponse.json(
        { error: "Name, UID (min 2 chars), email, and password are required." },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    if (password.length < 6 || password.length > 128) {
      return NextResponse.json(
        { error: "Password must be between 6 and 128 characters." },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findFirst({
      where: { OR: [{ email }, { uid }] },
      select: { email: true, uid: true },
    });

    if (existing) {
      return NextResponse.json(
        { error: "An account with that email or UID already exists." },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);
    const interestEmbedding =
      interests.length > 0 ? await embedText(interests.join(", ")) : [];

    const user = await prisma.user.create({
      data: {
        name,
        email,
        uid,
        passwordHash,
        image,
        bio,
        socials: JSON.stringify(socials),
        interests: JSON.stringify(interests),
        interestEmbedding: JSON.stringify(interestEmbedding),
      },
      select: {
        id: true,
        uid: true,
        name: true,
        email: true,
        image: true,
        bio: true,
        socials: true,
        interests: true,
        tokenVersion: true,
      },
    });

    const token = await createSessionToken({
      userId: user.id,
      uid: user.uid,
      email: user.email,
      tokenVersion: user.tokenVersion,
    });
    await setSessionCookie(token);

    return NextResponse.json({ user, token }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return NextResponse.json(
        { error: "An account with that email or UID already exists." },
        { status: 409 }
      );
    }
    console.error("Register error:", err);
    return NextResponse.json({ error: "Failed to register user." }, { status: 500 });
  }
}
