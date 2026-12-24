import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { checkRateLimit, verifySameOrigin } from "@/lib/security";

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const rl = checkRateLimit(`follow:${user.id}`, 40, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }

  try {
    const body = await req.json();
    const targetUserId = String(body.targetUserId || "").slice(0, 64);

    if (!targetUserId || targetUserId === user.id) {
      return NextResponse.json({ error: "Invalid target user." }, { status: 400 });
    }

    const target = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true },
    });
    if (!target) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    // Atomic race-safe toggle
    const following = await prisma.$transaction(async (tx) => {
      const deleted = await tx.follow.deleteMany({
        where: { followerId: user.id, followingId: targetUserId },
      });
      if (deleted.count > 0) {
        return false;
      }
      try {
        await tx.follow.create({
          data: { followerId: user.id, followingId: targetUserId },
        });
        return true;
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
          return true;
        }
        throw e;
      }
    });

    const followerCount = await prisma.follow.count({
      where: { followingId: targetUserId },
    });

    return NextResponse.json({ following, followerCount });
  } catch (err) {
    console.error("POST /api/follow error:", err);
    return NextResponse.json({ error: "Failed to toggle follow." }, { status: 500 });
  }
}
