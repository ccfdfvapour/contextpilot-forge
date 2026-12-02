import type { Requirement } from "./types";

/** Explicit clauses prevent a keyword match from being presented as semantic inference.
 * Supported authoring: `Data residency: EU only`, `Retention: 30 days`, or `[CP:custom-key]=value`.
 */
export function extractRequirements(text: string): Requirement[] {
  const found = new Map<string, Requirement>();
  const pattern =
    /(?:\[CP:([\w-]+)\]\s*=\s*|\b(Data residency|Retention|Authentication|API version|Latency budget)\s*:\s*)((?:\.(?=\d)|[^\n.;<])+)/gi;
  for (const match of text.matchAll(pattern)) {
    const key = (match[1] ?? match[2])
      .toLowerCase()
      .trim()
      .replace(/\s+/g, "-");
    found.set(key, {
      key,
      value: match[3].trim().toLowerCase(),
      excerpt: match[0].trim(),
    });
  }
  return [...found.values()];
}

/** Extract readable prose from Jira ADF or Confluence storage HTML. */
export function plainText(value: unknown): string {
  function flatten(node: unknown): string {
    if (typeof node === "string")
      return node
        .replace(/<\/(?:p|div|li|h[1-6])>/gi, "\n")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">");
    if (Array.isArray(node)) return node.map(flatten).join("");
    if (!node || typeof node !== "object") return "";
    const part = node as { text?: string; content?: unknown; type?: string };
    if (part.type === "hardBreak") return "\n";
    if (typeof part.text === "string") return part.text;
    const text = flatten(part.content);
    return /^(paragraph|heading|listItem|tableRow)$/.test(part.type ?? "")
      ? `${text}\n`
      : text;
  }
  return flatten(value).trim();
}
