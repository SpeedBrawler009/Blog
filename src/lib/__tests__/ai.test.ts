import { describe, expect, it } from "vitest";
import { analyzePostContent } from "../ai";

describe("AI content gatekeeper (fallback when service offline)", () => {
  it("accepts Tech, Finance, and Math articles and auto-assigns tags", async () => {
    const res = await analyzePostContent(
      "Black-Scholes Option Pricing in Python",
      "In quantitative finance, stochastic calculus and partial differential equations model option pricing and portfolio risk using numerical algorithms and Monte Carlo simulation."
    );
    expect(res.accepted).toBe(true);
    expect(res.pillars.length).toBeGreaterThan(0);
  });

  it("rejects off-topic articles", async () => {
    const res = await analyzePostContent(
      "Best Sourdough Bread Recipe",
      "Mix flour, water, salt, and starter carefully in a large mixing bowl. Let the dough ferment overnight and bake in a Dutch oven for 45 minutes until golden brown."
    );
    expect(res.accepted).toBe(false);
    expect(res.pillars).toEqual([]);
    expect(res.reason).toBeTruthy();
  });

  it("rejects profanity or gibberish in title even with tech body", async () => {
    const res = await analyzePostContent(
      "shits and stuff",
      "In distributed databases and operating systems, B-Trees optimize disk page reads, index scans, and transaction isolation across concurrent workloads."
    );
    expect(res.accepted).toBe(false);
    expect(res.reason).toBeTruthy();
  });

  it("rejects random short spam like wow wow123", async () => {
    const res = await analyzePostContent("wow wow123", "wow wow123 wow wow123");
    expect(res.accepted).toBe(false);
    expect(res.reason).toBeTruthy();
  });

  it("blocks publishing when user selects a mismatched main tag", async () => {
    const res = await analyzePostContent(
      "PostgreSQL B-Tree Indexing Internals",
      "Relational database management systems use B-Tree indexes, write-ahead logging, and query planners to optimize SQL disk I/O and concurrency.",
      ["Finance"]
    );
    expect(res.accepted).toBe(false);
    expect(res.reason).toContain("Tag mismatch");
  });
});
