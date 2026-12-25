const LEADING_H1_RE = /^\s*(<h1\b[^>]*>[\s\S]*?<\/h1>)/i;

export function splitFirstH1(html: string): { headingHtml: string | null; restHtml: string } {
  const match = LEADING_H1_RE.exec(html);
  if (!match) {
    return { headingHtml: null, restHtml: html };
  }
  return {
    headingHtml: match[1],
    restHtml: html.slice(match[0].length),
  };
}
