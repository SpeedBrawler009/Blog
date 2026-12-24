import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { embedText } from "@/lib/ai";
import { sanitizeHttpUrl, sanitizeSocials, verifySameOrigin } from "@/lib/security";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ user: null }, { status: 200, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({ user }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const data: Record<string, unknown> = {};

    if (typeof body.name === "string" && body.name.trim()) {
      data.name = body.name.trim().slice(0, 80);
    }
    if (body.image !== undefined) {
      data.image = sanitizeHttpUrl(body.image ? String(body.image) : null);
    }
    if (body.bio !== undefined) {
      data.bio = body.bio ? String(body.bio).trim().slice(0, 300) : null;
    }
    if (body.socials && typeof body.socials === "object") {
      data.socials = JSON.stringify(sanitizeSocials(body.socials));
    }
    if (Array.isArray(body.interests)) {
      const cleanedInterests = body.interests.slice(0, 20).map((i: unknown) => String(i).slice(0, 50));
      data.interests = JSON.stringify(cleanedInterests);
      const vec = cleanedInterests.length > 0 ? await embedText(cleanedInterests.join(", ")) : [];
      data.interestEmbedding = JSON.stringify(vec);
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data,
      select: {
        id: true,
        uid: true,
        name: true,
        email: true,
        image: true,
        bio: true,
        socials: true,
        interests: true,
      },
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    console.error("Update profile error:", err);
    return NextResponse.json({ error: "Failed to update profile." }, { status: 500 });
  }
}
