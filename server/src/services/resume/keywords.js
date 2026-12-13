import { SKILL_TOKENS, findSkills } from './skills.js';
import { stem } from './text.js';

const OPTIONAL_RE = /\b(?:plus|preferred|nice to have|bonus|good to have|desirable|advantage)\b/i;
// "A or B" and "A / B" mean either is fine. A slash inside a name (CI/CD) does not.
const ALTERNATIVE_RE = /\bor\b|\s\/\s/i;

// Words that appear in almost every job post and say nothing about the role.
const STOP = new Set(
  `a about above across after all also an and any are as at be because been being both but by can could did do does each etc few for from
  had has have having he her here his how i if in into is it its just may more most must no nor not of on one only or other our out over own
  same she should so some such than that the their them then there these they this those through to too under until up us very was we were
  what when where which while who will with would you your ability able experience experienced work working team teams role roles candidate
  candidates looking join strong knowledge understanding skills skill required requirements requirement preferred responsibilities
  responsibility including excellent good great years year plus using use used within new well company position opportunity job intern
  internship developer engineer development software related relevant similar least minimum degree bachelor master computer science
  engineering field familiarity familiar proficiency proficient hands based part day help need needs make take like ensure support high
  quality e.g i.e etc responsible communication skills communicate write writing build building design designing maintain maintaining
  develop developing implement implementing create creating efficient platform collaborate collaboration contribute feature features`
    .split(/\s+/)
    .filter(Boolean)
);

/** Picks the skills and recurring terms a job description asks for. */
export function extractJobKeywords(jobDescription, { maxTerms = 8 } = {}) {
  const skills = new Map(); // name -> { count, required, alternatives:Set }

  for (const line of jobDescription.split('\n')) {
    const optional = OPTIONAL_RE.test(line);
    for (const [name, count] of findSkills(line)) {
      const info = skills.get(name) ?? { count: 0, required: false, alternatives: new Set() };
      info.count += count;
      if (!optional) info.required = true;
      skills.set(name, info);
    }

    // "MongoDB or PostgreSQL" means either one is fine, so they are alternatives to each other.
    for (const clause of line.split(/\band\b|[,;]/i)) {
      if (!ALTERNATIVE_RE.test(clause)) continue;
      const names = [...findSkills(clause).keys()];
      for (const a of names) for (const b of names) if (a !== b) skills.get(a)?.alternatives.add(b);
    }
  }

  const keywords = [...skills].map(([term, info]) => ({
    term,
    kind: 'skill',
    required: info.required,
    count: info.count,
    alternatives: [...info.alternatives],
    weight: (info.required ? 1 : 0.5) * (1 + 0.5 * Math.min(info.count - 1, 2)),
  }));

  // Other words that keep coming up (for example "microservices" or "scalable"), lighter than named skills.
  const counts = new Map();
  for (const word of jobDescription.toLowerCase().match(/[a-z][a-z-]{2,}/g) ?? []) {
    if (STOP.has(word) || SKILL_TOKENS.has(word)) continue;
    const key = stem(word);
    const entry = counts.get(key) ?? { word, count: 0 };
    entry.count += 1;
    counts.set(key, entry);
  }
  const terms = [...counts.values()]
    .filter((t) => t.count >= 2)
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word))
    .slice(0, maxTerms)
    .map((t) => ({ term: t.word, kind: 'term', required: false, count: t.count, alternatives: [], weight: 0.5 }));

  return [...keywords, ...terms];
}

/** Checks each job keyword against the resume and returns a weighted match percentage. */
export function matchKeywords(resumeText, keywords) {
  const resumeSkills = findSkills(resumeText);
  const resumeStems = new Set((resumeText.toLowerCase().match(/[a-z][a-z-]{2,}/g) ?? []).map(stem));

  const results = keywords.map((k) => {
    const direct = k.kind === 'skill' ? resumeSkills.has(k.term) : resumeStems.has(stem(k.term));
    const viaAlternative = !direct && k.alternatives.some((alt) => resumeSkills.has(alt));
    return { ...k, matched: direct || viaAlternative, viaAlternative };
  });

  const total = results.reduce((n, k) => n + k.weight, 0);
  const got = results.filter((k) => k.matched).reduce((n, k) => n + k.weight, 0);
  const rank = (k) => (k.kind === 'skill' ? (k.required ? 0 : 1) : 2);

  return {
    matchPercent: total > 0 ? Math.round((got / total) * 100) : null,
    matched: results.filter((k) => k.matched).sort((a, b) => b.weight - a.weight),
    missing: results.filter((k) => !k.matched).sort((a, b) => rank(a) - rank(b) || b.weight - a.weight),
    total: results.length,
  };
}
