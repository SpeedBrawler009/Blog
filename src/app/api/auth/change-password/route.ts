import { NextRequest, NextResponse } from "next/server";
import {
  createSessionToken,
  getCurrentUser,
  hashPassword,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, verifySameOrigin } from "@/lib/security";

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const sessionUser = await getCurrentUser();
  if (!sessionUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(`chpwd:${sessionUser.id}`, 5, 300_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many password change attempts. Please wait." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const body = await req.json();
    const currentPassword = String(body.currentPassword || "").slice(0, 128);
    const newPassword = String(body.newPassword || "").slice(0, 128);

    if (!currentPassword || newPassword.length < 6 || newPassword.length > 128) {
      return NextResponse.json(
        { error: "Current password and a new password (6–128 chars) are required." },
        { status: 400 }
      );
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: sessionUser.id },
      select: { id: true, uid: true, email: true, passwordHash: true },
    });
    if (!dbUser || !(await verifyPassword(currentPassword, dbUser.passwordHash))) {
      return NextResponse.json(
        { error: "Current password is incorrect." },
        { status: 401 }
      );
    }

    const newHash = await hashPassword(newPassword);
    const updated = await prisma.user.update({
      where: { id: dbUser.id },
      data: {
        passwordHash: newHash,
        tokenVersion: { increment: 1 },
      },
      select: { tokenVersion: true },
    });

    // Issue fresh cookie for current session while invalidating all other sessions
    const freshToken = await createSessionToken({
      userId: dbUser.id,
      uid: dbUser.uid,
      email: dbUser.email,
      tokenVersion: updated.tokenVersion,
    });
    await setSessionCookie(freshToken);

    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Failed to change password." }, { status: 500 });
  }
}
