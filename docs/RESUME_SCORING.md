# How the resume score works

The resume checker is a transparent, rule-based estimate. It does not use AI, and it does not claim to match any company's real ATS (applicant tracking system), because those differ and none of them publishes a single score. It checks the things that commonly make a resume fail in an ATS or look weak to a recruiter, and tells you what to fix.

The same input always gives the same score.

## Reading the file
- PDF, DOCX, LaTeX (`.tex`) and TXT are supported (5 MB, PDFs up to 10 pages). The real file type is detected from the file's contents, not its name.
- Files are read in memory and are **not stored**. Only the extracted text is saved, so a resume can be re-checked against another job. Deleting a check deletes that text.
- If almost no text can be read (a scan or a picture), the score is capped at 15 and the only issue reported is that the text is unreadable, because an ATS would see an empty page too.

## LaTeX resumes
LaTeX source is converted to the plain text its compiled PDF would contain, without running LaTeX. Pasting LaTeX source into the text box works the same way. The converter:
- expands the commands a file defines for itself (for example `\resumeSubheading` in Jake's template), including optional arguments and custom environments
- understands sections, lists (a list with an empty label gets no bullets), tables, links, accents, dashes, common symbols and the moderncv and Awesome-CV style commands (`\cventry`, `\cvitem` and others)
- never runs anything: `\input` and `\include` are ignored, no file is read, and expansion is capped in size, depth and time so a hostile file cannot hang the server

It was checked against real PDFs compiled from three templates (Jake-style, moderncv and a plain article). The converted text had the same words and the same sections as the PDF's own text.

A source file also shows things a PDF cannot, so these extra checks apply only to LaTeX:
- **No Unicode mapping.** Without `\input{glyphtounicode}` and `\pdfgentounicode=1` (or `\usepackage{cmap}`), the compiled PDF can store its bullets and letter pairs like "fi" so that other programs read them wrongly. In the moderncv and plain article samples, bullets really came out as `{` and as an invisible character.
- **Two-column layouts** (`twocolumn`, `multicols`), which many ATS read in the wrong order.
- **Links hidden behind words**, such as `\href{https://linkedin.com/in/you}{LinkedIn}`, when the address is not also written out.

The score is for the converted text, so it can be higher than what the compiled PDF would get. The warnings above explain most of that gap. For the closest result, also check the compiled PDF.

## What is scored

| Part | With a job description | Without | What it looks at |
| --- | --- | --- | --- |
| Keyword match | 35 | | Skills and terms from the job description that appear in the resume |
| Sections and structure | 20 | 30 | Education, Skills, Experience or Projects (plus Summary and Achievements as small bonuses) |
| Contact details | 10 | 15 | Email (40), phone (30), LinkedIn (15), GitHub (15) |
| Bullet quality | 25 | 40 | Bullets that start with an action verb (40 points), bullets with a measurable result (35), and a penalty for weak phrases, "I/my", buzzwords and overlong bullets (25) |
| Length and layout | 10 | 15 | 250 to 800 words, one page, dates present, no signs of columns or tables breaking the text |

Labels: 85 and above Excellent, 70 to 84 Good, 50 to 69 Needs work, below 50 Poor.

## Keyword matching
- About 110 known skills (languages, frameworks, databases, cloud, testing, CS fundamentals and more) are recognised with common spellings, for example `Node.js`, `nodejs` and `Node js`.
- A skill that the job description lists as "preferred", "a plus" or "nice to have" counts for half as much as one it asks for.
- "MongoDB or PostgreSQL" counts as either one. A slash inside a name (CI/CD) is not an "or".
- A skill mentioned several times in the posting counts a little more.
- Up to eight other recurring words from the posting are checked too, at low weight. Generic words like "experience" or "team" are ignored.

## Limits
- It cannot judge whether your bullets are true or well written, only whether they have the shape recruiters look for.
- Skills outside the built-in list are only picked up if they repeat in the job description.
- Multi-column layouts in PDFs are detected by their symptoms (many short text fragments), not by reading the file's design.
- LaTeX conversion is best effort. Unusual templates, heavy custom macros built from low-level TeX (`\def` with delimiters, `\csname`), and `\input`ted files may not convert fully. If so, check the compiled PDF.
- The rules favour software and tech resumes for students and early-career candidates.

The rules live in `server/src/services/resume/` and are covered by tests in `server/tests/resume.test.js`.
