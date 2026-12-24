import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { analyzePostContent, Pillar } from "@/lib/ai";
import { estimateReadTime, safeJsonParse } from "@/lib/utils";
import { checkRateLimit, verifySameOrigin } from "@/lib/security";
import {
  getCachedPostDetail,
  invalidateServerPostCaches,
  setCachedPostDetail,
} from "@/lib/server-cache";

const VALID_PILLARS = new Set<Pillar>(["Tech", "Finance", "Math"]);

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const cached = getCachedPostDetail<{
      id: string;
      title: string;
      content: string;
      tldr: string;
      pillars: string;
      tags: string;
      readTime: number;
      published: boolean;
      authorId: string;
      createdAt: Date;
      updatedAt: Date;
      author: { id: string; uid: string; name: string; image: string | null; bio: string | null; socials: string };
      interactions: { userId: string; type: string }[];
    }>(id);

    const [user, post] = await Promise.all([
      getCurrentUser(),
      cached
        ? Promise.resolve(cached)
        : prisma.post.findUnique({
            where: { id },
            include: {
              author: {
                select: { id: true, uid: true, name: true, image: true, bio: true, socials: true },
              },
              interactions: { select: { userId: true, type: true } },
            },
          }),
    ]);

    if (!post) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }

    if (post.published && !cached) {
      setCachedPostDetail(id, post);
    }

    if (!post.published && post.authorId !== user?.id) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }

    let isFollowing = false;
    if (user && user.id !== post.authorId) {
      const follow = await prisma.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId: user.id,
            followingId: post.authorId,
          },
        },
      });
      isFollowing = Boolean(follow);
    }

    return NextResponse.json({
      post: {
        id: post.id,
        title: post.title,
        content: post.content,
        tldr: safeJsonParse<string[]>(post.tldr, []),
        pillars: safeJsonParse<string[]>(post.pillars, []),
        tags: safeJsonParse<string[]>(post.tags, []),
        readTime: post.readTime,
        published: post.published,
        authorId: post.authorId,
        author: {
          ...post.author,
          socials: safeJsonParse<Record<string, string>>(post.author.socials, {}),
        },
        createdAt: post.createdAt.toISOString(),
        updatedAt: post.updatedAt.toISOString(),
        likeCount: post.interactions.filter((i) => i.type === "LIKE").length,
        saveCount: post.interactions.filter((i) => i.type === "SAVE").length,
        liked: user ? post.interactions.some((i) => i.userId === user.id && i.type === "LIKE") : false,
        saved: user ? post.interactions.some((i) => i.userId === user.id && i.type === "SAVE") : false,
        neutral: user ? post.interactions.some((i) => i.userId === user.id && i.type === "NEUTRAL") : false,
        isFollowing,
      },
    });
  } catch (err) {
    console.error("GET /api/posts/[id] error:", err);
    return NextResponse.json({ error: "Failed to fetch post." }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const rl = checkRateLimit(`patch-post:${user.id}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }

  try {
    const { id } = await context.params;
    const existing = await prisma.post.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }
    if (existing.authorId !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 200) : existing.title;
    const content = typeof body.content === "string" ? body.content.trim().slice(0, 100_000) : existing.content;
    const published = typeof body.published === "boolean" ? body.published : existing.published;
    const userPillars: Pillar[] = Array.isArray(body.userPillars)
      ? body.userPillars.filter((p: unknown): p is Pillar => VALID_PILLARS.has(p as Pillar))
      : safeJsonParse<Pillar[]>(existing.pillars, []);

    if (!title || !content) {
      return NextResponse.json({ error: "Title and content are required." }, { status: 400 });
    }

    const readTime = estimateReadTime(content);

    if (!published) {
      const updated = await prisma.post.update({
        where: { id },
        data: {
          title,
          content,
          pillars: JSON.stringify(userPillars),
          readTime,
          published: false,
        },
      });
      invalidateServerPostCaches(id);
      return NextResponse.json({ post: updated });
    }

    const analysis = await analyzePostContent(title, content, userPillars);
    if (!analysis.accepted) {
      return NextResponse.json(
        {
          error:
            analysis.reason ||
            "This article does not appear related to Technology, Finance, or Mathematics.",
          pillarScores: analysis.pillarScores,
          suggestedPillars: analysis.pillars,
        },
        { status: 422 }
      );
    }

    const updated = await prisma.post.update({
      where: { id },
      data: {
        title,
        content,
        pillars: JSON.stringify(analysis.pillars),
        tags: JSON.stringify(analysis.tags),
        tldr: JSON.stringify(analysis.tldr),
        embedding: JSON.stringify(analysis.embedding),
        readTime,
        published: true,
      },
      select: {
        id: true,
        title: true,
        published: true,
        updatedAt: true,
      },
    });

    invalidateServerPostCaches(id);
    return NextResponse.json({ post: updated });
  } catch (err) {
    console.error("PATCH /api/posts/[id] error:", err);
    return NextResponse.json({ error: "Failed to update post." }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const existing = await prisma.post.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }
    if (existing.authorId !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await prisma.post.delete({ where: { id } });
    invalidateServerPostCaches(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/posts/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete post." }, { status: 500 });
  }
}
