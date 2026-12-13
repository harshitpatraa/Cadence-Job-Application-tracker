// Text helpers shared by the resume checks.

/** Cleans up text from PDFs, Word files and pasted input so the rules see consistent characters. */
export function normalizeText(raw) {
  return String(raw ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u00a0\u2007\u202f]/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/[\u200b-\u200d\u2060\ufeff]/g, '')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export const BULLET_RE = /^\s*(?:[\u2022\u25cf\u25cb\u25aa\u25a0\u25e6\u2023\u25b8\u25ba\u27a2\u27a4\u2713\u2714\u00b7*\-]|\d{1,2}[.)])\s+/;

export const toLines = (text) => text.split('\n').map((l) => l.trim()).filter(Boolean);

export const isBullet = (line) => BULLET_RE.test(line);
export const stripBullet = (line) => line.replace(BULLET_RE, '').trim();

export const wordsOf = (text) => text.match(/[A-Za-z0-9][A-Za-z0-9+#./'-]*/g) ?? [];
export const wordCount = (text) => wordsOf(text).length;

/** A deliberately small stemmer: "testing", "tested" and "tests" all become "test". */
export function stem(word) {
  let w = word.toLowerCase().replace(/'s$/, '');
  if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2);
  else if (w.length > 4 && w.endsWith('ies')) w = `${w.slice(0, -3)}y`;
  else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
  return w;
}

export const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const DATE_RANGE_RE =
  /\b(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+)?(?:19|20)\d{2}\s*(?:-|to)\s*(?:(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+)?(?:19|20)\d{2}|present|current|ongoing|now)\b/i;

export const MONTH_YEAR_RE = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(?:19|20)\d{2}\b/i;
