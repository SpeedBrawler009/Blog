export type Pillar = "Tech" | "Finance" | "Math";

export interface AnalyzeResult {
  accepted: boolean;
  pillars: Pillar[];
  pillarScores: Record<string, number>;
  tags: string[];
  tldr: string[];
  embedding: number[];
  reason: string | null;
  source: "transformer" | "fallback";
}

const LOCAL_AI_URL = "http://127.0.0.1:8000";
const PRIMARY_AI_URL = (process.env.AI_SERVICE_URL || LOCAL_AI_URL).replace(/\/+$/, "");

function getAiCandidates(): string[] {
  return PRIMARY_AI_URL === LOCAL_AI_URL
    ? [LOCAL_AI_URL]
    : [PRIMARY_AI_URL, LOCAL_AI_URL];
}

function getAiHeaders(): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (process.env.AI_SERVICE_SECRET) {
    headers["X-AI-Secret"] = process.env.AI_SERVICE_SECRET;
  }
  return headers;
}

const PROFANITY_OR_SPAM = new Set([
  "shit", "shits", "fuck", "fucking", "bitch", "asshole", "damn", "crap",
  "asdf", "qwerty", "lorem", "ipsum", "blah", "wow123", "test123",
]);

const PILLAR_KEYWORDS: Record<Pillar, string[]> = {
  Tech: [
    "software", "algorithm", "database", "dbms", "sql", "nosql", "aws", "cloud",
    "docker", "kubernetes", "cybersecurity", "encryption", "operating system", "kernel",
    "linux", "cpu", "memory", "network", "api", "react", "typescript", "python",
    "rust", "compiler", "distributed", "quantum computing", "qubit", "neural network",
    "transformer", "llm", "machine learning", "ai", "dsa", "binary tree", "graph",
    "hash", "microservice", "server", "git", "code", "programming", "latency",
  ],
  Finance: [
    "finance", "stock", "market", "trading", "algotrading", "quant", "portfolio",
    "option", "derivative", "futures", "bond", "yield", "interest rate", "inflation",
    "fed", "valuation", "dcf", "equity", "crypto", "bitcoin", "ethereum", "defi",
    "blockchain", "liquidity", "volatility", "sharpe", "arbitrage", "hedge", "etf",
    "balance sheet", "revenue", "ebitda", "capital", "risk", "alpha", "beta", "asset",
  ],
  Math: [
    "mathematics", "math", "theorem", "proof", "calculus", "integral", "derivative",
    "gradient", "matrix", "linear algebra", "eigenvalue", "eigenvector", "probability",
    "stochastic", "bayesian", "distribution", "variance", "expectation", "topology",
    "number theory", "prime", "modulo", "combinatorics", "optimization", "convex",
    "differential equation", "fourier", "laplace", "markov", "entropy", "equation",
  ],
};

function fallbackAnalyze(
  title: string,
  content: string,
  userPillars?: string[]
): AnalyzeResult {
  const titleWords = title.toLowerCase().match(/[a-z0-9]+/g) || [];
  const alphaChars = (title.match(/[a-zA-Z]/g) || []).length;
  if (titleWords.length < 2 || alphaChars < 6) {
    return {
      accepted: false,
      pillars: [],
      pillarScores: {},
      tags: [],
      tldr: [],
      embedding: [],
      reason: "Title is too short or lacks meaningful words. Please provide a clear, descriptive title.",
      source: "fallback",
    };
  }
  if (titleWords.some((w) => PROFANITY_OR_SPAM.has(w))) {
    return {
      accepted: false,
      pillars: [],
      pillarScores: {},
      tags: [],
      tldr: [],
      embedding: [],
      reason: "Title contains inappropriate or low-quality placeholder text. Please revise your title.",
      source: "fallback",
    };
  }

  const cleanBody = content
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^#{1,6}\s+.*$/gm, " ")
    .replace(/[#*`>$]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const bodyWords = cleanBody.toLowerCase().match(/[a-z0-9]+/g) || [];

  if (bodyWords.length < 20 || cleanBody.length < 100) {
    return {
      accepted: false,
      pillars: [],
      pillarScores: {},
      tags: [],
      tldr: [],
      embedding: [],
      reason: `Article body is too short (${bodyWords.length} words). Please write at least 20 words of substantive Tech, Finance, or Math content.`,
      source: "fallback",
    };
  }
  if (bodyWords.some((w) => PROFANITY_OR_SPAM.has(w))) {
    return {
      accepted: false,
      pillars: [],
      pillarScores: {},
      tags: [],
      tldr: [],
      embedding: [],
      reason: "Article body contains inappropriate or placeholder text. Please revise before publishing.",
      source: "fallback",
    };
  }
  if (new Set(bodyWords).size / bodyWords.length < 0.35) {
    return {
      accepted: false,
      pillars: [],
      pillarScores: {},
      tags: [],
      tldr: [],
      embedding: [],
      reason: "Article body appears overly repetitive or spam-like. Please write original technical content.",
      source: "fallback",
    };
  }

  const text = `${title} ${cleanBody}`.toLowerCase();
  const scores: Record<Pillar, number> = { Tech: 0, Finance: 0, Math: 0 };

  for (const pillar of ["Tech", "Finance", "Math"] as Pillar[]) {
    let hits = 0;
    for (const kw of PILLAR_KEYWORDS[pillar]) {
      if (text.includes(kw)) hits += 1;
    }
    scores[pillar] = Math.min(0.99, hits * 0.18);
  }

  const detectedPillars = (["Tech", "Finance", "Math"] as Pillar[]).filter(
    (p) => scores[p] >= 0.36
  );

  if (detectedPillars.length === 0) {
    return {
      accepted: false,
      pillars: [],
      pillarScores: { Technology: scores.Tech, Finance: scores.Finance, Mathematics: scores.Math },
      tags: [],
      tldr: [],
      embedding: [],
      reason:
        "This article doesn't appear closely related to Technology, Finance, or Math. Please ensure your post covers one of these core topics.",
      source: "fallback",
    };
  }

  const validUserPillars = (userPillars || []).filter(
    (p): p is Pillar => p === "Tech" || p === "Finance" || p === "Math"
  );
  if (validUserPillars.length > 0) {
    const mismatched = validUserPillars.filter((p) => !detectedPillars.includes(p));
    if (mismatched.length > 0) {
      return {
        accepted: false,
        pillars: detectedPillars,
        pillarScores: { Technology: scores.Tech, Finance: scores.Finance, Mathematics: scores.Math },
        tags: [],
        tldr: [],
        embedding: [],
        reason: `Tag mismatch: You selected [${mismatched.join(", ")}], but the content matches [${detectedPillars.join(", ")}]. Please correct your topic tags to [${detectedPillars.join(", ")}] or leave them unselected for auto-tagging.`,
        source: "fallback",
      };
    }
  }

  const sentences = cleanBody
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 30);

  return {
    accepted: true,
    pillars: validUserPillars.length > 0 ? validUserPillars : detectedPillars,
    pillarScores: { Technology: scores.Tech, Finance: scores.Finance, Mathematics: scores.Math },
    tags: detectedPillars,
    tldr: sentences.slice(0, 3),
    embedding: [],
    reason: null,
    source: "fallback",
  };
}

export async function analyzePostContent(
  title: string,
  content: string,
  userPillars?: string[]
): Promise<AnalyzeResult> {
  for (const baseUrl of getAiCandidates()) {
    try {
      const res = await fetch(`${baseUrl}/analyze`, {
        method: "POST",
        headers: getAiHeaders(),
        body: JSON.stringify({ title, content, user_pillars: userPillars }),
        signal: AbortSignal.timeout(15000),
      });

      if (!res.ok) {
        throw new Error(`AI service responded with ${res.status}`);
      }

      const data = await res.json();
      return {
        accepted: Boolean(data.accepted),
        pillars: (data.pillars || []) as Pillar[],
        pillarScores: data.pillar_scores || {},
        tags: data.tags || [],
        tldr: data.tldr || [],
        embedding: data.embedding || [],
        reason: data.reason || null,
        source: "transformer",
      };
    } catch {
      // Try next candidate (e.g. local fallback)
    }
  }
  return fallbackAnalyze(title, content, userPillars);
}

export async function embedText(text: string): Promise<number[]> {
  for (const baseUrl of getAiCandidates()) {
    try {
      const res = await fetch(`${baseUrl}/embed`, {
        method: "POST",
        headers: getAiHeaders(),
        body: JSON.stringify({ text }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) continue;
      const data = await res.json();
      if (Array.isArray(data.embedding)) return data.embedding;
    } catch {
      // Try next candidate
    }
  }
  return [];
}
