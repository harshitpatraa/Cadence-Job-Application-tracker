import path from 'node:path';
import mammoth from 'mammoth';
import { extractText, getDocumentProxy } from 'unpdf';
import { ApiError } from '../../utils/ApiError.js';
import { latexToText } from './latex.js';
import { normalizeText } from './text.js';

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_PDF_PAGES = 10;
export const MAX_TEXT_CHARS = 30_000;

const unsupported = () =>
  ApiError.badRequest('Upload a PDF, DOCX, TEX or TXT file.', { code: 'UNSUPPORTED_FILE', errors: [{ field: 'resume', message: 'Upload a PDF, DOCX, TEX or TXT file.' }] });

const unreadable = (what) =>
  new ApiError(422, `We could not read this ${what}. It may be damaged or password protected. Try exporting it again.`, { code: 'UNREADABLE_FILE', errors: [{ field: 'resume', message: `Could not read this ${what}.` }] });

/** Decides the real file type from its first bytes. The name and MIME type come from the browser, so they are not trusted. */
export function detectFileType(buffer, originalName = '') {
  const ext = path.extname(originalName).toLowerCase();
  if (buffer.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  if (buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04 && ext === '.docx') return 'docx';
  // Plain text must look like text: control characters (other than tab and line breaks) mean it is a binary file.
  const looksLikeText = !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(buffer.subarray(0, 2048).toString('latin1'));
  if (['.tex', '.latex'].includes(ext) && looksLikeText) return 'tex';
  if (['.txt', '.md'].includes(ext) && looksLikeText) return 'txt';
  return null;
}

/** Turns an uploaded file into plain text. Returns { text, fileType, pages, sourceInfo }. */
export async function extractResumeText({ buffer, originalName }) {
  const fileType = detectFileType(buffer, originalName);
  if (!fileType) throw unsupported();

  let text;
  let pages = null;
  let sourceInfo = null;

  try {
    if (fileType === 'pdf') {
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      pages = pdf.numPages;
      if (pages > MAX_PDF_PAGES) {
        throw ApiError.badRequest(`This PDF has ${pages} pages. Resumes should be ${MAX_PDF_PAGES} pages or fewer.`, { code: 'TOO_MANY_PAGES', errors: [{ field: 'resume', message: 'Too many pages.' }] });
      }
      ({ text } = await extractText(pdf, { mergePages: true }));
    } else if (fileType === 'docx') {
      ({ value: text } = await mammoth.extractRawText({ buffer }));
    } else if (fileType === 'tex') {
      // LaTeX source is converted without compiling it; nothing in the file is run or included from disk.
      ({ text, info: sourceInfo } = latexToText(buffer.toString('utf8')));
    } else {
      text = buffer.toString('utf8');
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw unreadable(fileType === 'pdf' ? 'PDF' : fileType === 'docx' ? 'Word file' : 'file');
  }

  return { text: normalizeText(text).slice(0, MAX_TEXT_CHARS), fileType, pages, sourceInfo };
}

/** A safe display name: no folders, no control characters, limited length. */
export function cleanFileName(name) {
  return path.basename(String(name ?? '')).replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 120) || 'resume';
}
