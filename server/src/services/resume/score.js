import { analyzeContent, analyzeFormat, checkContact, scoreContact, scoreContent, scoreFormat, scoreSections, skillsListed } from './checks.js';
import { extractJobKeywords, matchKeywords } from './keywords.js';
import { findSkills, skillCategory } from './skills.js';
import { splitSections } from './sections.js';
import { normalizeText } from './text.js';

const SEVERITY_RANK = { high: 0, medium: 1, low: 2 };

// How much each part counts. With a job description the keyword match is worth 35 points.
const WEIGHTS_WITH_JOB = { keywords: 35, sections: 20, contact: 10, content: 25, format: 10 };
const WEIGHTS_WITHOUT_JOB = { sections: 30, contact: 15, content: 40, format: 15 };

const NAMES = {
  keywords: 'Keyword match',
  sections: 'Sections and structure',
  contact: 'Contact details',
  content: 'Bullet quality',
  format: 'Length and layout',
};

/** Advice that only a LaTeX file can reveal: things about the source that change how the compiled PDF reads. */
function addLatexIssues(results, info, contact) {
  if (!info) return;
  if (info.multiColumn) {
    results.format.issues.push({ id: 'latex-columns', severity: 'medium', message: 'This LaTeX file uses a two-column layout.', tip: 'Many ATS read columns in the wrong order, mixing lines from both sides. Use a single column, for example Jake\'s resume template.' });
  }
  if (info.needsUnicodeMapping) {
    results.format.issues.push({ id: 'latex-unicode', severity: 'medium', message: 'This LaTeX file does not map its fonts to Unicode text.', tip: 'Add \\input{glyphtounicode} and \\pdfgentounicode=1 before \\begin{document} (or \\usepackage{cmap}). Without them, some ATS tools read bullets and letter pairs like "fi" as the wrong characters.' });
  }
  for (const site of info.hiddenLinks ?? []) {
    if (contact[site]) continue; // the address is also written out somewhere, so nothing is hidden
    const name = site === 'linkedin' ? 'LinkedIn' : 'GitHub';
    results.contact.issues.push({ id: `latex-hidden-${site}`, severity: 'low', message: `Your ${name} link is hidden behind other words.`, tip: `Write the address itself, for example ${site === 'linkedin' ? 'linkedin.com/in/your-name' : 'github.com/your-name'}. An ATS reads the words on the page and often ignores the link behind them.` });
  }
}

export const labelFor = (score) => (score >= 85 ? 'Excellent' : score >= 70 ? 'Good' : score >= 50 ? 'Needs work' : 'Poor');

export const MAX_JOB_DESCRIPTION = 10_000;
const MIN_JOB_KEYWORDS = 3;

/**
 * Scores a resume the way a basic ATS check would: can the text be read, are the expected sections and
 * contact details there, do the bullets show results, and (with a job description) do the keywords match.
 * This is an estimate, not what any particular company's software would output.
 */
export function scoreResume({ text, pages = null, fileType = 'paste', jobDescription = null, sourceInfo = null }) {
  const resumeText = normalizeText(text);
  const jobText = jobDescription ? normalizeText(jobDescription).slice(0, MAX_JOB_DESCRIPTION) : '';

  const { lines, blocks, found } = splitSections(resumeText);
  const contact = checkContact(resumeText);
  const format = analyzeFormat({ text: resumeText, lines, pages, fileType, twoColumn: Boolean(sourceInfo?.multiColumn) });
  const content = analyzeContent(blocks, lines, resumeText);

  const results = {
    sections: scoreSections(found),
    contact: scoreContact(contact),
    content: scoreContent(content),
    format: scoreFormat(format),
  };

  addLatexIssues(results, sourceInfo, contact);

  // Keyword match, only when the job description names enough to compare against.
  let keywords = null;
  const jobKeywords = jobText ? extractJobKeywords(jobText) : [];
  const useKeywords = jobKeywords.length >= MIN_JOB_KEYWORDS;
  if (useKeywords) {
    const match = matchKeywords(resumeText, jobKeywords);
    keywords = { provided: true, ...match };
    const issues = [];
    const missingSkills = match.missing.filter((k) => k.kind === 'skill');
    const requiredMissing = missingSkills.filter((k) => k.required);
    if (requiredMissing.length) {
      issues.push({ id: 'missing-required', severity: requiredMissing.length >= 3 || match.matchPercent < 50 ? 'high' : 'medium', message: `Missing ${requiredMissing.length} skill${requiredMissing.length === 1 ? '' : 's'} the job asks for: ${requiredMissing.slice(0, 5).map((k) => k.term).join(', ')}.`, tip: 'If you really have them, add them to your Skills section and to a project or internship bullet. Do not list skills you do not have.' });
    }
    if (missingSkills.length > requiredMissing.length) {
      issues.push({ id: 'missing-optional', severity: 'low', message: `Nice-to-have skills not found: ${missingSkills.filter((k) => !k.required).slice(0, 5).map((k) => k.term).join(', ')}.`, tip: 'These are marked as preferred, so they matter less. Add them only if they are true.' });
    }
    results.keywords = { score: match.matchPercent, issues };
  } else if (jobText) {
    keywords = { provided: true, matchPercent: null, matched: [], missing: [], total: 0, tooShort: true };
  }

  const weights = useKeywords ? WEIGHTS_WITH_JOB : WEIGHTS_WITHOUT_JOB;
  const categories = Object.entries(weights).map(([id, weight]) => ({
    id,
    name: NAMES[id],
    weight,
    score: Math.round(results[id].score),
  }));

  let score = Math.round(categories.reduce((n, c) => n + (c.weight * c.score) / 100, 0));
  if (format.unreadable) score = Math.min(score, 15); // an unreadable file cannot score well

  const weightOf = Object.fromEntries(categories.map((c) => [c.id, c.weight]));
  let issues = Object.entries(results)
    .flatMap(([category, r]) => r.issues.map((i) => ({ ...i, category })))
    .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || (weightOf[b.category] ?? 0) - (weightOf[a.category] ?? 0));

  // When no text could be read, every other problem is just a consequence, so only report the cause.
  if (format.unreadable) issues = issues.filter((i) => i.id === 'unreadable');

  const listed = skillsListed(blocks);
  if (!format.unreadable && (blocks.skills?.length ?? 0) > 0 && listed.size < 5) {
    issues.push({ id: 'few-skills', severity: 'low', category: 'sections', message: `Only ${listed.size} recognised skills in your Skills section.`, tip: 'List the languages, frameworks, databases and tools you have used, grouped by type.' });
  }

  const allSkills = [...findSkills(resumeText).keys()].map((name) => ({ name, category: skillCategory(name) }));
  const required = ['education', 'skills', 'experience', 'projects'];

  return {
    score,
    label: labelFor(score),
    usedJobDescription: useKeywords,
    categories,
    keywords,
    sections: { found, missing: required.filter((s) => !found.includes(s)) },
    contact,
    issues,
    skills: allSkills,
    source: sourceInfo ? { type: 'latex', ...sourceInfo } : null,
    stats: {
      words: format.words,
      pages: format.pages,
      pagesKnown: format.pagesKnown,
      bullets: content.total,
      actionVerbPercent: content.total ? Math.round((content.action / content.total) * 100) : 0,
      metricPercent: content.total ? Math.round((content.quantified / content.total) * 100) : 0,
    },
  };
}
