import { findSkills } from './skills.js';
import { DATE_RANGE_RE, MONTH_YEAR_RE, isBullet, stripBullet, wordCount, wordsOf } from './text.js';

// ---------- contact details ----------

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

function hasPhone(text) {
  for (const candidate of text.match(/\+?\d[\d\s().-]{8,18}\d/g) ?? []) {
    const digits = candidate.replace(/\D/g, '');
    if (digits.length >= 10 && digits.length <= 13) return true;
  }
  return false;
}

export function checkContact(text) {
  return {
    email: EMAIL_RE.test(text),
    phone: hasPhone(text),
    linkedin: /linkedin\.com\/(?:in|pub)\/[\w%-]+/i.test(text),
    github: /github\.com\/[\w-]+/i.test(text),
  };
}

export function scoreContact(contact) {
  const score = (contact.email ? 40 : 0) + (contact.phone ? 30 : 0) + (contact.linkedin ? 15 : 0) + (contact.github ? 15 : 0);
  const issues = [];
  if (!contact.email) issues.push({ id: 'no-email', severity: 'high', message: 'No email address found.', tip: 'Put a professional email at the top of the page as plain text, not inside an image or a header or footer.' });
  if (!contact.phone) issues.push({ id: 'no-phone', severity: 'high', message: 'No phone number found.', tip: 'Add a phone number near your email, for example +91 98765 43210.' });
  if (!contact.linkedin) issues.push({ id: 'no-linkedin', severity: 'medium', message: 'No LinkedIn link found.', tip: 'Add your full LinkedIn URL (linkedin.com/in/your-name). Recruiters look for it.' });
  if (!contact.github) issues.push({ id: 'no-github', severity: 'low', message: 'No GitHub link found.', tip: 'For software roles, link your GitHub profile so reviewers can see your code.' });
  return { score, issues };
}

// ---------- required sections ----------

export function scoreSections(found) {
  const has = (name) => found.includes(name);
  const hasWork = has('experience') || has('projects');
  const score =
    (has('education') ? 25 : 0) +
    (has('skills') ? 25 : 0) +
    (hasWork ? 30 : 0) +
    (has('experience') && has('projects') ? 10 : 0) +
    (has('summary') ? 5 : 0) +
    (has('achievements') || has('certifications') || has('activities') ? 5 : 0);

  const issues = [];
  if (!has('education')) issues.push({ id: 'no-education', severity: 'high', message: 'No Education section found.', tip: 'Add a heading called "Education" with your degree, college and years.' });
  if (!has('skills')) issues.push({ id: 'no-skills', severity: 'high', message: 'No Skills section found.', tip: 'Add a "Skills" section. ATS software scans it first for keywords.' });
  if (!hasWork) issues.push({ id: 'no-work', severity: 'high', message: 'No Experience or Projects section found.', tip: 'Add "Projects" (or "Experience" for internships) with bullet points on what you built.' });
  else if (!has('experience') || !has('projects')) {
    issues.push({
      id: 'one-work-section',
      severity: 'low',
      message: has('experience') ? 'No Projects section found.' : 'No Experience or Internships section found.',
      tip: has('experience') ? 'Add one or two projects to show hands-on skills.' : 'If you have internships, freelance work or open-source contributions, give them their own section.',
    });
  }
  return { score, issues };
}

// ---------- bullet quality ----------

const BASE_VERBS = `accelerate achieve adapt administer advise analyse analyze architect assemble assess audit authenticate automate boost build
  calculate centralize champion clean coach collaborate compile complete compose configure connect consolidate containerize contribute
  convert coordinate create customize debug decrease define deliver demonstrate deploy design detect develop devise diagnose direct document
  drive eliminate enable encrypt engineer enhance establish evaluate execute expand extend facilitate finalize fix generate guide handle
  identify implement improve increase initiate innovate inspect install integrate introduce investigate launch lead leverage maintain manage
  map measure mentor migrate minimize model monitor motivate negotiate normalize optimise optimize orchestrate organise organize oversee
  partner perform pioneer plan present prioritize produce program prototype provide publish raise rebuild recommend reconcile redesign reduce
  refactor refine release remodel replace report research resolve restructure retrieve review revamp revise scale schedule secure shape
  simplify solve spearhead standardize streamline strengthen submit supervise support surpass synchronize test train transform troubleshoot
  unify update upgrade upload validate verify visualise visualize write`.split(/\s+/);

// Past tenses that are not formed by adding -ed.
const IRREGULAR = ['built', 'led', 'wrote', 'ran', 'made', 'drove', 'won', 'taught', 'began', 'took', 'held', 'sent', 'spun', 'put', 'set', 'cut', 'bought', 'chose', 'found', 'gave', 'grew', 'kept', 'knew', 'met', 'saw', 'sold', 'shipped'];

const ACTION_VERBS = new Set(IRREGULAR);
for (const base of BASE_VERBS) {
  ACTION_VERBS.add(base);
  ACTION_VERBS.add(`${base}s`);
  ACTION_VERBS.add(base.endsWith('e') ? `${base}d` : `${base}ed`);
  ACTION_VERBS.add(base.endsWith('e') ? `${base.slice(0, -1)}ing` : `${base}ing`);
  if (/[^aeiou]y$/.test(base)) ACTION_VERBS.add(`${base.slice(0, -1)}ied`);
}

const WEAK_START_RE = /^(?:responsible for|worked on|worked with|helped with|helped to|helped|involved in|duties included|assisted in|assisted with|tasked with|handled)\b/i;
const CLICHES = ['team player', 'hard working', 'hardworking', 'hard-working', 'passionate', 'self-motivated', 'self motivated', 'detail oriented', 'detail-oriented', 'results-driven', 'results driven', 'go-getter', 'think outside the box', 'fast learner', 'quick learner', 'synergy', 'dynamic'];

const hasQuantity = (line) => /\d/.test(line.replace(/\b(?:19|20)\d{2}\b/g, '')) || /%/.test(line);
const looksLikeTitleOrDate = (line) => DATE_RANGE_RE.test(line) || /\)\s*$/.test(line) || /\|/.test(line);

/** Picks the lines that describe what the person did (bullets under Experience and Projects). */
export function achievementLines(blocks, allLines) {
  const body = [...(blocks.experience ?? []), ...(blocks.projects ?? []), ...(blocks.activities ?? [])];
  const pool = body.length ? body : allLines;

  const bullets = pool.filter(isBullet).map(stripBullet).filter((l) => wordsOf(l).length >= 4);
  if (bullets.length >= 3) return { lines: bullets, usedBullets: true };

  // Word files often lose their bullet symbols, so fall back to longer sentence-like lines.
  const sentences = pool
    .map(stripBullet)
    .filter((l) => wordsOf(l).length >= 7 && !looksLikeTitleOrDate(l) && !/^[A-Za-z ]+:\s/.test(l));
  return { lines: sentences, usedBullets: false };
}

export function analyzeContent(blocks, allLines, fullText) {
  const { lines, usedBullets } = achievementLines(blocks, allLines);
  const total = lines.length;

  const firstWord = (l) => (l.match(/^[A-Za-z]+/) ?? [''])[0].toLowerCase();
  const action = lines.filter((l) => ACTION_VERBS.has(firstWord(l)));
  const weak = lines.filter((l) => WEAK_START_RE.test(l));
  const quantified = lines.filter(hasQuantity);
  const pronouns = lines.filter((l) => /^i\s/i.test(l) || /\b(?:my|myself)\b/i.test(l));
  const lower = fullText.toLowerCase();
  const cliches = CLICHES.filter((c) => lower.includes(c));
  const avgWords = total ? lines.reduce((n, l) => n + wordsOf(l).length, 0) / total : 0;

  return { total, usedBullets, action: action.length, weak: weak.length, quantified: quantified.length, pronouns: pronouns.length, cliches, avgWords, weakExamples: weak.slice(0, 2) };
}

export function scoreContent(c) {
  const issues = [];
  if (c.total === 0) {
    issues.push({ id: 'no-bullets', severity: 'high', message: 'No achievement bullet points found under Experience or Projects.', tip: 'Describe each project or internship with 2 to 4 short bullets that start with a verb, like "Built a REST API that…".' });
    return { score: 15, issues };
  }

  const actionPct = c.action / c.total;
  const metricPct = c.quantified / c.total;

  let hygiene = 25;
  hygiene -= Math.min(c.weak * 5, 10);
  if (c.pronouns > 0) hygiene -= 8;
  if (c.cliches.length >= 2) hygiene -= 5;
  if (c.avgWords > 32 || c.avgWords < 6) hygiene -= 5;

  const score = Math.round(Math.min(actionPct / 0.7, 1) * 40 + Math.min(metricPct / 0.4, 1) * 35 + Math.max(hygiene, 0));

  if (actionPct < 0.6) issues.push({ id: 'few-action-verbs', severity: actionPct < 0.35 ? 'high' : 'medium', message: `Only ${c.action} of ${c.total} bullets start with a strong action verb.`, tip: 'Start each bullet with a verb such as Built, Designed, Implemented, Reduced or Led.' });
  if (metricPct < 0.3) issues.push({ id: 'few-numbers', severity: metricPct < 0.15 ? 'high' : 'medium', message: `Only ${c.quantified} of ${c.total} bullets include a number.`, tip: 'Add results you can measure: users, requests, tests, percentage faster, team size or problems solved.' });
  if (c.weak > 0) issues.push({ id: 'weak-phrases', severity: 'medium', message: `${c.weak} bullet${c.weak === 1 ? ' starts' : 's start'} with a weak phrase like "Responsible for" or "Worked on".`, tip: 'Replace them with what you actually did and achieved, for example "Built…" or "Reduced…".' });
  if (c.pronouns > 0) issues.push({ id: 'pronouns', severity: 'low', message: 'Some bullets use "I" or "my".', tip: 'Resume bullets drop the pronoun: write "Built a tracker" instead of "I built my tracker".' });
  if (c.cliches.length >= 2) issues.push({ id: 'cliches', severity: 'low', message: `Buzzwords found: ${c.cliches.slice(0, 3).join(', ')}.`, tip: 'Replace phrases like "team player" with evidence, such as a project you delivered with a team.' });
  if (c.avgWords > 32) issues.push({ id: 'long-bullets', severity: 'low', message: 'Your bullets are long.', tip: 'Aim for one or two lines per bullet, around 12 to 25 words.' });
  return { score, issues };
}

// ---------- length and layout ----------

export function analyzeFormat({ text, lines, pages, fileType, twoColumn = false }) {
  const words = wordCount(text);
  const estimatedPages = pages ?? Math.max(1, Math.ceil(words / 550));
  const garbled = (text.match(/[\ufffd\ue000-\uf8ff]/g) ?? []).length;
  const shortLines = lines.filter((l) => wordsOf(l).length <= 2).length;
  const dateCount = (text.match(new RegExp(DATE_RANGE_RE.source, 'gi')) ?? []).length + (text.match(new RegExp(MONTH_YEAR_RE.source, 'gi')) ?? []).length;

  return {
    words,
    pages: estimatedPages,
    pagesKnown: pages != null,
    fileType,
    twoColumn,
    garbledRatio: text.length ? garbled / text.length : 0,
    shortLineRatio: lines.length ? shortLines / lines.length : 0,
    dateCount,
    unreadable: words < 80,
  };
}

export function scoreFormat(f) {
  const issues = [];
  if (f.unreadable) {
    const latex = f.fileType === 'tex';
    issues.push({
      id: 'unreadable',
      severity: 'high',
      message: f.words === 0 ? `No text could be read from this ${latex ? 'LaTeX file' : 'file'}.` : `Only ${f.words} words could be read from this ${latex ? 'LaTeX file' : 'file'}.`,
      tip: latex
        ? 'Check that this .tex file contains your resume itself. A file that only \\input{}s other files cannot be read here, so upload the compiled PDF or merge the files into one.'
        : 'If your resume is a scan or a picture, an ATS cannot read it either. Export it as a text-based PDF or DOCX from Word, Google Docs or LaTeX.',
    });
    return { score: 0, issues };
  }

  const wordPoints = f.words >= 250 && f.words <= 800 ? 40 : (f.words >= 150 && f.words < 250) || (f.words > 800 && f.words <= 1100) ? 25 : 10;
  const pagePoints = f.pages <= 1 ? 30 : f.pages === 2 ? 20 : 5;
  const datePoints = f.dateCount >= 2 ? 15 : 5;
  const textLooksBroken = f.garbledRatio >= 0.005 || f.shortLineRatio >= 0.55;
  const layoutOk = !textLooksBroken && !f.twoColumn;

  if (f.words < 250) issues.push({ id: 'too-short', severity: 'medium', message: `The resume is short (${f.words} words).`, tip: 'Add detail to projects and experience. Aim for roughly 300 to 700 words.' });
  if (f.words > 800) issues.push({ id: 'too-long', severity: f.words > 1100 ? 'medium' : 'low', message: `The resume is long (${f.words} words).`, tip: 'Cut older or minor items. Early-career resumes work best on one page.' });
  if (f.pages >= 2) issues.push({ id: 'pages', severity: f.pages > 2 ? 'medium' : 'low', message: `The resume runs to ${f.pagesKnown ? '' : 'about '}${f.pages} pages.`, tip: 'Students and freshers should aim for one page.' });
  if (f.dateCount < 2) issues.push({ id: 'few-dates', severity: 'low', message: 'Few dates found.', tip: 'Add dates for education, internships and projects (for example "Jun 2026 - Aug 2026").' });
  // A two-column LaTeX file gets its own, more specific message in score.js.
  if (textLooksBroken && !f.twoColumn) issues.push({ id: 'layout', severity: 'medium', message: 'The text looks broken into many short fragments, which usually means columns, tables, icons or text boxes.', tip: 'Use a single-column layout with standard headings. Some ATS software reads columns and tables in the wrong order.' });

  return { score: wordPoints + pagePoints + datePoints + (layoutOk ? 15 : 5), issues };
}

export function skillsListed(blocks) {
  return findSkills((blocks.skills ?? []).join('\n'));
}
