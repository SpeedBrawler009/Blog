import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const AI_URL = process.env.AI_SERVICE_URL || "http://127.0.0.1:8000";

const USERS = [
  {
    uid: "euler_quant",
    name: "Leonhard Euler",
    email: "euler@axiom.dev",
    bio: "Quantitative researcher exploring stochastic calculus, portfolio optimization, and statistical mechanics.",
    socials: { github: "euler-quant", twitter: "@euler_quant" },
    interests: ["Quantitative Finance", "Probability & Statistics", "Algotrading"],
  },
  {
    uid: "ada_systems",
    name: "Ada Systems",
    email: "ada_sys@axiom.dev",
    bio: "Database internals, distributed storage engines, and low-latency Rust systems.",
    socials: { github: "ada-systems", linkedin: "ada-systems" },
    interests: ["Databases & DBMS", "Operating Systems", "Distributed Systems"],
  },
  {
    uid: "shor_qbit",
    name: "Peter Qubit",
    email: "peter@axiom.dev",
    bio: "Post-quantum cryptography, lattice-based LWE, and transformer architectures.",
    socials: { github: "shor-qbit", twitter: "@peter_qbit" },
    interests: ["Quantum Computing", "Cybersecurity", "Artificial Intelligence"],
  },
];

const POSTS = [
  {
    authorUid: "shor_qbit",
    title: "Attention Is All You Need: Matrix Dimensions and Complexity",
    content: `## Scaled Dot-Product Attention

Modern Large Language Models rely on the transformer architecture, where every token attends to every other token via learned projections $Q = XW_Q$, $K = XW_K$, and $V = XW_V$.

$$
\\text{Attention}(Q, K, V) = \\text{softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V
$$

Dividing by $\\sqrt{d_k}$ keeps the variance of the dot products near $1$, preventing the softmax gradients from vanishing when $d_k$ is large.

![Self-attention similarity matrix](/uploads/attention-matrix.png)

### Time and Memory Complexity

For a sequence of length $n$ and hidden dimension $d$, computing $QK^T$ requires $O(n^2 d)$ FLOPs and $O(n^2)$ memory for the attention weights. This quadratic bottleneck motivates FlashAttention and KV-caching during autoregressive decoding.

\`\`\`python
import torch
import torch.nn.functional as F

def scaled_dot_product_attention(q, k, v, mask=None):
    d_k = q.size(-1)
    scores = (q @ k.transpose(-2, -1)) / (d_k ** 0.5)
    if mask is not None:
        scores = scores.masked_fill(mask == 0, float("-inf"))
    weights = F.softmax(scores, dim=-1)
    return weights @ v
\`\`\`

### Original Paper Reference

https://arxiv.org/abs/1706.03762
`,
  },
  {
    authorUid: "euler_quant",
    title: "Kelly Criterion & Optimal Position Sizing in Quantitative Portfolios",
    content: `## Maximizing Log-Wealth Growth

In algorithmic trading and quantitative portfolio management, sizing positions too aggressively leads to ruin, while sizing too conservatively leaves alpha on the table. Given an asset with excess drift $\\mu$ and volatility $\\sigma$, the expected logarithmic growth rate $g(f)$ for leverage fraction $f$ is:

$$
g(f) = r + \\mu f - \\frac{1}{2}\\sigma^2 f^2
$$

Taking the derivative $\\frac{dg}{df} = 0$ yields the continuous-time Kelly optimal leverage:

$$
f^* = \\frac{\\mu}{\\sigma^2}
$$

![Kelly growth curve showing optimal leverage peak](/uploads/kelly-curve.png)

### Fractional Kelly in Practice

Because $\\mu$ and $\\sigma$ are estimated with noise, most quant funds trade **Half-Kelly** ($0.5 f^*$), which captures $75\\%$ of the maximum theoretical growth rate while cutting portfolio variance by $75\\%$.

\`\`\`python
import numpy as np

def kelly_fraction(returns: np.ndarray, risk_free: float = 0.0) -> float:
    excess = returns - risk_free
    mu = np.mean(excess)
    var = np.var(excess, ddof=1)
    return float(mu / var) if var > 0 else 0.0
\`\`\`

### Further Reading

https://en.wikipedia.org/wiki/Kelly_criterion
`,
  },
  {
    authorUid: "ada_systems",
    title: "PostgreSQL B-Tree Internals: Page Splits, WAL, and Cache Locality",
    content: `## Why B-Trees Dominate Disk-Backed DBMS

Relational databases like PostgreSQL store indexes as balanced multi-way search trees (B+Trees) aligned to 8 KB OS/disk pages. With a high branching factor $B \\approx 400$, a 4-level tree indexes over $400^4 = 2.56 \\times 10^{10}$ rows in just $O(\\log_B N)$ page reads.

![B-Tree page hierarchy diagram](/uploads/btree-pages.png)

### Page Splits and Write-Ahead Logging

When a leaf page fills up, PostgreSQL performs a 50/50 page split (or 90/10 for monotonically increasing keys) and records full-page images in the Write-Ahead Log (WAL) to guarantee crash recovery and ACID durability.

\`\`\`sql
CREATE INDEX CONCURRENTLY idx_orders_symbol_ts
ON orders (symbol, created_at DESC);

EXPLAIN (ANALYZE, BUFFERS)
SELECT price, qty FROM orders
WHERE symbol = 'AAPL'
ORDER BY created_at DESC
LIMIT 20;
\`\`\`

### PostgreSQL Documentation

https://www.postgresql.org/docs/current/btree.html
`,
  },
  {
    authorUid: "ada_systems",
    title: "Building a Low-Latency Order Book Matching Engine in Rust",
    content: `## Price-Time Priority at Microsecond Scale

Electronic exchanges and algotrading simulators match limit orders using **price-time priority**: bids are sorted highest-price-first, asks lowest-price-first, and orders at the same price level execute in FIFO order.

For $N$ active price levels, a balanced tree map gives $O(\\log N)$ best-bid/ask insertion and $O(1)$ top-of-book lookup when caching the best level.

### Core Rust Data Structures

Using \`BTreeMap<Price, VecDeque<Order>>\` keeps price levels cache-friendly without pointer-chasing overhead across heap-allocated linked lists.

\`\`\`rust
use std::collections::{BTreeMap, VecDeque};

#[derive(Debug, Clone)]
pub struct Order {
    pub id: u64,
    pub price_ticks: i64,
    pub qty: u64,
}

pub struct OrderBook {
    pub bids: BTreeMap<i64, VecDeque<Order>>,
    pub asks: BTreeMap<i64, VecDeque<Order>>,
}
\`\`\`

### Standard Library Reference

https://doc.rust-lang.org/std/collections/struct.BTreeMap.html
`,
  },
  {
    authorUid: "shor_qbit",
    title: "Shor's Algorithm and Post-Quantum Lattice Cryptography (LWE)",
    content: `## Breaking RSA with Quantum Period Finding

RSA security relies on the hardness of factoring $N = pq$. Shor's algorithm reduces factoring to finding the period $r$ of $f(x) = a^x \\bmod N$ using the Quantum Fourier Transform (QFT):

$$
\\text{QFT}|x\\rangle = \\frac{1}{\\sqrt{N}} \\sum_{k=0}^{N-1} e^{2\\pi i x k / N} |k\\rangle
$$

In $O((\\log N)^3)$ gates, a fault-tolerant quantum computer recovers $r$ and computes $\\gcd(a^{r/2} \\pm 1, N)$ to factor $N$ exponentially faster than classical number field sieves.

### Learning With Errors (LWE) Defense

Post-quantum standards (ML-KEM / Kyber) replace factoring with noisy linear systems over lattices:

$$
\\mathbf{b} = \\mathbf{A}\\mathbf{s} + \\mathbf{e} \\pmod q
$$

Adding a small Gaussian error vector $\\mathbf{e}$ makes recovering the secret $\\mathbf{s}$ intractable even for quantum computers.

\`\`\`python
import numpy as np

def lwe_encrypt_sample(n: int = 8, q: int = 97):
    A = np.random.randint(0, q, size=(n, n))
    s = np.random.randint(0, q, size=n)
    e = np.random.randint(-1, 2, size=n)
    b = (A @ s + e) % q
    return A, b
\`\`\`

### Algorithm Overview

https://en.wikipedia.org/wiki/Shor%27s_algorithm
`,
  },
];

async function analyzeWithAI(title, content) {
  const res = await fetch(`${AI_URL}/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, content }),
  });
  if (!res.ok) throw new Error(`AI service error: ${res.status}`);
  return res.json();
}

async function main() {
  const passwordHash = await bcrypt.hash("password123", 10);
  const userMap = new Map();

  for (const u of USERS) {
    const user = await prisma.user.upsert({
      where: { uid: u.uid },
      update: {},
      create: {
        uid: u.uid,
        name: u.name,
        email: u.email,
        passwordHash,
        bio: u.bio,
        socials: JSON.stringify(u.socials),
        interests: JSON.stringify(u.interests),
      },
    });
    userMap.set(u.uid, user);
  }

  for (const p of POSTS) {
    await prisma.post.deleteMany({ where: { title: p.title } });

    const ai = await analyzeWithAI(p.title, p.content);
    if (!ai.accepted) {
      console.error(`AI rejected "${p.title}":`, ai.reason, ai.pillar_scores);
    }
    const author = userMap.get(p.authorUid);
    const words = p.content.trim().split(/\s+/).length;
    const readTime = Math.max(1, Math.ceil(words / 200));

    await prisma.post.create({
      data: {
        title: p.title,
        content: p.content,
        pillars: JSON.stringify(ai.pillars),
        tags: JSON.stringify(ai.tags),
        tldr: JSON.stringify(ai.tldr),
        embedding: JSON.stringify(ai.embedding),
        readTime,
        published: true,
        authorId: author.id,
      },
    });
    console.log(`Seeded: ${p.title} => [${ai.pillars.join(", ")}] | tags: ${ai.tags.join(", ")}`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
