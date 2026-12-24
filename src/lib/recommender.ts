export interface RankablePost {
  id: string;
  authorId: string;
  pillars: string[];
  tags: string[];
  embedding: number[];
  likeCount: number;
  saveCount: number;
  createdAt: Date;
}

export interface UserSignals {
  userId?: string;
  interests: string[];
  interestEmbedding: number[];
  followingIds: Set<string>;
  likedEmbeddings: number[][];
  savedEmbeddings: number[][];
  neutralEmbeddings: number[][];
  neutralPostIds: Set<string>;
  likedTags: Set<string>;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export function buildUserPreferenceVector(signals: UserSignals): number[] {
  const weighted: { vec: number[]; weight: number }[] = [];

  if (signals.interestEmbedding.length > 0) {
    weighted.push({ vec: signals.interestEmbedding, weight: 0.8 });
  }
  for (const vec of signals.likedEmbeddings) {
    if (vec.length > 0) weighted.push({ vec, weight: 1.0 });
  }
  for (const vec of signals.savedEmbeddings) {
    if (vec.length > 0) weighted.push({ vec, weight: 1.5 });
  }
  for (const vec of signals.neutralEmbeddings) {
    if (vec.length > 0) weighted.push({ vec, weight: -0.9 });
  }

  if (weighted.length === 0) return [];

  const dim = weighted[0].vec.length;
  const sum = new Array<number>(dim).fill(0);

  for (const item of weighted) {
    if (item.vec.length !== dim) continue;
    for (let i = 0; i < dim; i++) {
      sum[i] += item.vec[i] * item.weight;
    }
  }

  const norm = Math.sqrt(sum.reduce((acc, v) => acc + v * v, 0));
  if (norm === 0) return [];
  return sum.map((v) => v / norm);
}

export function scorePostForUser(
  post: RankablePost,
  signals: UserSignals,
  userVec: number[],
  now: Date = new Date()
): number {
  // 1. Semantic similarity via embeddings
  const sim = userVec.length > 0 && post.embedding.length > 0
    ? Math.max(0, cosineSimilarity(userVec, post.embedding))
    : 0;

  // 2. Topic / tag / author affinity
  let affinity = 0;
  if (signals.followingIds.has(post.authorId)) {
    affinity += 0.5;
  }
  const lowerInterests = new Set(signals.interests.map((i) => i.toLowerCase()));
  const topicMatches = [...post.pillars, ...post.tags].filter(
    (t) => lowerInterests.has(t.toLowerCase()) || signals.likedTags.has(t.toLowerCase())
  ).length;
  affinity += Math.min(0.5, topicMatches * 0.18);

  // 3. Recency + engagement decay
  const ageHours = Math.max(0, (now.getTime() - post.createdAt.getTime()) / (1000 * 60 * 60));
  const engagement = post.likeCount * 1 + post.saveCount * 1.5;
  const recencyScore = (1 + Math.log1p(engagement)) / Math.pow(1 + ageHours / 24, 1.2);

  return 0.55 * sim + 0.25 * affinity + 0.20 * Math.min(1, recencyScore);
}

export function rankFeedPosts<T extends RankablePost>(
  posts: T[],
  signals: UserSignals,
  now: Date = new Date()
): T[] {
  const userVec = buildUserPreferenceVector(signals);

  return posts
    .filter((post) => !signals.neutralPostIds.has(post.id))
    .map((post) => ({
      post,
      score: scorePostForUser(post, signals, userVec, now),
    }))
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.post);
}
