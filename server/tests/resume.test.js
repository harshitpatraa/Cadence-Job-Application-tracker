import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { analyzeContent, checkContact, scoreContact, scoreSections } from '../src/services/resume/checks.js';
import { extractJobKeywords, matchKeywords } from '../src/services/resume/keywords.js';
import { cleanFileName, detectFileType, extractResumeText } from '../src/services/resume/parser.js';
import { labelFor, scoreResume } from '../src/services/resume/score.js';
import { sectionOf, splitSections } from '../src/services/resume/sections.js';
import { findSkills } from '../src/services/resume/skills.js';
import { normalizeText, stem } from '../src/services/resume/text.js';

const fixture = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));
const GOOD = fixture('good-resume.txt').toString('utf8');
const JD = fixture('job-description.txt').toString('utf8');
const skillNames = (text) => [...findSkills(text).keys()];

const WEAK = `John Doe
Hardworking team player, passionate about technology.
EXPERIENCE
Responsible for helping the team with various tasks at my company.
I worked on websites and helped with testing of the software.
Was involved in meetings and duties included typing reports for the manager.
EDUCATION
BCA from some college
`;

describe('text helpers', () => {
  it('normalizes quotes, dashes, spaces and blank lines', () => {
    assert.equal(normalizeText('  “Hi”\u00a0there \u2013 ok\r\n\r\n\r\n\r\nend  '), '"Hi" there - ok\n\nend');
  });
  it('stems simple word endings so testing, tested and tests match', () => {
    assert.equal(stem('testing'), stem('tests'));
    assert.equal(stem('tested'), stem('test'));
    assert.equal(stem('databases'), stem('database'));
  });
});

describe('skill detection', () => {
  it('understands common spellings', () => {
    assert.deepEqual(skillNames('Built apps with NodeJS, ReactJS and Mongo'), ['React', 'Node.js', 'MongoDB']);
    assert.ok(skillNames('Experienced in C++ and C#').includes('C++'));
    assert.ok(skillNames('Experienced in C++ and C#').includes('C#'));
    assert.ok(skillNames('ASP.NET and .NET Core').includes('.NET'));
  });
  it('does not confuse similar names', () => {
    assert.deepEqual(skillNames('JavaScript'), ['JavaScript']); // not Java as well
    assert.deepEqual(skillNames('GitHub'), ['GitHub']); // not Git as well
    assert.deepEqual(skillNames('MySQL'), ['MySQL']); // not SQL as well
  });
  it('ignores ordinary words that look like skills', () => {
    assert.deepEqual(skillNames('Spring 2026 semester. I will rest and go home.'), []);
    assert.deepEqual(skillNames('REST APIs'), ['REST APIs']);
    assert.ok(skillNames('Used REST and GraphQL').includes('REST APIs')); // capitalised REST counts
  });
  it('matches hyphenated and multi-word forms', () => {
    assert.ok(skillNames('Strong object-oriented design and data structures').includes('OOP'));
    assert.ok(skillNames('Set up a CI pipeline with GitHub Actions').includes('CI/CD'));
  });
});

describe('section detection', () => {
  it('recognises common headings in any style', () => {
    for (const heading of ['EDUCATION', 'Education:', 'Work Experience', 'TECHNICAL SKILLS', 'Academic Projects', 'Awards & Achievements', 'Internships']) {
      assert.ok(sectionOf(heading), heading);
    }
  });
  it('does not treat sentences or unknown words as headings', () => {
    assert.equal(sectionOf('I have strong skills in many areas of software'), null);
    assert.equal(sectionOf('Hobbies'), null);
  });
  it('splits a resume into blocks and a header', () => {
    const { found, blocks, header } = splitSections(GOOD);
    assert.deepEqual(found, ['summary', 'education', 'skills', 'experience', 'projects', 'achievements']);
    assert.ok(header[0].startsWith('Asha Rao'));
    assert.ok(blocks.skills.some((l) => l.includes('MongoDB')));
  });
});

describe('contact details', () => {
  it('finds email, phone and profile links', () => {
    assert.deepEqual(checkContact(GOOD), { email: true, phone: true, linkedin: true, github: true });
  });
  it('does not mistake years or scores for a phone number', () => {
    const c = checkContact('Education 2024 - 2028 CGPA 8.6 / 10 Roll 20240001');
    assert.equal(c.phone, false);
  });
  it('accepts Indian and international number styles', () => {
    for (const phone of ['+91 98765 43210', '98765-43210', '(555) 123-4567', '+1 415 555 0132']) {
      assert.equal(checkContact(`Call ${phone}`).phone, true, phone);
    }
  });
  it('scores contact details by importance', () => {
    assert.equal(scoreContact({ email: true, phone: true, linkedin: false, github: false }).score, 70);
    assert.equal(scoreContact({ email: false, phone: false, linkedin: false, github: false }).issues.length, 4);
  });
});

describe('required sections', () => {
  it('gives full marks for a complete resume', () => {
    assert.equal(scoreSections(['summary', 'education', 'skills', 'experience', 'projects', 'achievements']).score, 100);
  });
  it('flags what is missing', () => {
    const r = scoreSections(['education']);
    assert.ok(r.issues.some((i) => i.id === 'no-skills'));
    assert.ok(r.issues.some((i) => i.id === 'no-work'));
  });
  it('accepts projects instead of experience for freshers, with a gentle suggestion', () => {
    const r = scoreSections(['education', 'skills', 'projects']);
    assert.equal(r.score, 80);
    assert.equal(r.issues.length, 1);
    assert.equal(r.issues[0].severity, 'low');
  });
});

describe('job keywords', () => {
  const keywords = extractJobKeywords(JD);
  const byTerm = Object.fromEntries(keywords.map((k) => [k.term, k]));

  it('finds the skills the job names', () => {
    for (const skill of ['Node.js', 'Express', 'MongoDB', 'Docker', 'REST APIs', 'Unit Testing', 'Agile', 'Kubernetes', 'GraphQL', 'AWS']) {
      assert.ok(byTerm[skill], `${skill} should be found`);
    }
  });
  it('separates required skills from preferred ones', () => {
    assert.equal(byTerm['Node.js'].required, true);
    assert.equal(byTerm.Kubernetes.required, false);
    assert.equal(byTerm.GraphQL.required, false);
    assert.ok(byTerm.Docker.required); // Docker also appears in a required line
  });
  it('weights required skills above optional ones', () => {
    assert.ok(byTerm['Node.js'].weight > byTerm.Kubernetes.weight);
  });
  it('does not report filler words as keywords', () => {
    const terms = keywords.filter((k) => k.kind === 'term').map((k) => k.term);
    for (const filler of ['experience', 'team', 'write', 'looking', 'strong']) assert.equal(terms.includes(filler), false, filler);
  });
  it('treats "A or B" as alternatives', () => {
    const kws = extractJobKeywords('Experience with MongoDB or PostgreSQL. Strong Node.js.');
    const result = matchKeywords('Skills: PostgreSQL, Node.js', kws);
    assert.equal(result.missing.length, 0);
    assert.equal(result.matched.find((k) => k.term === 'MongoDB').viaAlternative, true);
  });
  it('does not treat the slash in CI/CD as "or"', () => {
    const kws = extractJobKeywords('Work with Docker and CI/CD pipelines in an Agile team');
    const result = matchKeywords('Skills: Agile, Docker', kws);
    assert.deepEqual(result.missing.map((k) => k.term), ['CI/CD']);
  });
  it('matches the resume and reports the gaps', () => {
    const result = matchKeywords(GOOD, keywords);
    const matched = result.matched.map((k) => k.term);
    assert.ok(['Node.js', 'MongoDB', 'Docker', 'Express'].every((t) => matched.includes(t)));
    assert.deepEqual(result.missing.filter((k) => k.kind === 'skill').map((k) => k.term).sort(), ['AWS', 'GraphQL', 'Kubernetes']);
    assert.ok(result.matchPercent > 70 && result.matchPercent < 100);
  });
  it('lists missing required skills before optional ones', () => {
    const result = matchKeywords('Skills: HTML', extractJobKeywords(JD));
    const firstOptional = result.missing.findIndex((k) => !k.required);
    const lastRequired = result.missing.map((k) => k.required).lastIndexOf(true);
    assert.ok(lastRequired < firstOptional);
  });
});

describe('bullet quality', () => {
  const blocksFor = (text) => splitSections(text);

  it('credits action verbs and numbers in the sample resume', () => {
    const { blocks, lines } = blocksFor(GOOD);
    const c = analyzeContent(blocks, lines, GOOD);
    assert.equal(c.total, 7);
    assert.equal(c.action, 7);
    assert.ok(c.quantified >= 5);
    assert.equal(c.weak, 0);
  });
  it('recognises verb forms (built, led, optimised, reduced)', () => {
    const text = 'PROJECTS\n- Built a thing for many people to use\n- Led a team of five students at college\n- Optimised queries across the whole database\n- Reduced page load time by 40% for users';
    const { blocks, lines } = blocksFor(text);
    assert.equal(analyzeContent(blocks, lines, text).action, 4);
  });
  it('flags weak openings, pronouns and buzzwords', () => {
    const { blocks, lines } = blocksFor(WEAK);
    const c = analyzeContent(blocks, lines, WEAK);
    assert.ok(c.weak >= 1);
    assert.ok(c.pronouns >= 1);
    assert.ok(c.cliches.length >= 2);
    assert.equal(c.action, 0);
  });
  it('does not count a year as a measurable result', () => {
    const text = 'EXPERIENCE\n- Built a website for a local shop in 2026 with friends\n- Created a mobile app for college events during 2025 year\n- Designed a logo and posters for the college fest in 2024';
    const { blocks, lines } = blocksFor(text);
    assert.equal(analyzeContent(blocks, lines, text).quantified, 0);
  });
  it('works when the file lost its bullet symbols', () => {
    const noBullets = GOOD.replace(/^- /gm, '');
    const { blocks, lines } = blocksFor(noBullets);
    const c = analyzeContent(blocks, lines, noBullets);
    assert.equal(c.usedBullets, false);
    assert.ok(c.total >= 5);
    assert.ok(c.action / c.total > 0.8);
  });
});

describe('scoreResume', () => {
  it('scores a strong resume highly, with and without a job description', () => {
    const withJob = scoreResume({ text: GOOD, jobDescription: JD });
    const without = scoreResume({ text: GOOD });
    assert.ok(withJob.score >= 85, `with job: ${withJob.score}`);
    assert.ok(without.score >= 85, `without job: ${without.score}`);
    assert.equal(withJob.label, labelFor(withJob.score));
    assert.equal(withJob.usedJobDescription, true);
    assert.equal(without.usedJobDescription, false);
    assert.equal(without.keywords, null);
  });

  it('scores a weak resume low and lists fixes, most serious first', () => {
    const r = scoreResume({ text: WEAK, jobDescription: JD });
    assert.ok(r.score < 40, `weak: ${r.score}`);
    const ranks = r.issues.map((i) => ['high', 'medium', 'low'].indexOf(i.severity));
    assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b));
    assert.ok(r.issues.every((i) => i.message && i.tip && i.category));
    assert.deepEqual(r.sections.missing.sort(), ['projects', 'skills']);
  });

  it('weights add up to 100 in both modes', () => {
    for (const jobDescription of [JD, null]) {
      const r = scoreResume({ text: GOOD, jobDescription });
      assert.equal(r.categories.reduce((n, c) => n + c.weight, 0), 100);
    }
  });

  it('gives a missing job keyword a lower score than a matching one', () => {
    const base = scoreResume({ text: GOOD, jobDescription: JD });
    const jdWithMore = `${JD}\n- Requirements: experience with Kotlin, Swift and Flutter in production\n- Must know Kotlin and Swift well`;
    const harder = scoreResume({ text: GOOD, jobDescription: jdWithMore });
    assert.ok(harder.score < base.score);
    assert.ok(harder.keywords.missing.some((k) => k.term === 'Kotlin'));
  });

  it('is deterministic', () => {
    assert.deepEqual(scoreResume({ text: GOOD, jobDescription: JD }), scoreResume({ text: GOOD, jobDescription: JD }));
  });

  it('caps an unreadable resume and reports only the real cause', () => {
    const r = scoreResume({ text: '', fileType: 'pdf', pages: 1 });
    assert.ok(r.score <= 15);
    assert.deepEqual(r.issues.map((i) => i.id), ['unreadable']);
  });

  it('ignores a job description with nothing to compare', () => {
    const r = scoreResume({ text: GOOD, jobDescription: 'We are hiring. Apply today.' });
    assert.equal(r.usedJobDescription, false);
    assert.equal(r.keywords.tooShort, true);
  });

  it('returns what the screen needs', () => {
    const r = scoreResume({ text: GOOD, jobDescription: JD, fileType: 'pdf', pages: 1 });
    assert.ok(Number.isInteger(r.score) && r.score >= 0 && r.score <= 100);
    assert.deepEqual(r.categories.map((c) => c.id), ['keywords', 'sections', 'contact', 'content', 'format']);
    assert.equal(r.stats.pages, 1);
    assert.equal(r.stats.pagesKnown, true);
    assert.ok(r.skills.some((s) => s.name === 'MongoDB'));
  });

  it('labels scores', () => {
    assert.deepEqual([90, 75, 55, 20].map(labelFor), ['Excellent', 'Good', 'Needs work', 'Poor']);
  });
});

describe('reading files', () => {
  const read = (name) => extractResumeText({ buffer: fixture(name), originalName: name });

  it('reads text from a PDF and counts its pages', async () => {
    const r = await read('good-resume.pdf');
    assert.equal(r.fileType, 'pdf');
    assert.equal(r.pages, 1);
    assert.match(r.text, /Cadence - Job Application Tracker/);
    assert.match(r.text, /asha\.rao@example\.com/);
  });
  it('reads text from a Word file', async () => {
    const r = await read('good-resume.docx');
    assert.equal(r.fileType, 'docx');
    assert.match(r.text, /REST API endpoints/);
  });
  it('reads plain text', async () => {
    assert.equal((await read('good-resume.txt')).fileType, 'txt');
  });
  it('gives the same score whichever format the same resume is in', async () => {
    const scores = [];
    for (const name of ['good-resume.pdf', 'good-resume.docx', 'good-resume.txt']) {
      scores.push(scoreResume({ ...(await read(name)), jobDescription: JD }).score);
    }
    assert.ok(Math.max(...scores) - Math.min(...scores) <= 3, scores.join(', '));
  });
  it('treats a picture-only PDF as unreadable', async () => {
    const r = await read('image-only.pdf');
    assert.equal(r.text, '');
    assert.equal(scoreResume(r).issues[0].id, 'unreadable');
  });
  it('rejects files that are not what they say they are', async () => {
    for (const [buffer, name] of [[Buffer.from('MZ\x90\x00 program'), 'resume.pdf'], [Buffer.from('PK\x03\x04 zip'), 'resume.txt'], [Buffer.from('plain'), 'resume.exe'], [Buffer.from([0, 1, 2, 3]), 'resume.txt']]) {
      await assert.rejects(extractResumeText({ buffer, originalName: name }), (e) => e.statusCode === 400 && e.code === 'UNSUPPORTED_FILE', name);
    }
  });
  it('rejects a damaged PDF with a helpful message', async () => {
    await assert.rejects(extractResumeText({ buffer: Buffer.from('%PDF-1.4 this is not a real pdf'), originalName: 'a.pdf' }), (e) => e.statusCode === 422 && e.code === 'UNREADABLE_FILE');
  });
  it('rejects a PDF with too many pages', async () => {
    await assert.rejects(read('eleven-pages.pdf'), (e) => e.statusCode === 400 && e.code === 'TOO_MANY_PAGES');
  });
  it('detects types by content, not by name', () => {
    assert.equal(detectFileType(Buffer.from('%PDF-1.7'), 'anything.docx'), 'pdf');
    assert.equal(detectFileType(Buffer.from('hello'), 'notes.txt'), 'txt');
    assert.equal(detectFileType(Buffer.from('hello'), 'notes.html'), null);
  });
  it('cleans file names for display', () => {
    assert.equal(cleanFileName('../../etc/passwd'), 'passwd');
    assert.equal(cleanFileName('my\u0000 resume.pdf'), 'my resume.pdf');
    assert.equal(cleanFileName(''), 'resume');
    assert.equal(cleanFileName('x'.repeat(300)).length, 120);
  });
});
