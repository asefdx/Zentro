/** Only allow redirects to paths inside this site ("/cart"), never to other sites ("//evil.com", "https://..."). */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return "/";
  // Backslashes, and control characters or spaces (browsers delete tabs/newlines inside URLs, so
  // "/\t/evil.com" would quietly become "//evil.com"), are never part of a path we generate.
  if (/[\\\u0000-\u0020\u007f]/.test(next)) return "/";
  return next;
}

export function currentNextParam(): string {
  if (typeof window === "undefined") return "/";
  return safeNextPath(new URLSearchParams(window.location.search).get("next"));
}
