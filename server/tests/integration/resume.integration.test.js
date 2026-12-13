// Resume checker end to end against a real MongoDB. Runs only when MONGO_URI_TEST is set (see api.integration.test.js).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { Client, dbUriFor, signUp } from './helpers.js';

const URI = process.env.MONGO_URI_TEST && dbUriFor(process.env.MONGO_URI_TEST, 'resume');
const skip = process.env.MONGO_URI_TEST ? false : 'set MONGO_URI_TEST to run the integration tests';

const fixture = (name) => readFileSync(new URL(`../fixtures/${name}`, import.meta.url));
const MIME = { tex: 'application/x-tex', pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', txt: 'text/plain' };

/** Builds multipart form data like a browser would. */
function formWith({ file, name, text, ...fields }) {
  const form = new FormData();
  if (file) form.append('resume', new Blob([file], { type: MIME[name.split('.').pop()] ?? 'application/octet-stream' }), name);
  if (text) form.append('text', text);
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  return form;
}

describe('Resume checker API', { skip }, () => {
  let base;
  let server;
  let mongoose;
  const jd = fixture('job-description.txt').toString('utf8');
  const goodText = fixture('good-resume.txt').toString('utf8');

  before(async () => {
    Object.assign(process.env, {
      NODE_ENV: 'test',
      MONGO_URI: URI,
      JWT_ACCESS_SECRET: 'resume-access-secret-0123456789',
      JWT_REFRESH_SECRET: 'resume-refresh-secret-0123456789',
      AUTH_RATE_LIMIT_MAX: '10000',
      API_RATE_LIMIT_MAX: '10000',
      RESUME_RATE_LIMIT_MAX: '10000',
    });
    mongoose = (await import('mongoose')).default;
    if (process.env.TEST_DB_NO_COLLATION) mongoose.Query.prototype.collation = function noCollation() { return this; };
    await mongoose.connect(URI);
    await mongoose.connection.dropDatabase();
    const { default: app } = await import('../../src/app.js');
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    server?.close();
    await mongoose?.disconnect();
  });

  it('requires sign-in, before any upload is read', async () => {
    const res = await new Client(base).form('/api/resume-checks', formWith({ file: fixture('good-resume.pdf'), name: 'cv.pdf' }));
    assert.equal(res.status, 401);
    assert.equal((await new Client(base).get('/api/resume-checks')).status, 401);
  });

  describe('scoring', () => {
    let client;
    before(async () => {
      client = (await signUp(base, 'Score User')).client;
    });

    it('scores pasted text', async () => {
      const res = await client.post('/api/resume-checks', { text: goodText });
      assert.equal(res.status, 201);
      const check = res.data.check;
      assert.equal(check.fileType, 'paste');
      assert.equal(check.fileName, null);
      assert.ok(check.score >= 85);
      assert.equal(check.label, 'Excellent');
      assert.deepEqual(check.result.categories.map((c) => c.id), ['sections', 'contact', 'content', 'format']);
      assert.equal('resumeText' in check, false); // the saved resume text is never sent back
      assert.equal('user' in check, false);
    });

    it('reads PDF, DOCX and TXT uploads and reports the same result for each', async () => {
      const scores = [];
      for (const name of ['good-resume.pdf', 'good-resume.docx', 'good-resume.txt']) {
        const res = await client.form('/api/resume-checks', formWith({ file: fixture(name), name, jobDescription: jd }));
        assert.equal(res.status, 201, name);
        assert.equal(res.data.check.fileName, name);
        assert.equal(res.data.check.fileType, name.split('.').pop());
        assert.equal(res.data.check.result.usedJobDescription, true);
        scores.push(res.data.check.score);
      }
      assert.ok(Math.max(...scores) - Math.min(...scores) <= 3, scores.join(', '));
    });

    it('records PDF page counts and compares against the job description', async () => {
      const res = await client.form('/api/resume-checks', formWith({ file: fixture('good-resume.pdf'), name: 'cv.pdf', jobDescription: jd, jobTitle: 'Backend Intern' }));
      const check = res.data.check;
      assert.equal(check.pages, 1);
      assert.equal(check.jobTitle, 'Backend Intern');
      const { keywords } = check.result;
      assert.ok(keywords.matched.some((k) => k.term === 'Node.js'));
      assert.ok(keywords.missing.some((k) => k.term === 'Kubernetes'));
      assert.ok(check.result.issues.some((i) => i.id === 'missing-optional'));
    });

    it('flags a picture-only PDF as unreadable', async () => {
      const res = await client.form('/api/resume-checks', formWith({ file: fixture('image-only.pdf'), name: 'scan.pdf' }));
      assert.equal(res.status, 201);
      assert.ok(res.data.check.score <= 15);
      assert.equal(res.data.check.result.issues[0].id, 'unreadable');
    });

    it('stores a clean file name', async () => {
      const res = await client.form('/api/resume-checks', formWith({ file: fixture('good-resume.txt'), name: '../../my cv.txt' }));
      assert.equal(res.status, 201);
      assert.equal(res.data.check.fileName, 'my cv.txt');
    });

    it('answers a malformed upload with a 400, not a server error', async () => {
      const res = await client.form('/api/resume-checks', formWith({ file: fixture('good-resume.txt'), name: 'bad\u0001name.txt' }));
      assert.equal(res.status, 400);
      assert.equal(res.body.code, 'BAD_UPLOAD');
    });
  });

  describe('LaTeX resumes', () => {
    let client;
    before(async () => {
      client = (await signUp(base, 'Latex User')).client;
    });
    const upload = (name, extra = {}) => client.form('/api/resume-checks', formWith({ file: fixture(name), name, ...extra }));

    it('converts an uploaded .tex file and scores it', async () => {
      const res = await upload('jake-resume.tex', { jobDescription: jd });
      assert.equal(res.status, 201);
      const check = res.data.check;
      assert.equal(check.fileType, 'tex');
      assert.equal(check.fileName, 'jake-resume.tex');
      assert.equal(check.pages, null);
      assert.ok(check.score >= 80, `score ${check.score}`);
      assert.equal(check.result.source.type, 'latex');
      assert.ok(check.result.keywords.matched.some((k) => k.term === 'Node.js'));
      assert.ok(check.result.sections.found.includes('projects'));
      assert.equal('sourceInfo' in check, false);
      assert.equal('resumeText' in check, false);
    });

    it('reports problems that only the LaTeX source can show', async () => {
      const ids = (await upload('moderncv-resume.tex')).data.check.result.issues.map((i) => i.id);
      assert.ok(ids.includes('latex-unicode'));
      const jakeIds = (await upload('jake-resume.tex')).data.check.result.issues.map((i) => i.id);
      assert.ok(!jakeIds.includes('latex-unicode'));
      const columns = (await upload('twocolumn-resume.tex')).data.check.result.issues.map((i) => i.id);
      assert.ok(columns.includes('latex-columns'));
    });

    it('converts pasted LaTeX source too', async () => {
      const res = await client.post('/api/resume-checks', { text: fixture('simple-resume.tex').toString('utf8') });
      assert.equal(res.status, 201);
      assert.equal(res.data.check.fileType, 'tex');
      assert.equal(res.data.check.fileName, null);
      assert.ok(res.data.check.score >= 80);
      assert.equal(res.data.check.result.source.type, 'latex');
    });

    it('does not treat ordinary pasted text as LaTeX', async () => {
      const res = await client.post('/api/resume-checks', { text: goodText });
      assert.equal(res.data.check.fileType, 'paste');
      assert.equal(res.data.check.result.source, null);
    });

    it('keeps the LaTeX advice when the saved resume is checked against another job', async () => {
      const first = (await upload('moderncv-resume.tex')).data.check;
      const again = await client.post(`/api/resume-checks/${first.id}/rescore`, { jobDescription: jd });
      assert.equal(again.status, 201);
      assert.equal(again.data.check.fileType, 'tex');
      assert.equal(again.data.check.result.source.type, 'latex');
      assert.ok(again.data.check.result.issues.some((i) => i.id === 'latex-unicode'));
      assert.equal(again.data.check.result.usedJobDescription, true);
    });

    it('explains a .tex file that has no resume content', async () => {
      const res = await client.form('/api/resume-checks', formWith({ file: Buffer.from('\\documentclass{article}\\begin{document}\\input{resume-body}\\end{document}'), name: 'stub.tex' }));
      assert.equal(res.status, 201);
      assert.ok(res.data.check.score <= 15);
      assert.equal(res.data.check.result.issues[0].id, 'unreadable');
    });

    it('rejects a binary file with a .tex name', async () => {
      const res = await client.form('/api/resume-checks', formWith({ file: Buffer.from([0, 1, 2, 3, 4, 5]), name: 'fake.tex' }));
      assert.equal(res.status, 400);
      assert.equal(res.body.code, 'UNSUPPORTED_FILE');
    });
  });

  describe('input checks', () => {
    let client;
    before(async () => {
      client = (await signUp(base, 'Input User')).client;
    });

    it('needs a resume', async () => {
      const res = await client.post('/api/resume-checks', { jobTitle: 'No resume here' });
      assert.equal(res.status, 400);
      assert.equal(res.body.code, 'RESUME_REQUIRED');
    });

    it('rejects unsupported and disguised files', async () => {
      const exe = await client.form('/api/resume-checks', formWith({ file: Buffer.from('MZ\x90\x00 program bytes'), name: 'resume.pdf' }));
      assert.equal(exe.status, 400);
      assert.equal(exe.body.code, 'UNSUPPORTED_FILE');
      const html = await client.form('/api/resume-checks', formWith({ file: Buffer.from('<html>hi</html>'), name: 'resume.html' }));
      assert.equal(html.status, 400);
      const fakeText = await client.form('/api/resume-checks', formWith({ file: Buffer.from([1, 2, 3, 4, 5]), name: 'resume.txt' }));
      assert.equal(fakeText.status, 400);
    });

    it('rejects damaged PDFs and PDFs with too many pages', async () => {
      const damaged = await client.form('/api/resume-checks', formWith({ file: Buffer.from('%PDF-1.4 not really'), name: 'bad.pdf' }));
      assert.equal(damaged.status, 422);
      assert.equal(damaged.body.code, 'UNREADABLE_FILE');
      const long = await client.form('/api/resume-checks', formWith({ file: fixture('eleven-pages.pdf'), name: 'long.pdf' }));
      assert.equal(long.status, 400);
      assert.equal(long.body.code, 'TOO_MANY_PAGES');
    });

    it('rejects files over 5 MB', async () => {
      const big = Buffer.alloc(6 * 1024 * 1024, 'a');
      const res = await client.form('/api/resume-checks', formWith({ file: big, name: 'huge.txt' }));
      assert.equal(res.status, 413);
      assert.equal(res.body.code, 'FILE_TOO_LARGE');
    });

    it('rejects uploads in the wrong field or with several files', async () => {
      const wrongField = new FormData();
      wrongField.append('file', new Blob(['hello']), 'a.txt');
      assert.equal((await client.form('/api/resume-checks', wrongField)).body.code, 'BAD_UPLOAD');
      const two = formWith({ file: fixture('good-resume.txt'), name: 'a.txt' });
      two.append('resume', new Blob(['x']), 'b.txt');
      assert.equal((await client.form('/api/resume-checks', two)).status, 400);
    });

    it('validates the other fields', async () => {
      assert.equal((await client.post('/api/resume-checks', { text: goodText, application: 'not-an-id' })).status, 400);
      assert.equal((await client.post('/api/resume-checks', { text: goodText, jobDescription: 'x'.repeat(10_001) })).status, 400);
      assert.equal((await client.post('/api/resume-checks', { text: 'x'.repeat(30_001) })).status, 400);
      assert.equal((await client.post('/api/resume-checks', { text: goodText, jobTitle: '', jobDescription: '' })).status, 201); // blanks are fine
    });
  });

  describe('history, privacy and cleanup', () => {
    let alice;
    let bob;
    let aliceApp;
    let first;

    before(async () => {
      alice = (await signUp(base, 'Alice H')).client;
      bob = (await signUp(base, 'Bob H')).client;
      aliceApp = (await alice.post('/api/applications', { company: 'Acme', role: 'SDE Intern' })).data.application;
      first = (await alice.post('/api/resume-checks', { text: goodText, jobDescription: jd, jobTitle: 'SDE', application: aliceApp.id })).data.check;
    });

    it('links a check to your own application only', async () => {
      assert.equal(first.application.company, 'Acme');
      const bobsTry = await bob.post('/api/resume-checks', { text: goodText, application: aliceApp.id });
      assert.equal(bobsTry.status, 404);
    });

    it('lists newest first, as summaries, with pagination', async () => {
      for (let i = 0; i < 3; i++) await alice.post('/api/resume-checks', { text: goodText, jobTitle: `Role ${i}` });
      const page1 = (await alice.get('/api/resume-checks?limit=3')).data;
      assert.equal(page1.items.length, 3);
      assert.equal(page1.items[0].jobTitle, 'Role 2');
      assert.equal(page1.pagination.total, 4);
      assert.equal(page1.pagination.totalPages, 2);
      for (const item of page1.items) {
        assert.equal('result' in item, false);
        assert.equal('jobDescription' in item, false);
        assert.equal('resumeText' in item, false);
        assert.equal(typeof item.score, 'number');
      }
      assert.equal((await alice.get('/api/resume-checks?limit=3&page=2')).data.items.length, 1);
      assert.equal((await alice.get('/api/resume-checks?limit=500')).status, 400);
    });

    it('returns one check in full, without the saved text', async () => {
      const res = await alice.get(`/api/resume-checks/${first.id}`);
      assert.equal(res.status, 200);
      assert.ok(res.data.check.result.keywords.matched.length > 0);
      assert.equal(res.data.check.jobDescription.includes('Backend Developer Intern'), true);
      assert.equal('resumeText' in res.data.check, false);
      assert.equal((await alice.get('/api/resume-checks/not-an-id')).status, 404);
    });

    it('keeps checks private', async () => {
      assert.equal((await bob.get(`/api/resume-checks/${first.id}`)).status, 404);
      assert.equal((await bob.delete(`/api/resume-checks/${first.id}`)).status, 404);
      assert.equal((await bob.post(`/api/resume-checks/${first.id}/rescore`, { jobDescription: jd })).status, 404);
      assert.equal((await bob.get('/api/resume-checks')).data.pagination.total, 0);
    });

    it('re-checks a saved resume against another job without uploading again', async () => {
      const pdf = (await alice.form('/api/resume-checks', formWith({ file: fixture('good-resume.pdf'), name: 'cv.pdf' }))).data.check;
      const otherJob = 'Mobile Developer. Requirements: Kotlin and Swift. Experience with Flutter and Dart. Must know Kotlin, Swift, Android.';
      const res = await alice.post(`/api/resume-checks/${pdf.id}/rescore`, { jobDescription: otherJob, jobTitle: 'Mobile Dev', application: aliceApp.id });
      assert.equal(res.status, 201);
      const again = res.data.check;
      assert.notEqual(again.id, pdf.id);
      assert.equal(again.fileName, 'cv.pdf');
      assert.equal(again.pages, 1);
      assert.equal(again.jobTitle, 'Mobile Dev');
      assert.ok(again.score < pdf.score, 'a job asking for skills the resume lacks should score lower');
      assert.ok(again.result.keywords.missing.some((k) => k.term === 'Kotlin'));
      assert.equal('resumeText' in again, false);
      assert.equal((await alice.post(`/api/resume-checks/${pdf.id}/rescore`, { application: 'zzz' })).status, 400);
    });

    it('deletes a check', async () => {
      const made = (await alice.post('/api/resume-checks', { text: goodText })).data.check;
      assert.equal((await alice.delete(`/api/resume-checks/${made.id}`)).status, 200);
      assert.equal((await alice.get(`/api/resume-checks/${made.id}`)).status, 404);
    });

    it('keeps the check but drops the link when its application is deleted', async () => {
      const app = (await alice.post('/api/applications', { company: 'Gone Co', role: 'Dev' })).data.application;
      const check = (await alice.post('/api/resume-checks', { text: goodText, application: app.id })).data.check;
      assert.equal(check.application.company, 'Gone Co');
      await alice.delete(`/api/applications/${app.id}`);
      const after = (await alice.get(`/api/resume-checks/${check.id}`)).data.check;
      assert.equal(after.application, null);
      assert.ok(after.score > 0);
    });
  });
});
