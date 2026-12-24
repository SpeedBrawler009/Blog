import React, { useMemo, useState } from "react";
import { Linking, View } from "react-native";
import { WebView } from "react-native-webview";
import { resolveMediaUrl } from "@/lib/config";
import { useAppTheme } from "@/lib/theme";

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function markdownToSafeHtml(markdown: string): string {
  // 1. Extract fenced code blocks first
  const codeBlocks: string[] = [];
  let text = markdown.replace(/```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g, (_m, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push(
      `<pre><code class="lang-${escapeHtml(lang || "text")}">${escapeHtml(code.trimEnd())}</code></pre>`
    );
    return `\n@@CODEBLOCK_${idx}@@\n`;
  });

  // 2. Extract block & inline LaTeX so Markdown doesn't mangle underscores/asterisks
  const mathBlocks: string[] = [];
  text = text.replace(/\$\$([\s\S]*?)\$\$|\\\[([\s\S]*?)\\\]/g, (_m, a, b) => {
    const idx = mathBlocks.length;
    mathBlocks.push(`$$${escapeHtml((a ?? b ?? "").trim())}$$`);
    return `@@MATH_${idx}@@`;
  });
  text = text.replace(/\$([^$\n]+)\$|\\\((.+?)\\\)/g, (_m, a, b) => {
    const idx = mathBlocks.length;
    mathBlocks.push(`$${escapeHtml((a ?? b ?? "").trim())}$`);
    return `@@MATH_${idx}@@`;
  });

  // 3. Escape remaining HTML
  text = escapeHtml(text);

  // 4. Images ![alt](url)
  text = text.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_m, alt, url) => {
    const resolved = resolveMediaUrl(url);
    if (!resolved) return "";
    return `<img src="${escapeHtml(resolved)}" alt="${escapeHtml(alt || "Image")}" />`;
  });

  // 5. Links [label](url) and standalone https://... URLs
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, (_m, label, url) => {
    return `<a href="${escapeHtml(url)}">${label}</a>`;
  });
  text = text.replace(/^(https?:\/\/[^\s<]+)$/gm, (url) => {
    return `<a class="ref-card" href="${escapeHtml(url)}">${escapeHtml(url)}</a>`;
  });

  // 6. Headings, inline code, bold, italic
  text = text
    .replace(/^###\s+(.+)$/gm, "<h3>$1</h3>")
    .replace(/^##\s+(.+)$/gm, "<h2>$1</h2>")
    .replace(/^#\s+(.+)$/gm, "<h1>$1</h1>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");

  // 7. Paragraphs & lists
  const blocks = text
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b) => {
      if (b.startsWith("<h") || b.startsWith("<img") || b.startsWith("@@CODEBLOCK_")) {
        return b;
      }
      if (/^[-*]\s+/m.test(b)) {
        const items = b
          .split("\n")
          .map((l) => l.replace(/^[-*]\s+/, "").trim())
          .filter(Boolean)
          .map((l) => `<li>${l}</li>`)
          .join("");
        return `<ul>${items}</ul>`;
      }
      return `<p>${b.replace(/\n/g, "<br/>")}</p>`;
    })
    .join("\n");

  // 8. Restore math & code blocks
  let out = blocks.replace(/@@MATH_(\d+)@@/g, (_m, i) => mathBlocks[Number(i)] || "");
  out = out.replace(/@@CODEBLOCK_(\d+)@@/g, (_m, i) => codeBlocks[Number(i)] || "");
  return out;
}

export function MobileMarkdownView({
  content,
  compact = false,
  backgroundColor,
}: {
  content: string;
  compact?: boolean;
  backgroundColor?: string;
}) {
  const { colors } = useAppTheme();
  const [height, setHeight] = useState(compact ? 56 : 260);
  const bg = backgroundColor || colors.bg;

  const html = useMemo(() => {
    const bodyHtml = markdownToSafeHtml(content);
    const codeBg = colors.isDark ? "#111827" : "#18181b";
    return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css" />
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js"></script>
<style>
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: ${bg};
    color: ${colors.text};
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: ${compact ? "13.5px" : "15.5px"};
    line-height: ${compact ? "1.55" : "1.65"};
    overflow-x: hidden;
  }
  h1, h2, h3 {
    margin: 20px 0 8px;
    font-weight: 700;
    letter-spacing: -0.02em;
    line-height: 1.3;
  }
  h2 { font-size: 19px; }
  h3 { font-size: 16.5px; }
  p { margin: ${compact ? "0" : "0 0 14px"}; }
  ul { margin: ${compact ? "0" : "0 0 14px"}; padding-left: ${compact ? "16px" : "20px"}; }
  li { margin-bottom: ${compact ? "4px" : "6px"}; }
  code {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 13px;
    background: ${colors.pillBg};
    padding: 2px 5px;
    border-radius: 5px;
  }
  pre {
    background: ${codeBg};
    color: #e5e7eb;
    padding: 14px;
    border-radius: 12px;
    overflow-x: auto;
    margin: 0 0 16px;
  }
  pre code {
    background: transparent;
    padding: 0;
    color: inherit;
    font-size: 12.5px;
    line-height: 1.5;
  }
  img {
    display: block;
    max-width: 100%;
    height: auto;
    border-radius: 12px;
    margin: 12px 0 16px;
    border: 1px solid ${colors.border};
  }
  a {
    color: ${colors.text};
    text-decoration: underline;
    word-break: break-word;
  }
  a.ref-card {
    display: block;
    text-decoration: none;
    background: ${colors.card};
    border: 1px solid ${colors.border};
    padding: 10px 12px;
    border-radius: 12px;
    font-size: 13px;
    margin: 10px 0 14px;
  }
  .katex-display {
    overflow-x: auto;
    overflow-y: hidden;
    padding: 6px 0;
    margin: 10px 0 14px;
  }
</style>
</head>
<body>
  <div id="content">${bodyHtml}</div>
  <script>
    function reportHeight() {
      var h = document.getElementById('content').scrollHeight + 16;
      window.ReactNativeWebView && window.ReactNativeWebView.postMessage(String(h));
    }
    window.addEventListener('load', function() {
      if (window.renderMathInElement) {
        renderMathInElement(document.getElementById('content'), {
          delimiters: [
            { left: '$$', right: '$$', display: true },
            { left: '$', right: '$', display: false },
            { left: '\\\\[', right: '\\\\]', display: true },
            { left: '\\\\(', right: '\\\\)', display: false }
          ],
          trust: false,
          strict: false
        });
      }
      reportHeight();
      setTimeout(reportHeight, 250);
    });
  </script>
</body>
</html>`;
  }, [content, colors, compact, bg]);

  return (
    <View style={{ height, backgroundColor: bg }}>
      <WebView
        originWhitelist={["*"]}
        source={{ html }}
        scrollEnabled={false}
        showsVerticalScrollIndicator={false}
        style={{ flex: 1, backgroundColor: bg }}
        onMessage={(e) => {
          const parsed = Number(e.nativeEvent.data);
          const minHeight = compact ? 24 : 40;
          if (!Number.isNaN(parsed) && parsed > minHeight) {
            setHeight(Math.ceil(parsed));
          }
        }}
        onShouldStartLoadWithRequest={(req) => {
          if (req.url.startsWith("http://") || req.url.startsWith("https://")) {
            Linking.openURL(req.url).catch(() => {});
            return false;
          }
          return true;
        }}
      />
    </View>
  );
}
