import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { analyzePostContent, embedText, Pillar } from "@/lib/ai";
import { cosineSimilarity, rankFeedPosts, UserSignals } from "@/lib/recommender";
import { estimateReadTime, safeJsonParse } from "@/lib/utils";
import { checkRateLimit, getClientIp, verifySameOrigin } from "@/lib/security";
import {
  getCachedPublishedFeed,
  invalidateServerPostCaches,
  setCachedPublishedFeed,
} from "@/lib/server-cache";

const SEARCH_EXPANSIONS: Record<string, string> = {
  llm: "large language model transformer attention",
  llms: "large language models transformers attention",
  ai: "artificial intelligence machine learning neural network",
  ml: "machine learning neural network",
  hft: "high frequency trading low latency order book",
  "high frequency": "high frequency trading low latency order book",
  dbms: "database management system sql b-tree",
  dsa: "data structures and algorithms",
  quant: "quantitative finance algorithmic trading portfolio",
  crypto: "cryptocurrency blockchain cryptography",
};

function expandSearchQuery(q: string): string {
  const lower = q.trim().toLowerCase();
  if (SEARCH_EXPANSIONS[lower]) {
    return `${q} ${SEARCH_EXPANSIONS[lower]}`;
  }
  return q;
}

const VALID_PILLARS = new Set<Pillar>(["Tech", "Finance", "Math"]);

interface CachedPostRow {
  id: string;
  title: string;
  content: string;
  tldr: string;
  pillars: string;
  tags: string;
  embedding: string;
  readTime: number;
  published: boolean;
  authorId: string;
  createdAt: Date;
  updatedAt: Date;
  author: { id: string; uid: string; name: string; image: string | null };
  interactions: { userId: string; type: string }[];
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const tab = searchParams.get("tab") || "for-you";
    const pillar = searchParams.get("pillar") || "All";
    const q = (searchParams.get("q") || "").trim().toLowerCase().slice(0, 200);
    const authorUid = searchParams.get("authorUid") || "";
    const savedOnly = searchParams.get("saved") === "true";
    const draftsOnly = searchParams.get("drafts") === "true";
    const offset = Math.max(0, Number.parseInt(searchParams.get("offset") || "0", 10) || 0);
    const limit = Math.min(30, Math.max(1, Number.parseInt(searchParams.get("limit") || "10", 10) || 10));

    if (draftsOnly) {
      const user = await getCurrentUser();
      if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      const drafts = await prisma.post.findMany({
        where: { authorId: user.id, published: false },
        orderBy: { updatedAt: "desc" },
        include: {
          author: { select: { id: true, uid: true, name: true, image: true } },
          interactions: { select: { userId: true, type: true } },
        },
      });
      return NextResponse.json({
        posts: drafts.map((p) => formatPost(p, user.id)),
      });
    }

    const needsEmbeddings = Boolean(q) || (tab === "for-you" && !savedOnly && !authorUid);

    const whereClause: Record<string, unknown> = { published: true };
    if (authorUid) {
      whereClause.author = { uid: authorUid };
    }

    const cachedFeed = !authorUid ? getCachedPublishedFeed<CachedPostRow[]>() : null;

    const [user, rawPosts] = await Promise.all([
      getCurrentUser(),
      cachedFeed
        ? Promise.resolve(cachedFeed)
        : prisma.post.findMany({
            where: whereClause,
            orderBy: { createdAt: "desc" },
            take: authorUid ? offset + limit + 1 : 100,
            select: {
              id: true,
              title: true,
              content: true,
              tldr: true,
              pillars: true,
              tags: true,
              embedding: true,
              readTime: true,
              published: true,
              authorId: true,
              createdAt: true,
              updatedAt: true,
              author: { select: { id: true, uid: true, name: true, image: true } },
              interactions: { select: { userId: true, type: true } },
            },
          }),
    ]);

    if (!authorUid && !cachedFeed) {
      setCachedPublishedFeed(rawPosts);
    }

    let filtered = rawPosts;

    if (savedOnly) {
      if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      filtered = filtered.filter((p) =>
        p.interactions.some((i) => i.userId === user.id && i.type === "SAVE")
      );
    }

    if (pillar !== "All") {
      filtered = filtered.filter((p) =>
        safeJsonParse<string[]>(p.pillars, []).includes(pillar)
      );
    }

    if (q) {
      const searchRl = checkRateLimit(`search:${getClientIp(req)}`, 30, 60_000);
      if (!searchRl.allowed) {
        return NextResponse.json(
          { error: "Search rate limit exceeded. Please slow down." },
          { status: 429, headers: { "Retry-After": String(searchRl.retryAfterSec) } }
        );
      }

      // Hide NEUTRAL posts for logged-in user during search too
      if (user) {
        filtered = filtered.filter(
          (p) => !p.interactions.some((i) => i.userId === user.id && i.type === "NEUTRAL")
        );
      }

      const directMatches = filtered.filter((p) => {
        const tags = safeJsonParse<string[]>(p.tags, []).join(" ").toLowerCase();
        const pillars = safeJsonParse<string[]>(p.pillars, []).join(" ").toLowerCase();
        return (
          p.title.toLowerCase().includes(q) ||
          p.content.toLowerCase().includes(q) ||
          tags.includes(q) ||
          pillars.includes(q) ||
          p.author.name.toLowerCase().includes(q) ||
          p.author.uid.toLowerCase().includes(q)
        );
      });

      const directIds = new Set(directMatches.map((p) => p.id));
      const queryVec = await embedText(expandSearchQuery(q));
      const semanticMatches =
        queryVec.length > 0
          ? filtered
              .filter((p) => !directIds.has(p.id))
              .map((p) => ({
                post: p,
                sim: cosineSimilarity(queryVec, safeJsonParse<number[]>(p.embedding, [])),
              }))
              .filter((item) => item.sim >= 0.14)
              .sort((a, b) => b.sim - a.sim)
              .slice(0, 5)
          : [];

      return NextResponse.json({
        posts: directMatches.slice(offset, offset + limit).map((p) => formatPost(p, user?.id)),
        similarPosts: offset === 0
          ? semanticMatches.map((item) => ({
              ...formatPost(item.post, user?.id),
              similarity: Math.round(item.sim * 100),
            }))
          : [],
        hasMore: offset + limit < directMatches.length,
      });
    }

    if (tab === "following") {
      if (!user) {
        return NextResponse.json({ posts: [] });
      }
      const follows = await prisma.follow.findMany({
        where: { followerId: user.id },
        select: { followingId: true },
      });
      const followingIds = new Set(follows.map((f) => f.followingId));
      filtered = filtered.filter((p) => followingIds.has(p.authorId));
    }

    if (tab === "for-you" && !savedOnly && !authorUid) {
      const signals = await buildUserSignals(user);
      const rankable = filtered.map((p) => ({
        raw: p,
        id: p.id,
        authorId: p.authorId,
        pillars: safeJsonParse<string[]>(p.pillars, []),
        tags: safeJsonParse<string[]>(p.tags, []),
        embedding: safeJsonParse<number[]>(p.embedding, []),
        likeCount: p.interactions.filter((i) => i.type === "LIKE").length,
        saveCount: p.interactions.filter((i) => i.type === "SAVE").length,
        createdAt: p.createdAt,
      }));
      const ranked = rankFeedPosts(rankable, signals);
      const paged = ranked.slice(offset, offset + limit);
      return NextResponse.json({
        posts: paged.map((r) => formatPost(r.raw, user?.id)),
        hasMore: offset + paged.length < ranked.length,
      });
    }

    // Even in Latest/Following, hide posts explicitly marked NEUTRAL by the current user
    if (user && !savedOnly && !authorUid) {
      filtered = filtered.filter(
        (p) => !p.interactions.some((i) => i.userId === user.id && i.type === "NEUTRAL")
      );
    }

    const paged = filtered.slice(offset, offset + limit);
    return NextResponse.json({
      posts: paged.map((p) => formatPost(p, user?.id)),
      hasMore: offset + paged.length < filtered.length,
    });
  } catch (err) {
    console.error("GET /api/posts error:", err);
    return NextResponse.json({ error: "Failed to load posts." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(`post:${user.id}`, 12, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait before publishing again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const body = await req.json();
    const title = String(body.title || "").trim().slice(0, 200);
    const content = String(body.content || "").trim().slice(0, 100_000);
    const published = body.published !== false;
    const userPillars: Pillar[] = Array.isArray(body.userPillars)
      ? body.userPillars.filter((p: unknown): p is Pillar => VALID_PILLARS.has(p as Pillar))
      : [];

    if (!title || !content) {
      return NextResponse.json(
        { error: "Title and content are required." },
        { status: 400 }
      );
    }

    const readTime = estimateReadTime(content);

    if (!published) {
      const draft = await prisma.post.create({
        data: {
          title,
          content,
          pillars: JSON.stringify(userPillars),
          tags: JSON.stringify([]),
          tldr: JSON.stringify([]),
          embedding: JSON.stringify([]),
          readTime,
          published: false,
          authorId: user.id,
        },
        include: {
          author: { select: { id: true, uid: true, name: true, image: true } },
          interactions: { select: { userId: true, type: true } },
        },
      });
      return NextResponse.json({ post: formatPost(draft, user.id) }, { status: 201 });
    }

    // Run AI content classifier + tagger + embedder
    const analysis = await analyzePostContent(title, content, userPillars);
    if (!analysis.accepted) {
      return NextResponse.json(
        {
          error:
            analysis.reason ||
            "This article does not appear related to Technology, Finance, or Mathematics.",
          pillarScores: analysis.pillarScores,
          suggestedPillars: analysis.pillars,
          source: analysis.source,
        },
        { status: 422 }
      );
    }

    const post = await prisma.post.create({
      data: {
        title,
        content,
        pillars: JSON.stringify(analysis.pillars),
        tags: JSON.stringify(analysis.tags),
        tldr: JSON.stringify(analysis.tldr),
        embedding: JSON.stringify(analysis.embedding),
        readTime,
        published: true,
        authorId: user.id,
      },
      include: {
        author: { select: { id: true, uid: true, name: true, image: true } },
        interactions: { select: { userId: true, type: true } },
      },
    });

    invalidateServerPostCaches(post.id);

    return NextResponse.json(
      { post: formatPost(post, user.id), source: analysis.source },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/posts error:", err);
    return NextResponse.json({ error: "Failed to create post." }, { status: 500 });
  }
}

async function buildUserSignals(user: Awaited<ReturnType<typeof getCurrentUser>>): Promise<UserSignals> {
  if (!user) {
    return {
      interests: [],
      interestEmbedding: [],
      followingIds: new Set(),
      likedEmbeddings: [],
      savedEmbeddings: [],
      neutralEmbeddings: [],
      neutralPostIds: new Set(),
      likedTags: new Set(),
    };
  }

  const [follows, interactions] = await Promise.all([
    prisma.follow.findMany({
      where: { followerId: user.id },
      select: { followingId: true },
    }),
    prisma.interaction.findMany({
      where: { userId: user.id },
      include: {
        post: { select: { id: true, embedding: true, tags: true, pillars: true } },
      },
    }),
  ]);

  const likedEmbeddings: number[][] = [];
  const savedEmbeddings: number[][] = [];
  const neutralEmbeddings: number[][] = [];
  const neutralPostIds = new Set<string>();
  const likedTags = new Set<string>();

  for (const item of interactions) {
    const emb = safeJsonParse<number[]>(item.post.embedding, []);
    if (item.type === "LIKE") {
      if (emb.length) likedEmbeddings.push(emb);
      for (const t of [
        ...safeJsonParse<string[]>(item.post.tags, []),
        ...safeJsonParse<string[]>(item.post.pillars, []),
      ]) {
        likedTags.add(t.toLowerCase());
      }
    } else if (item.type === "SAVE") {
      if (emb.length) savedEmbeddings.push(emb);
    } else if (item.type === "NEUTRAL") {
      neutralPostIds.add(item.post.id);
      if (emb.length) neutralEmbeddings.push(emb);
    }
  }

  return {
    userId: user.id,
    interests: safeJsonParse<string[]>(user.interests, []),
    interestEmbedding: safeJsonParse<number[]>(user.interestEmbedding, []),
    followingIds: new Set(follows.map((f) => f.followingId)),
    likedEmbeddings,
    savedEmbeddings,
    neutralEmbeddings,
    neutralPostIds,
    likedTags,
  };
}

function formatPost(
  p: {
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
    author: { id: string; uid: string; name: string; image: string | null };
    interactions: { userId: string; type: string }[];
  },
  viewerId?: string
) {
  return {
    id: p.id,
    title: p.title,
    content: p.content,
    tldr: safeJsonParse<string[]>(p.tldr, []),
    pillars: safeJsonParse<string[]>(p.pillars, []),
    tags: safeJsonParse<string[]>(p.tags, []),
    readTime: p.readTime,
    published: p.published,
    authorId: p.authorId,
    author: p.author,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    likeCount: p.interactions.filter((i) => i.type === "LIKE").length,
    saveCount: p.interactions.filter((i) => i.type === "SAVE").length,
    liked: viewerId ? p.interactions.some((i) => i.userId === viewerId && i.type === "LIKE") : false,
    saved: viewerId ? p.interactions.some((i) => i.userId === viewerId && i.type === "SAVE") : false,
    neutral: viewerId ? p.interactions.some((i) => i.userId === viewerId && i.type === "NEUTRAL") : false,
  };
}
