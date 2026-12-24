import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { checkRateLimit, verifySameOrigin } from "@/lib/security";
import { invalidateServerPostCaches } from "@/lib/server-cache";

const VALID_TYPES = new Set(["LIKE", "SAVE", "NEUTRAL"]);

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const rl = checkRateLimit(`interact:${user.id}`, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }

  try {
    const body = await req.json();
    const postId = String(body.postId || "").slice(0, 64);
    const type = String(body.type || "").toUpperCase();

    if (!postId || !VALID_TYPES.has(type)) {
      return NextResponse.json({ error: "Invalid postId or interaction type." }, { status: 400 });
    }

    const post = await prisma.post.findUnique({
      where: { id: postId },
      select: { id: true, published: true },
    });
    if (!post || !post.published) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }

    // Atomic race-safe toggle
    const active = await prisma.$transaction(async (tx) => {
      const deleted = await tx.interaction.deleteMany({
        where: { userId: user.id, postId, type },
      });
      if (deleted.count > 0) {
        return false;
      }
      try {
        await tx.interaction.create({
          data: { userId: user.id, postId, type },
        });
        return true;
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
          return true;
        }
        throw e;
      }
    });

    const count = await prisma.interaction.count({
      where: { postId, type },
    });

    invalidateServerPostCaches(postId);

    return NextResponse.json({ active, count, type });
  } catch (err) {
    console.error("POST /api/interactions error:", err);
    return NextResponse.json({ error: "Failed to toggle interaction." }, { status: 500 });
  }
}
