"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeHighlight from "rehype-highlight";
import type { ReactNode } from "react";
import { LinkPreviewCard } from "./LinkPreviewCard";

function slugify(children: ReactNode): string {
  const text = String(children ?? "");
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-");
}

function normalizeLatexDelimiters(markdown: string): string {
  const parts = markdown.split(/(```[\s\S]*?```)/g);
  return parts
    .map((part, idx) => {
      if (idx % 2 === 1) return part;
      return part
        .replace(/\\\[([\s\S]*?)\\\]/g, (_m, inner) => `\n$$\n${inner.trim()}\n$$\n`)
        .replace(/\\\((.+?)\\\)/g, (_m, inner) => `$${inner}$`);
    })
    .join("");
}

function isSafeHref(href: string | undefined): boolean {
  if (!href) return false;
  if (href.startsWith("#") || href.startsWith("/")) return true;
  try {
    const parsed = new URL(href);
    return parsed.protocol === "https:" || parsed.protocol === "http:" || parsed.protocol === "mailto:";
  } catch {
    return false;
  }
}

function isSafeImageSrc(src: string | undefined): boolean {
  if (!src) return false;
  if (src.startsWith("/uploads/")) return true;
  try {
    const parsed = new URL(src);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function MarkdownRenderer({
  content,
  compact = false,
}: {
  content: string;
  compact?: boolean;
}) {
  const normalized = normalizeLatexDelimiters(content);
  const proseClass = compact
    ? "prose prose-sm prose-zinc max-w-none dark:prose-invert prose-p:my-0 prose-ul:my-0 prose-li:my-1 prose-a:text-zinc-900 dark:prose-a:text-zinc-100 prose-code:before:content-none prose-code:after:content-none"
    : "prose prose-zinc max-w-none dark:prose-invert prose-headings:scroll-mt-20 prose-headings:font-semibold prose-a:text-zinc-900 dark:prose-a:text-zinc-100 prose-pre:rounded-xl prose-pre:border prose-pre:border-zinc-200 dark:prose-pre:border-zinc-800 prose-code:before:content-none prose-code:after:content-none";

  return (
    <div className={proseClass}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[
          [rehypeKatex, { strict: false, trust: false, maxExpand: 1000 }],
          rehypeHighlight,
        ]}
        components={{
          h2: ({ children, ...props }) => (
            <h2 id={slugify(children)} {...props}>
              {children}
            </h2>
          ),
          h3: ({ children, ...props }) => (
            <h3 id={slugify(children)} {...props}>
              {children}
            </h3>
          ),
          p: ({ children, node }) => {
            const first = node?.children?.[0];
            if (
              node?.children?.length === 1 &&
              first?.type === "element" &&
              first.tagName === "a" &&
              typeof first.properties?.href === "string" &&
              first.properties.href.startsWith("http") &&
              String(first.children?.[0] && "value" in first.children[0] ? first.children[0].value : "") ===
                first.properties.href
            ) {
              return <LinkPreviewCard url={first.properties.href} />;
            }
            return <p>{children}</p>;
          },
          img: ({ src, alt }) => {
            const srcStr = typeof src === "string" ? src : undefined;
            if (!isSafeImageSrc(srcStr)) return null;
            return (
              <img
                src={srcStr}
                alt={alt || "Article image"}
                loading="lazy"
                className="my-4 max-h-[520px] w-auto rounded-xl border border-zinc-200/80 object-contain dark:border-zinc-800"
              />
            );
          },
          a: ({ href, children, ...props }) => {
            if (!isSafeHref(href)) {
              return <span>{children}</span>;
            }
            const external = href?.startsWith("http");
            return (
              <a
                href={href}
                target={external ? "_blank" : undefined}
                rel={external ? "noopener noreferrer nofollow" : undefined}
                {...props}
              >
                {children}
              </a>
            );
          },
        }}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  );
}
