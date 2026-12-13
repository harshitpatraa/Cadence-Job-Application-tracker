import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { latexToText, looksLikeLatex } from '../src/services/resume/latex.js';
import { detectFileType, extractResumeText } from '../src/services/resume/parser.js';
import { scoreResume } from '../src/services/resume/score.js';
import { splitSections } from '../src/services/resume/sections.js';

const fixture = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));
const tex = (name) => fixture(name).toString('utf8');
const convert = (body) => latexToText(`\\documentclass{article}\\begin{document}${body}\\end{document}`).text;
const JD = fixture('job-description.txt').toString('utf8');

describe('LaTeX to text: basics', () => {
  it('drops comments but keeps escaped percent signs', () => {
    assert.equal(convert('Cut load time by 35\\% % this is a comment\nnext'), 'Cut load time by 35% next');
  });
  it('unwraps formatting commands', () => {
    assert.equal(convert('\\textbf{Bold} \\emph{emph} \\underline{under} {\\large big} \\textsc{Caps}'), 'Bold emph under big Caps');
  });
  it('turns escaped symbols into plain characters', () => {
    assert.equal(convert('R\\&D, 50\\%, \\$5, C\\# and snake\\_case, \\{braces\\}'), 'R&D, 50%, $5, C# and snake_case, {braces}');
  });
  it('treats a single newline as a space and a blank line as a break', () => {
    assert.equal(convert('one\ntwo\n\nthree'), 'one two\nthree');
  });
  it('handles line breaks, including the optional length', () => {
    assert.equal(convert('first\\\\[4pt]second\\\\ third'), 'first\nsecond\nthird');
  });
  it('converts dashes, quotes and non-breaking spaces', () => {
    assert.equal(convert("2024 -- 2028 --- ``quoted'' a~b"), '2024 - 2028 - "quoted" a b');
  });
  it('keeps link text, and prints a bare URL', () => {
    assert.equal(convert('\\href{https://example.com}{Visit site} \\url{https://a.com/x_y\\%20z}'), 'Visit site https://a.com/x_y%20z');
  });
  it('keeps the text from color commands and drops spacing commands', () => {
    assert.equal(convert('\\textcolor{red}{Alert}\\vspace{5pt}\\hspace*{1cm} done\\vskip 3pt end'), 'Alert done end');
  });
  it('reads maths symbols that resumes use', () => {
    assert.equal(convert('A $|$ B $\\cdot$ C, $O(n \\log n)$, $\\geq$ 90$\\%$, $n^2$'), 'A | B · C, O(n log n), >= 90%, n2');
  });
  it('combines accents into one letter', () => {
    assert.equal(convert("Jos\\'e N\\'u\\~nez, Fran\\c{c}ois, \\\"Uber, Dvo\\v{r}\\'ak"), 'José Núñez, François, Über, Dvořák');
  });
  it('drops icons and labels but keeps surrounding text', () => {
    assert.equal(convert('\\faLinkedin\\ linkedin.com/in/me \\faGithub{} github.com/me'), 'linkedin.com/in/me github.com/me');
  });
  it('turns section commands into headings on their own lines', () => {
    const text = convert('\\section{Education} Text \\section*{Skills} More \\subsection{Extra}');
    assert.deepEqual(text.split('\n').filter(Boolean), ['Education', 'Text', 'Skills', 'More', 'Extra']);
  });
});

describe('LaTeX to text: lists and tables', () => {
  it('prints bullets for itemize and numbers nothing special for enumerate', () => {
    assert.equal(convert('\\begin{itemize}\\item One \\item Two\\end{itemize}'), '• One\n• Two');
  });
  it('omits bullets when the list label is empty', () => {
    assert.equal(convert('\\begin{itemize}[leftmargin=0.15in, label={}]\\item Plain \\item Lines\\end{itemize}'), 'Plain\nLines');
  });
  it('uses the label given to a description item', () => {
    assert.equal(convert('\\begin{description}\\item[Python] Scripts\\end{description}'), 'Python Scripts');
  });
  it('reads table rows and skips the column specification', () => {
    const text = convert('\\begin{tabular}{@{}ll} \\textbf{Languages:} & Java, SQL \\\\ \\textbf{Tools:} & Git, Docker \\\\ \\end{tabular}');
    assert.deepEqual(text.split('\n'), ['Languages: Java, SQL', 'Tools: Git, Docker']);
    const wide = convert('\\begin{tabular*}{0.97\\textwidth}[t]{l@{\\extracolsep{\\fill}}r} Left & Right \\\\ \\end{tabular*}');
    assert.equal(wide, 'Left Right');
  });
  it('nests lists correctly', () => {
    const text = convert('\\begin{itemize}[label={}]\\item Head \\begin{itemize}\\item Inner\\end{itemize}\\item Head 2\\end{itemize}');
    assert.deepEqual(text.split('\n'), ['Head', '• Inner', 'Head 2']);
  });
});

describe('LaTeX to text: macros defined in the file', () => {
  it('expands commands with arguments', () => {
    const src = '\\newcommand{\\role}[2]{\\textbf{#1} at #2}\n\\begin{document}\\role{Intern}{Acme}\\end{document}';
    assert.equal(latexToText(src).text, 'Intern at Acme');
  });
  it('keeps a boundary between a command name and its argument', () => {
    const src = '\\newcommand{\\sub}[1]{\\textit{\\small#1}}\n\\begin{document}\\sub{Example Corp}\\end{document}';
    assert.equal(latexToText(src).text, 'Example Corp');
  });
  it('supports optional arguments with defaults and nested macros', () => {
    const src = '\\newcommand{\\tag}[2][Skill]{#1: #2}\\newcommand{\\both}{\\tag{A} / \\tag[Tool]{B}}\\begin{document}\\both\\end{document}';
    assert.equal(latexToText(src).text, 'Skill: A / Tool: B');
  });
  it('supports renewcommand, def and environments', () => {
    const src = '\\def\\me{Asha}\\renewcommand{\\x}{ignored}\\newenvironment{box}[1]{[#1:}{]}\\begin{document}\\me \\begin{box}{note}hi\\end{box}\\end{document}';
    assert.equal(latexToText(src).text, 'Asha [note:hi]');
  });
  it('does not print the definitions themselves', () => {
    const { text } = latexToText('\\newcommand{\\secret}{DO NOT SHOW}\\begin{document}Visible\\end{document}');
    assert.equal(text, 'Visible');
  });
});

describe('LaTeX to text: header commands (moderncv style)', () => {
  it('prints name, title, address and contact details at \\makecvtitle', () => {
    const src = '\\name{Asha}{Rao}\\title{Student}\\address{Delhi}{India}\\phone[mobile]{+91 98765 43210}\\email{a@b.co}\\begin{document}\\makecvtitle\\section{Skills}Java\\end{document}';
    assert.deepEqual(latexToText(src).text.split('\n').filter(Boolean), ['Asha Rao', 'Student', 'Delhi', 'India', '+91 98765 43210', 'a@b.co', 'Skills', 'Java']);
  });
  it('formats CV entries and items', () => {
    const src = '\\begin{document}\\cventry{2024--2028}{B.Tech}{College}{Delhi}{CGPA 8}{}\\cvitem{Languages}{Java, SQL}\\cvlistitem{Won a hackathon}\\end{document}';
    assert.deepEqual(latexToText(src).text.split('\n'), ['2024-2028 B.Tech, College, Delhi, CGPA 8', 'Languages: Java, SQL', '• Won a hackathon']);
  });
});

describe('LaTeX to text: hostile and broken input', () => {
  it('survives macros that grow exponentially', () => {
    let src = '\\newcommand{\\a0}{x}';
    const defs = ['\\newcommand{\\aa}{xxxxxxxxxx}'];
    for (let i = 0; i < 12; i++) defs.push(`\\newcommand{\\${'a'.repeat(i + 2)}}{\\${'a'.repeat(i + 1)}\\${'a'.repeat(i + 1)}\\${'a'.repeat(i + 1)}\\${'a'.repeat(i + 1)}}`);
    src = `${defs.join('\n')}\n\\begin{document}\\${'a'.repeat(14)}\\end{document}`;
    const started = Date.now();
    const { text } = latexToText(src);
    assert.ok(Date.now() - started < 3000, 'finished quickly');
    assert.ok(text.length <= 60_000);
  });
  it('survives a macro that calls itself', () => {
    const started = Date.now();
    const { text } = latexToText('\\newcommand{\\loop}{a\\loop}\\begin{document}\\loop\\end{document}');
    assert.ok(Date.now() - started < 3000);
    assert.ok(text.startsWith('a'));
  });
  it('survives very deep nesting and unbalanced braces', () => {
    assert.doesNotThrow(() => latexToText(`${'\\textbf{'.repeat(5000)}deep${'}'.repeat(5000)}`));
    assert.doesNotThrow(() => latexToText('\\begin{document}{{{ never closed \\textbf{ also open'));
    assert.doesNotThrow(() => latexToText('}}}} \\begin{itemize} \\end{center} \\end{nonsense} \\'));
  });
  it('handles empty and non-LaTeX input', () => {
    assert.equal(latexToText('').text, '');
    assert.equal(latexToText('Just some plain text.').text, 'Just some plain text.');
  });
  it('never reads files or runs commands', () => {
    const { text } = latexToText('\\begin{document}\\input{/etc/passwd}\\include{secret}\\write18{rm -rf /}\\immediate\\write18{id}Safe\\end{document}');
    assert.ok(!text.includes('root:'));
    assert.match(text, /Safe/);
  });
  it('limits the size of the source and the output', () => {
    const huge = `\\begin{document}${'word '.repeat(200_000)}\\end{document}`;
    assert.ok(latexToText(huge).text.length <= 60_000);
  });
});

describe('recognising LaTeX', () => {
  it('spots source by its structure', () => {
    assert.equal(looksLikeLatex('\\documentclass{article}'), true);
    assert.equal(looksLikeLatex('\\section{A}\\textbf{b}\\item c \\item d'), true);
  });
  it('leaves normal resume text alone', () => {
    assert.equal(looksLikeLatex(fixture('good-resume.txt').toString('utf8')), false);
    assert.equal(looksLikeLatex('Used C:\\Users\\me\\resume and a \\ slash'), false);
  });
});

/** Words (3+ letters) in a text, so layout and punctuation differences do not matter. */
const words = (text) => new Set(text.toLowerCase().match(/[a-z0-9]{3,}/g));

describe('LaTeX output matches the compiled PDF', () => {
  for (const name of ['jake-resume', 'moderncv-resume', 'simple-resume']) {
    it(`${name}: same words as the real PDF`, async () => {
      const fromTex = words(latexToText(tex(`${name}.tex`)).text);
      const pdf = await extractResumeText({ buffer: fixture(`${name}.pdf`), originalName: `${name}.pdf` });
      const fromPdf = words(pdf.text);

      const missing = [...fromPdf].filter((w) => !fromTex.has(w));
      const extra = [...fromTex].filter((w) => !fromPdf.has(w));
      assert.ok(missing.length / fromPdf.size <= 0.03, `words in the PDF but not our text: ${missing.join(', ')}`);
      assert.ok(extra.length / fromTex.size <= 0.03, `words in our text but not the PDF: ${extra.join(', ')}`);
    });
  }

  it('finds the same sections as the PDF', async () => {
    for (const name of ['jake-resume', 'moderncv-resume', 'simple-resume']) {
      const fromTex = splitSections(latexToText(tex(`${name}.tex`)).text).found.sort();
      const pdf = await extractResumeText({ buffer: fixture(`${name}.pdf`), originalName: `${name}.pdf` });
      assert.deepEqual(fromTex, splitSections(pdf.text).found.sort(), name);
    }
  });

  it('scores each LaTeX resume about the same as its PDF', async () => {
    for (const name of ['jake-resume', 'moderncv-resume', 'simple-resume']) {
      const converted = latexToText(tex(`${name}.tex`));
      const fromTex = scoreResume({ text: converted.text, fileType: 'tex', sourceInfo: converted.info, jobDescription: JD });
      const pdf = await extractResumeText({ buffer: fixture(`${name}.pdf`), originalName: `${name}.pdf` });
      const fromPdf = scoreResume({ ...pdf, jobDescription: JD });
      assert.ok(fromTex.score >= 80, `${name} scored ${fromTex.score}`);
      assert.ok(fromTex.keywords.matched.some((k) => k.term === 'Node.js'));
      if (converted.info.needsUnicodeMapping) {
        // Compiled without a Unicode mapping, these PDFs really do extract their bullets as junk ("{" for moderncv, an
        // invisible character for the plain article), which hurts them. The source cannot show that, so it scores
        // higher, and the Unicode warning is how the checker explains the gap.
        assert.ok(fromTex.score >= fromPdf.score, `${name}: ${fromTex.score} from source, ${fromPdf.score} from PDF`);
        assert.ok(fromTex.issues.some((i) => i.id === 'latex-unicode'));
      } else {
        assert.ok(Math.abs(fromTex.score - fromPdf.score) <= 8, `${name}: ${fromTex.score} from source, ${fromPdf.score} from PDF`);
      }
    }
  });
});

describe('LaTeX-specific advice', () => {
  const issueIds = (name, extra = {}) => {
    const { text, info } = latexToText(tex(name));
    return scoreResume({ text, fileType: 'tex', sourceInfo: info, ...extra }).issues.map((i) => i.id);
  };

  it('does not warn about Unicode mapping when the template enables it', () => {
    assert.equal(latexToText(tex('jake-resume.tex')).info.needsUnicodeMapping, false);
    assert.ok(!issueIds('jake-resume.tex').includes('latex-unicode'));
  });
  it('warns when it is missing, as in the real moderncv PDF where bullets came out as "{"', () => {
    for (const name of ['moderncv-resume.tex', 'simple-resume.tex']) {
      assert.equal(latexToText(tex(name)).info.needsUnicodeMapping, true, name);
      assert.ok(issueIds(name).includes('latex-unicode'), name);
    }
  });
  it('accepts cmap or a Unicode engine as alternatives', () => {
    assert.equal(latexToText('\\documentclass{article}\\usepackage{cmap}\\begin{document}x\\end{document}').info.needsUnicodeMapping, false);
    assert.equal(latexToText('\\documentclass{article}\\usepackage{fontspec}\\begin{document}x\\end{document}').info.needsUnicodeMapping, false);
    assert.equal(latexToText('\\begin{itemize}\\item a snippet with no class\\end{itemize}').info.needsUnicodeMapping, false);
  });
  it('flags two-column layouts and lowers the layout score', () => {
    const { text, info } = latexToText(tex('twocolumn-resume.tex'));
    assert.equal(info.multiColumn, true);
    const withColumns = scoreResume({ text, fileType: 'tex', sourceInfo: info });
    assert.ok(withColumns.issues.some((i) => i.id === 'latex-columns'));
    const without = scoreResume({ text, fileType: 'tex', sourceInfo: { ...info, multiColumn: false } });
    assert.ok(withColumns.categories.find((c) => c.id === 'format').score <= without.categories.find((c) => c.id === 'format').score);
    for (const src of ['\\begin{multicols}{2}x\\end{multicols}', '\\documentclass{article}\\twocolumn']) assert.equal(latexToText(src).info.multiColumn, true);
  });
  it('flags links hidden behind words, but only when the address is not written out', () => {
    const hidden = latexToText('\\begin{document}\\href{https://linkedin.com/in/me}{LinkedIn} \\href{https://github.com/me}{my code}\\end{document}');
    assert.deepEqual(hidden.info.hiddenLinks.sort(), ['github', 'linkedin']);
    // Enough surrounding text that the file counts as readable (very short files only report that they are unreadable).
    const body = fixture('good-resume.txt').toString('utf8').replace(/linkedin\.com\/in\/\w+|github\.com\/\w+/g, '');
    const ids = scoreResume({ text: `${hidden.text}\n${body}`, fileType: 'tex', sourceInfo: hidden.info }).issues.map((i) => i.id);
    assert.ok(ids.includes('latex-hidden-linkedin') && ids.includes('latex-hidden-github'));

    const visible = latexToText('\\begin{document}\\href{https://linkedin.com/in/me}{linkedin.com/in/me}\\end{document}');
    assert.deepEqual(visible.info.hiddenLinks, []);
  });
  it('explains an empty LaTeX file in LaTeX terms', () => {
    const r = scoreResume({ text: '', fileType: 'tex', sourceInfo: latexToText('\\input{resume-body}').info });
    assert.equal(r.issues[0].id, 'unreadable');
    assert.match(r.issues[0].message, /LaTeX file/);
    assert.match(r.issues[0].tip, /\\input\{\}/);
  });
  it('reports the source type for the screen', () => {
    const { text, info } = latexToText(tex('jake-resume.tex'));
    assert.equal(scoreResume({ text, fileType: 'tex', sourceInfo: info }).source.type, 'latex');
    assert.equal(scoreResume({ text }).source, null);
  });
});

describe('reading .tex files', () => {
  it('detects them by name and content', () => {
    assert.equal(detectFileType(Buffer.from('\\documentclass{article}'), 'cv.tex'), 'tex');
    assert.equal(detectFileType(Buffer.from('\\documentclass{article}'), 'CV.TEX'), 'tex');
    assert.equal(detectFileType(Buffer.from('\\documentclass{article}'), 'cv.latex'), 'tex');
    assert.equal(detectFileType(Buffer.from([0, 1, 2, 3, 4]), 'cv.tex'), null);
    assert.equal(detectFileType(Buffer.from('MZ\x90\x00'), 'cv.tex'), null);
  });
  it('returns converted text, the type and the source facts', async () => {
    const r = await extractResumeText({ buffer: fixture('jake-resume.tex'), originalName: 'jake-resume.tex' });
    assert.equal(r.fileType, 'tex');
    assert.equal(r.pages, null);
    assert.match(r.text, /Built 6 REST API endpoints/);
    assert.ok(!r.text.includes('\\resumeItem'));
    assert.deepEqual(Object.keys(r.sourceInfo).sort(), ['hiddenLinks', 'multiColumn', 'needsUnicodeMapping']);
  });
  it('gives non-LaTeX files no source facts', async () => {
    const r = await extractResumeText({ buffer: fixture('good-resume.txt'), originalName: 'cv.txt' });
    assert.equal(r.sourceInfo, null);
  });
});
