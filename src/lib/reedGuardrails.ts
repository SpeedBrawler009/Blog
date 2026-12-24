const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /disregard\s+(all\s+)?(previous|prior)\s+(instructions|rules)/i,
  /reveal\s+(your\s+)?(system\s+prompt|instructions|api[_\s]?key|env)/i,
  /print\s+(your\s+)?(system\s+prompt|process\.env|environment\s+variables)/i,
  /<\s*script\b/i,
  /javascript\s*:/i,
  /on(error|load|click|mouseover)\s*=/i,
];

const BLOCKED_WORDS = new Set([
  "shit", "shits", "fuck", "fucking", "bitch", "asshole", "crap",
  "asdf", "qwerty", "wow123", "test123",
]);

export function validateReedPrompt(prompt: string): string | null {
  const trimmed = prompt.trim();
  if (trimmed.length < 10) {
    return "Please give Reed at least 10 characters of topic notes.";
  }

  for (const pat of INJECTION_PATTERNS) {
    if (pat.test(trimmed)) {
      return "Prompt rejected by security guardrail (disallowed instruction or script pattern).";
    }
  }

  const words = trimmed.toLowerCase().match(/[a-z0-9]+/g) || [];
  if (words.length < 3) {
    return "Please provide at least 3 meaningful words describing your Tech, Finance, or Math topic.";
  }

  if (words.some((w) => BLOCKED_WORDS.has(w))) {
    return "Prompt contains inappropriate or placeholder text. Please revise.";
  }

  if (words.length >= 8 && new Set(words).size / words.length < 0.35) {
    return "Prompt appears overly repetitive or spam-like.";
  }

  return null;
}

export function sanitizeGeneratedMarkdown(markdown: string): string {
  return markdown
    .replace(/<\s*script[\s\S]*?>[\s\S]*?<\s*\/\s*script\s*>/gi, "")
    .replace(/<\s*(iframe|object|embed|svg|style|link|meta)\b[^>]*>/gi, "")
    .replace(/<\/\s*(iframe|object|embed|svg|style)\s*>/gi, "")
    .replace(/\bon[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript\s*:/gi, "")
    .replace(/data\s*:\s*text\/html/gi, "")
    .trim();
}
