import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { safeJsonParse } from "@/lib/utils";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ uid: string }> }
) {
  try {
    const { uid } = await context.params;
    const viewer = await getCurrentUser();

    const profile = await prisma.user.findUnique({
      where: { uid },
      select: {
        id: true,
        uid: true,
        name: true,
        email: true,
        image: true,
        bio: true,
        socials: true,
        interests: true,
        createdAt: true,
        _count: {
          select: { followers: true, following: true },
        },
      },
    });

    if (!profile) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const isOwner = viewer?.id === profile.id;
    let isFollowing = false;
    if (viewer && !isOwner) {
      const follow = await prisma.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId: viewer.id,
            followingId: profile.id,
          },
        },
      });
      isFollowing = Boolean(follow);
    }

    return NextResponse.json(
      {
        profile: {
          id: profile.id,
          uid: profile.uid,
          name: profile.name,
          email: isOwner ? profile.email : undefined,
          image: profile.image,
          bio: profile.bio,
          socials: safeJsonParse<Record<string, string>>(profile.socials, {}),
          interests: safeJsonParse<string[]>(profile.interests, []),
          followerCount: profile._count.followers,
          followingCount: profile._count.following,
          isOwner,
          isFollowing,
          createdAt: profile.createdAt.toISOString(),
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("GET /api/users/[uid] error:", err);
    return NextResponse.json({ error: "Failed to fetch user." }, { status: 500 });
  }
}
