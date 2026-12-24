import { describe, expect, it } from "vitest";
import { cosineSimilarity, rankFeedPosts, UserSignals } from "../recommender";

describe("recommender", () => {
  it("computes cosine similarity accurately", () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBeCloseTo(1, 5);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0, 5);
    expect(cosineSimilarity([], [])).toBe(0);
  });

  it("filters out posts marked NEUTRAL and ranks matching embeddings higher", () => {
    const now = new Date("2026-12-23T12:00:00Z");
    const signals: UserSignals = {
      userId: "u1",
      interests: ["Algotrading", "Math"],
      interestEmbedding: [1, 0, 0],
      followingIds: new Set(["author-fav"]),
      likedEmbeddings: [[1, 0, 0]],
      savedEmbeddings: [],
      neutralEmbeddings: [],
      neutralPostIds: new Set(["p-neutral"]),
      likedTags: new Set(["algotrading"]),
    };

    const posts = [
      {
        id: "p-neutral",
        authorId: "author-1",
        pillars: ["Tech"],
        tags: ["Cloud"],
        embedding: [1, 0, 0],
        likeCount: 100,
        saveCount: 50,
        createdAt: now,
      },
      {
        id: "p-unrelated",
        authorId: "author-2",
        pillars: ["Tech"],
        tags: ["CSS"],
        embedding: [0, 1, 0],
        likeCount: 1,
        saveCount: 0,
        createdAt: now,
      },
      {
        id: "p-match",
        authorId: "author-fav",
        pillars: ["Finance", "Math"],
        tags: ["Algotrading"],
        embedding: [0.95, 0.05, 0],
        likeCount: 5,
        saveCount: 2,
        createdAt: now,
      },
    ];

    const ranked = rankFeedPosts(posts, signals, now);
    expect(ranked.map((p) => p.id)).toEqual(["p-match", "p-unrelated"]);
  });
});
