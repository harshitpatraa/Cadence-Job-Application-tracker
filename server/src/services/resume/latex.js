// Turns LaTeX resume source into the plain text a compiled PDF would contain, without running LaTeX.
//
// It is a best-effort reader for typical resume files: it expands the macros a file defines for itself
// (like Jake's \resumeSubheading), understands lists, tables, sections and common CV commands
// (moderncv, Awesome-CV style), and drops formatting. Nothing in the source is ever executed or included
// from disk, and every loop is bounded so a hostile file cannot hang the server.

const MAX_SOURCE_CHARS = 300_000;
const MAX_EXPANSIONS = 4_000;
const MAX_EXPANDED_CHARS = 600_000;
const MAX_PASSES = 40;
const MAX_DEPTH = 40;
const MAX_OUTPUT_CHARS = 60_000;

/** True for text that is LaTeX source rather than a normal pasted resume. */
export function looksLikeLatex(text) {
  if (/\\documentclass|\\begin\{document\}/.test(text)) return true;
  return (text.match(/\\(?:section|subsection|item|textbf|textit|href|begin|end|cventry|cvitem|resume[A-Z]\w*)\b/g) ?? []).length >= 4;
}

// ---------- low-level scanning ----------

const isSpace = (c) => c === ' ' || c === '\n' || c === '\t' || c === '\r';

function skipSpace(s, i) {
  while (i < s.length && isSpace(s[i])) i++;
  return i;
}

/** Reads a balanced {...} group that starts at s[i]. Returns { content, end } or null. */
function readGroup(s, i) {
  if (s[i] !== '{') return null;
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (c === '\\') {
      j++;
    } else if (c === '{') {
      depth++;
    } else if (c === '}') {
      depth--;
      if (depth === 0) return { content: s.slice(i + 1, j), end: j + 1 };
    }
  }
  return null;
}

/** Reads an optional [...] argument that starts at s[i], ignoring brackets inside braces. */
function readOptional(s, i) {
  if (s[i] !== '[') return null;
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (c === '\\') {
      j++;
    } else if (c === '{') {
      const g = readGroup(s, j);
      if (!g) return null;
      j = g.end - 1;
    } else if (c === '[') {
      depth++;
    } else if (c === ']') {
      depth--;
      if (depth === 0) return { content: s.slice(i + 1, j), end: j + 1 };
    }
  }
  return null;
}

/** Reads up to `max` consecutive {...} groups (whitespace allowed between them). */
function readGroups(s, i, max) {
  const groups = [];
  let end = i;
  while (groups.length < max) {
    const k = skipSpace(s, end);
    const g = readGroup(s, k);
    if (!g) break;
    groups.push(g.content);
    end = g.end;
  }
  return { groups, end };
}

function stripComments(src) {
  return src
    .split('\n')
    .map((line) => {
      for (let i = 0; i < line.length; i++) {
        if (line[i] === '\\') i++;
        else if (line[i] === '%') return line.slice(0, i);
      }
      return line;
    })
    .join('\n');
}

// ---------- macro definitions and expansion ----------

const DEF_RE = /\\(newcommand|renewcommand|providecommand|DeclareRobustCommand|newenvironment|renewenvironment|def)\*?(?![A-Za-z])/g;
// Line breaks inside a definition are just spaces in TeX, so they must not turn into paragraph breaks after expansion.
const flat = (text) => text.replace(/\s*\n\s*/g, ' ');
const NO_REDEFINE = new Set(['begin', 'end', 'def', 'newcommand', 'renewcommand', 'documentclass', 'usepackage']);

/** Removes \newcommand-style definitions from the source and returns them as maps. */
function extractDefinitions(src) {
  const macros = new Map();
  const envs = new Map();
  let out = '';
  let last = 0;
  DEF_RE.lastIndex = 0;
  let m;

  while ((m = DEF_RE.exec(src))) {
    const kind = m[1];
    const isEnv = kind.endsWith('environment');
    let i = skipSpace(src, m.index + m[0].length);
    let name;

    if (isEnv || src[i] === '{') {
      const g = readGroup(src, i);
      if (!g) continue;
      name = isEnv ? g.content.trim() : (/^\s*\\([A-Za-z@]+)\s*$/.exec(g.content) ?? [])[1];
      i = g.end;
    } else {
      const t = /\\([A-Za-z@]+)/y;
      t.lastIndex = i;
      const tm = t.exec(src);
      name = tm?.[1];
      i = t.lastIndex;
    }
    if (!name) continue;

    let nargs = 0;
    let defaultArg = null;
    if (kind === 'def') {
      const p = /(?:#\d)+/y;
      p.lastIndex = i;
      const pm = p.exec(src);
      if (pm) {
        nargs = pm[0].length / 2;
        i = p.lastIndex;
      }
    } else {
      i = skipSpace(src, i);
      const count = readOptional(src, i);
      if (count) {
        nargs = Number.parseInt(count.content, 10) || 0;
        i = skipSpace(src, count.end);
        const dflt = readOptional(src, i);
        if (dflt) {
          defaultArg = dflt.content;
          i = dflt.end;
        }
      }
    }

    i = skipSpace(src, i);
    let end;
    if (isEnv) {
      const begin = readGroup(src, i);
      const finish = begin && readGroup(src, skipSpace(src, begin.end));
      if (!finish) continue;
      envs.set(name, { nargs, defaultArg, begin: flat(begin.content), end: flat(finish.content) });
      end = finish.end;
    } else {
      const body = readGroup(src, i);
      if (!body) continue;
      if (!NO_REDEFINE.has(name)) macros.set(name, { nargs, defaultArg, body: flat(body.content) });
      end = body.end;
    }

    out += src.slice(last, m.index);
    last = end;
    DEF_RE.lastIndex = end;
  }

  return { src: out + src.slice(last), macros, envs };
}

// TeX reads a macro body as separate tokens, so "\small#3" never becomes "\smallExample". Keep that boundary.
const substitute = (body, args) =>
  body.replace(/#([1-9])/g, (_, n, offset) => {
    const value = args[Number(n) - 1] ?? '';
    return /\\[A-Za-z@]+$/.test(body.slice(0, offset)) && /^[A-Za-z@]/.test(value) ? ` ${value}` : value;
  });

/** Reads the arguments a macro takes, starting right after its name. Returns { args, end }. */
function readMacroArgs(text, start, def) {
  const args = [];
  let j = start;
  let needed = def.nargs;

  if (def.defaultArg != null && needed > 0) {
    const opt = readOptional(text, j);
    args.push(opt ? opt.content : def.defaultArg);
    if (opt) j = opt.end;
    needed -= 1;
  }
  for (let k = 0; k < needed; k++) {
    const at = skipSpace(text, j);
    const g = readGroup(text, at);
    if (g) {
      args.push(g.content);
      j = g.end;
    } else if (at < text.length && text[at] !== '\\') {
      args.push(text[at]); // a single character is a valid argument too
      j = at + 1;
    } else {
      args.push('');
    }
  }
  return { args, end: j };
}

/** Expands user-defined macros and environments, one layer per pass, within strict size limits. */
function expandMacros(text, macros, envs) {
  if (macros.size === 0 && envs.size === 0) return text;
  let expansions = 0;

  for (let pass = 0; pass < MAX_PASSES; pass++) {
    let changed = false;
    let out = '';
    let last = 0;
    const re = /\\([A-Za-z@]+)/g;
    let m;

    while ((m = re.exec(text))) {
      const def = macros.get(m[1]);
      if (!def) continue;
      const { args, end } = readMacroArgs(text, m.index + m[0].length, def);
      out += text.slice(last, m.index) + substitute(def.body, args);
      last = end;
      re.lastIndex = end;
      changed = true;
      expansions += 1;
      if (expansions > MAX_EXPANSIONS || out.length > MAX_EXPANDED_CHARS) return out + text.slice(last);
    }
    text = out + text.slice(last);

    for (const [name, def] of envs) {
      const beginRe = new RegExp(`\\\\begin\\s*\\{${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\}`, 'g');
      let result = '';
      let from = 0;
      let bm;
      while ((bm = beginRe.exec(text))) {
        const { args, end } = readMacroArgs(text, bm.index + bm[0].length, def);
        result += text.slice(from, bm.index) + substitute(def.begin, args);
        from = end;
        beginRe.lastIndex = end;
        changed = true;
        expansions += 1;
        if (expansions > MAX_EXPANSIONS || result.length > MAX_EXPANDED_CHARS) return result + text.slice(from);
      }
      text = (result + text.slice(from)).split(new RegExp(`\\\\end\\s*\\{${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\}`)).join(substitute(def.end, []));
    }

    if (!changed) break;
  }
  return text;
}

// ---------- preamble information ----------

/** Reads name, contact details and similar fields that classes like moderncv print with \makecvtitle. */
function readHeader(preamble) {
  const fields = {};
  const take = (cmd, count) => {
    const re = new RegExp(`\\\\${cmd}\\b\\*?`, 'g');
    let m;
    while ((m = re.exec(preamble))) {
      let i = m.index + m[0].length;
      const opt = readOptional(preamble, i);
      if (opt) i = opt.end;
      const { groups } = readGroups(preamble, i, count);
      if (groups.length) (fields[cmd] ??= []).push(groups);
    }
  };
  take('name', 2); take('title', 1); take('author', 1); take('position', 1); take('address', 3);
  take('phone', 1); take('mobile', 1); take('email', 1); take('homepage', 1); take('github', 1);
  take('linkedin', 1); take('social', 1); take('extrainfo', 1);

  const lines = [];
  const one = (cmd) => (fields[cmd] ?? []).map((g) => g.join(' ').trim()).filter(Boolean);
  const name = (fields.name ?? [])[0];
  lines.push(name ? name.join(' ').trim() : '', ...one('author'), ...one('title'), ...one('position'));
  for (const group of fields.address ?? []) lines.push(...group.map((g) => g.trim()));
  for (const cmd of ['phone', 'mobile', 'email', 'homepage', 'social', 'github', 'linkedin', 'extrainfo']) lines.push(...one(cmd));
  return lines.filter(Boolean);
}

/** Facts about the LaTeX file itself that affect how well a compiled PDF reads in an ATS. */
function readSourceInfo(src, hiddenLinks) {
  const usesUnicodeEngine = /\\usepackage(?:\[[^\]]*\])?\{(?:fontspec|unicode-math)\}/.test(src);
  const mapped =
    (/glyphtounicode/.test(src) && /\\pdfgentounicode\s*=\s*1/.test(src)) || /\\usepackage(?:\[[^\]]*\])?\{cmap\}/.test(src);
  return {
    needsUnicodeMapping: /\\documentclass/.test(src) && !usesUnicodeEngine && !mapped,
    multiColumn:
      /\\documentclass\s*\[[^\]]*twocolumn[^\]]*\]/.test(src) || /\\twocolumn\b/.test(src) || /\\begin\{(?:multicols\*?|paracol)\}/.test(src),
    hiddenLinks,
  };
}

// ---------- rendering ----------

// Marks "a blank line goes here" so only headings get one; other line breaks stay single.
const SECTION_MARK = '\u0001';
const WORD = /\\([A-Za-z@]+)\*?/y;

const SECTION_COMMANDS = new Set(['part', 'chapter', 'section', 'subsection', 'subsubsection', 'paragraph', 'subparagraph', 'cvsection', 'cvsubsection']);
const NEWLINE_COMMANDS = new Set(['newline', 'par', 'linebreak', 'newpage', 'clearpage', 'pagebreak', 'columnbreak', 'break']);
const SPACE_COMMANDS = new Set(['hfill', 'hfil', 'hfilll', 'quad', 'qquad', 'enspace', 'thinspace', 'space', 'dotfill', 'hrulefill']);
const STYLE_COMMANDS = new Set(`small footnotesize large Large LARGE huge Huge normalsize tiny scriptsize bfseries itshape scshape sffamily rmfamily ttfamily
  centering raggedright raggedleft noindent indent selectfont normalfont mdseries upshape slshape hline toprule midrule bottomrule titlerule vfill
  relax ignorespaces strut protect nolinebreak nobreak null makeatletter makeatother pdfgentounicode fancyhf bigskip medskip smallskip displaystyle
  textstyle limits nonumber footnotesize Tiny leftmark rightmark`.split(/\s+/));
const DROP_WITH_ARGS = {
  vspace: 1, hspace: 1, setlength: 2, addtolength: 2, setcounter: 2, addtocounter: 2, newcounter: 1, label: 1, ref: 1, pageref: 1, eqref: 1,
  cite: 1, nocite: 1, pagestyle: 1, thispagestyle: 1, includegraphics: 1, rule: 2, fontsize: 2, usepackage: 1, RequirePackage: 1, documentclass: 1,
  input: 1, include: 1, color: 1, pagecolor: 1, definecolor: 3, phantom: 1, hphantom: 1, vphantom: 1, cline: 1, hypersetup: 1, urlstyle: 1,
  moderncvstyle: 1, moderncvcolor: 1, moderncvicons: 1, geometry: 1, linespread: 1, setmainfont: 1, setsansfont: 1,
};
const ICON_RE = /^(?:fa[A-Z]\w*|Mobilefone|Telefon|Letter|Email|Info|Faxmachine|ComputerMouse|icon\w*)$/;
const SYMBOLS = {
  LaTeX: 'LaTeX', TeX: 'TeX', ldots: '...', dots: '...', cdots: '...', textbullet: '•', bullet: '•', cdot: '·', textperiodcentered: '·', textbar: '|',
  textendash: '-', textemdash: '-', textasciitilde: '~', textasciicircum: '^', textbackslash: '\\', textless: '<', textgreater: '>', copyright: '©',
  pm: '±', times: 'x', leq: '<=', geq: '>=', le: '<=', ge: '>=', approx: '~', sim: '~', rightarrow: '->', to: '->', leftarrow: '<-', degree: '°',
  textdegree: '°', ss: 'ß', o: 'ø', O: 'Ø', ae: 'æ', AE: 'Æ', oe: 'œ', aa: 'å', AA: 'Å', l: 'ł', i: 'i', j: 'j', S: '§', today: '',
  log: 'log', ln: 'ln', sin: 'sin', cos: 'cos', max: 'max', min: 'min', infty: 'infinity', ast: '*', star: '*', pi: 'pi', textregistered: '®',
};
const ACCENT_SYMBOLS = { "'": '\u0301', '`': '\u0300', '"': '\u0308', '^': '\u0302', '~': '\u0303', '=': '\u0304', '.': '\u0307' };
const ACCENT_WORDS = { c: '\u0327', v: '\u030c', u: '\u0306', H: '\u030b', r: '\u030a', k: '\u0328', b: '\u0331', d: '\u0323' };
const ENV_ARGS = { tabular: 1, 'tabular*': 2, tabularx: 2, tabulary: 2, longtable: 1, array: 1, minipage: 1, multicols: 1, 'multicols*': 1, adjustbox: 1, wrapfigure: 2 };
const LIST_ENVS = new Set(['itemize', 'enumerate', 'description', 'cvitems', 'cvlist', 'list', 'compactitem', 'compactenum']);

const CV_COMMANDS = {
  cventry: { max: 6, format: (a) => entry(a) },
  cvitem: { max: 2, format: ([label, text = '']) => `\n${label ? `${label}: ` : ''}${text}` },
  cvdoubleitem: { max: 4, format: ([a, b, c, d]) => `\n${a}: ${b}\n${c}: ${d}` },
  cvlistitem: { max: 1, format: ([text]) => `\n• ${text}` },
  cvlistdoubleitem: { max: 2, format: ([a, b]) => `\n• ${a}\n• ${b}` },
  cvitemwithcomment: { max: 3, format: ([a, b, c]) => `\n${a}: ${b} ${c}` },
  cvlanguage: { max: 3, format: ([a, b, c]) => `\n${a}: ${b} ${c}` },
  cvskill: { max: 2, format: ([a, b]) => `\n${a}: ${b}` },
  cvhonor: { max: 4, format: (a) => `\n${a.filter(Boolean).join(', ')}` },
};

/** \cventry{dates}{title}{place}{city}{detail}{description}: one line, then the description underneath. */
function entry(args) {
  const filled = args.map((a) => a.trim());
  const last = filled.at(-1) ?? '';
  const hasDescription = filled.length > 1 && (last.includes('\n') || last.length > 80);
  const head = hasDescription ? filled.slice(0, -1) : filled;
  const [first, ...rest] = head.filter(Boolean);
  const line = [first, rest.join(', ')].filter(Boolean).join(' ');
  return `\n${line}${hasDescription ? `\n${last}` : ''}\n`;
}

function combine(base, mark) {
  return `${base}${mark}`.normalize('NFC');
}

/** Renders LaTeX to text. ctx holds the header lines, list nesting and the links found. */
function render(s, ctx, depth = 0) {
  if (depth > MAX_DEPTH) return '';
  let out = '';
  let i = 0;

  const group = (at) => readGroup(s, skipSpace(s, at));
  const sub = (text) => render(text, ctx, depth + 1);

  while (i < s.length) {
    const c = s[i];

    if (c === '\\') {
      const next = s[i + 1];
      if (next === undefined) break;

      if (/[A-Za-z@]/.test(next)) {
        WORD.lastIndex = i;
        const m = WORD.exec(s);
        const name = m[1];
        i = WORD.lastIndex;
        const r = command(name, s, i);
        out += r.text;
        i = Math.max(r.end, i);
        continue;
      }

      i += 2;
      switch (next) {
        case '\\': {
          if (s[i] === '*') i++;
          const opt = readOptional(s, i);
          if (opt) i = opt.end;
          out += '\n';
          break;
        }
        case '&': case '%': case '$': case '#': case '_': case '{': case '}': case '|':
          out += next;
          break;
        case ' ': case ',': case ';': case ':': case '>': case '<':
          out += ' ';
          break;
        case "'": case '`': case '"': case '^': case '~': case '=': case '.': {
          const at = skipSpace(s, i);
          const g = readGroup(s, at);
          const letter = g ? sub(g.content).trim()[0] : s[at];
          if (letter && /[A-Za-z]/.test(letter)) {
            out += combine(letter, ACCENT_SYMBOLS[next]);
            i = g ? g.end : at + 1;
          }
          break;
        }
        default:
          break; // \- \/ \! \@ \( \) \[ \] and anything else: no visible text
      }
      continue;
    }

    if (c === '\n' || c === '\r') {
      let j = i;
      let breaks = 0;
      while (j < s.length && (isSpace(s[j]))) {
        if (s[j] === '\n') breaks++;
        j++;
      }
      out += breaks >= 2 ? '\n' : ' ';
      i = j;
      continue;
    }
    if (c === '{' || c === '}' || c === '$' || c === '^' || c === '_') { i++; continue; }
    if (c === '~' || c === '&') { out += ' '; i++; continue; }
    if (c === '-' && s.startsWith('---', i)) { out += '-'; i += 3; continue; }
    if (c === '-' && s.startsWith('--', i)) { out += '-'; i += 2; continue; }
    if ((c === '`' && s[i + 1] === '`') || (c === "'" && s[i + 1] === "'")) { out += '"'; i += 2; continue; }
    out += c;
    i++;
  }
  return out;

  // Handles one \command whose name has just been read; `at` is the position after the name.
  function command(name, str, at) {
    const arg = () => group(at);

    if (name === 'begin') return begin(at);
    if (name === 'end') {
      const g = arg();
      if (!g) return { text: '', end: at };
      const env = g.content.trim();
      if (ctx.stack.length && ctx.stack.at(-1).name === env) ctx.stack.pop();
      return { text: env === 'document' ? '' : '\n', end: g.end };
    }
    if (name === 'item') {
      const opt = readOptional(str, skipSpace(str, at));
      const list = [...ctx.stack].reverse().find((e) => e.list);
      const bullet = !list || list.bullet;
      const label = opt ? sub(opt.content).trim() : '';
      return { text: `\n${label ? `${label} ` : bullet ? '• ' : ''}`, end: opt ? opt.end : at };
    }
    if (SECTION_COMMANDS.has(name)) {
      let k = at;
      const opt = readOptional(str, k);
      if (opt) k = opt.end;
      const g = group(k);
      return g ? { text: `\n${SECTION_MARK}\n${sub(g.content).trim()}\n`, end: g.end } : { text: '', end: k };
    }
    if (name === 'makecvtitle' || name === 'makecvheader' || name === 'maketitle') return { text: `\n${ctx.header}\n`, end: at };
    if (CV_COMMANDS[name]) {
      const { groups, end } = readGroups(str, at, CV_COMMANDS[name].max);
      return { text: CV_COMMANDS[name].format(groups.map((g) => sub(g).trim())), end };
    }
    if (name === 'href') {
      const { groups, end } = readGroups(str, at, 2);
      return { text: groups[1] != null ? sub(groups[1]) : '', end };
    }
    if (name === 'url') {
      const g = arg();
      return g ? { text: g.content.replace(/\\([%#&_$])/g, '$1'), end: g.end } : { text: '', end: at };
    }
    if (name === 'textcolor' || name === 'colorbox' || name === 'hyperlink' || name === 'hypertarget') {
      const { groups, end } = readGroups(str, at, 2);
      return { text: groups[1] != null ? sub(groups[1]) : '', end };
    }
    if (name === 'fcolorbox') {
      const { groups, end } = readGroups(str, at, 3);
      return { text: groups[2] != null ? sub(groups[2]) : '', end };
    }
    if (name === 'texorpdfstring') {
      const { groups, end } = readGroups(str, at, 2);
      return { text: groups[0] != null ? sub(groups[0]) : '', end };
    }
    if (name === 'raisebox') {
      let k = at;
      const first = group(k);
      if (first) k = first.end;
      let opt = readOptional(str, k);
      while (opt) { k = opt.end; opt = readOptional(str, k); }
      const body = group(k);
      return body ? { text: sub(body.content), end: body.end } : { text: '', end: k };
    }
    if (name === 'vskip' || name === 'hskip' || name === 'kern') {
      const dim = /\s*[-+]?[\d.]+\s*(?:pt|em|ex|in|cm|mm|bp|pc|sp)(?:\s+(?:plus|minus)\s*[-+]?[\d.]+\s*(?:pt|em|ex|fil+)?)*/y;
      dim.lastIndex = at;
      return { text: '', end: dim.exec(str) ? dim.lastIndex : at };
    }

    if (NEWLINE_COMMANDS.has(name)) return { text: '\n', end: at };
    if (SPACE_COMMANDS.has(name)) return { text: ' ', end: at };
    if (name in DROP_WITH_ARGS) {
      let k = at;
      let opt = readOptional(str, k);
      while (opt) { k = opt.end; opt = readOptional(str, k); }
      const { end } = readGroups(str, k, DROP_WITH_ARGS[name]);
      return { text: '', end };
    }
    if (STYLE_COMMANDS.has(name) || ICON_RE.test(name)) {
      const opt = ICON_RE.test(name) ? null : null;
      return { text: '', end: opt ? opt.end : at };
    }
    if (name in SYMBOLS && !(name in ACCENT_WORDS)) return { text: SYMBOLS[name], end: at };
    if (name in ACCENT_WORDS) {
      const g = group(at);
      const letter = g ? sub(g.content).trim()[0] : undefined;
      if (letter && /[A-Za-z]/.test(letter)) return { text: combine(letter, ACCENT_WORDS[name]), end: g.end };
    }

    // Unknown command: keep the text inside its braces (this covers \textbf, \emph, \underline and similar).
    let k = at;
    let opt = readOptional(str, k);
    while (opt) { k = opt.end; opt = readOptional(str, k); }
    const g = readGroup(str, k);
    if (g && k === at + (k - at)) return { text: sub(g.content), end: g.end };
    return { text: '', end: at };
  }

  function begin(at) {
    const g = group(at);
    if (!g) return { text: '', end: at };
    const env = g.content.trim();
    let k = g.end;

    if (env === 'document') return { text: '', end: k };

    if (env in ENV_ARGS) {
      let consumed = 0;
      for (;;) {
        k = skipSpace(s, k);
        const opt = readOptional(s, k);
        if (opt) { k = opt.end; continue; }
        const grp = consumed < ENV_ARGS[env] && readGroup(s, k);
        if (!grp) break;
        k = grp.end;
        consumed += 1;
      }
      ctx.stack.push({ name: env });
      return { text: '\n', end: k };
    }

    const opt = readOptional(s, skipSpace(s, k));
    if (opt) k = opt.end;
    if (LIST_ENVS.has(env)) {
      const noLabel = !!opt && /label\s*=\s*(?:\{\s*\}|(?=[,\]]|$))/.test(opt.content);
      ctx.stack.push({ name: env, list: true, bullet: !noLabel && env !== 'description' });
    } else {
      ctx.stack.push({ name: env });
    }
    return { text: '\n', end: k };
  }
}

// ---------- output ----------

function tidy(text) {
  const lines = text
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').trim())
    .filter((l) => l !== '' && l !== '•');

  const out = [];
  for (const line of lines) {
    if (line === SECTION_MARK) {
      if (out.length && out.at(-1) !== '') out.push(''); // one blank line before a heading, never doubled or leading
    } else {
      out.push(line);
    }
  }
  return out.join('\n').trim();
}

/** Finds \href links whose visible words hide the address, such as "LinkedIn" pointing at linkedin.com/in/you. */
function findHiddenLinks(body, ctx) {
  const hidden = new Set();
  const re = /\\href\s*\{/g;
  let m;
  while ((m = re.exec(body))) {
    const { groups } = readGroups(body, m.index + 5, 2);
    if (groups.length < 2) continue;
    const label = render(groups[1], { ...ctx, stack: [] }).toLowerCase();
    if (/linkedin\.com/i.test(groups[0]) && !label.includes('linkedin.com')) hidden.add('linkedin');
    if (/github\.com/i.test(groups[0]) && !label.includes('github.com')) hidden.add('github');
  }
  return [...hidden];
}

/**
 * Converts LaTeX source to plain text. Returns { text, info } where info describes the source
 * (missing Unicode mapping, columns, hidden links) for the scorer to report.
 */
export function latexToText(source) {
  const cleaned = stripComments(String(source ?? '').replace(/\r\n?/g, '\n').slice(0, MAX_SOURCE_CHARS));
  const { src, macros, envs } = extractDefinitions(cleaned);

  const docStart = src.search(/\\begin\s*\{document\}/);
  const preamble = docStart >= 0 ? src.slice(0, docStart) : '';
  let body = docStart >= 0 ? src.slice(docStart) : src;
  const docEnd = body.search(/\\end\s*\{document\}/);
  if (docEnd >= 0) body = body.slice(0, docEnd);

  const expanded = expandMacros(body, macros, envs);
  const header = readHeader(preamble).map((line) => tidy(render(line, { stack: [], header: '' }))).join('\n');
  const ctx = { stack: [], header };

  const text = tidy(render(expanded, ctx)).slice(0, MAX_OUTPUT_CHARS);
  return { text, info: readSourceInfo(cleaned, findHiddenLinks(expanded, ctx)) };
}
