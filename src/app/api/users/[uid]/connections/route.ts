import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ uid: string }> }
) {
  try {
    const { uid } = await context.params;
    const type = req.nextUrl.searchParams.get("type") === "following" ? "following" : "followers";
    const viewer = await getCurrentUser();

    const target = await prisma.user.findUnique({
      where: { uid },
      select: { id: true },
    });
    if (!target) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const rows =
      type === "followers"
        ? await prisma.follow.findMany({
            where: { followingId: target.id },
            orderBy: { createdAt: "desc" },
            include: {
              follower: {
                select: { id: true, uid: true, name: true, image: true, bio: true },
              },
            },
          })
        : await prisma.follow.findMany({
            where: { followerId: target.id },
            orderBy: { createdAt: "desc" },
            include: {
              following: {
                select: { id: true, uid: true, name: true, image: true, bio: true },
              },
            },
          });

    const people = rows.map((r) => ("follower" in r ? r.follower : r.following));

    let viewerFollowingSet = new Set<string>();
    if (viewer && people.length > 0) {
      const viewerFollows = await prisma.follow.findMany({
        where: {
          followerId: viewer.id,
          followingId: { in: people.map((p) => p.id) },
        },
        select: { followingId: true },
      });
      viewerFollowingSet = new Set(viewerFollows.map((f) => f.followingId));
    }

    return NextResponse.json(
      {
        users: people.map((p) => ({
          id: p.id,
          uid: p.uid,
          name: p.name,
          image: p.image,
          bio: p.bio,
          isSelf: viewer?.id === p.id,
          isFollowing: viewerFollowingSet.has(p.id),
        })),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("GET /api/users/[uid]/connections error:", err);
    return NextResponse.json({ error: "Failed to load connections." }, { status: 500 });
  }
}
