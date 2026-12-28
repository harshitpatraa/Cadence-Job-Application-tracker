// End-to-end tests against a real MongoDB. They only run when MONGO_URI_TEST is set, for example:
//   MONGO_URI_TEST=mongodb://127.0.0.1:27017/cadence_test npm test
// WARNING: the database named in MONGO_URI_TEST is wiped at the start of the run.
// Databases that do not support collation (for example FerretDB) can run the rest with TEST_DB_NO_COLLATION=1,
// and ones without atomic single-document updates also need TEST_DB_NON_ATOMIC=1.

import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { SMTPServer } from 'smtp-server';
import { simpleParser } from 'mailparser';
import { Client, dbUriFor, hoursFromNow, signUp, uniqueEmail } from './helpers.js';

const URI = process.env.MONGO_URI_TEST && dbUriFor(process.env.MONGO_URI_TEST, 'api');
const skip = process.env.MONGO_URI_TEST ? false : 'set MONGO_URI_TEST to run the integration tests';
const SMTP_PORT = 2526;

describe('API integration', { skip }, () => {
  let base;
  let server;
  let smtp;
  let mongoose;
  let Application;
  const mails = [];

  before(async () => {
    Object.assign(process.env, {
      NODE_ENV: 'test',
      MONGO_URI: URI,
      JWT_ACCESS_SECRET: 'integration-access-secret-0123456789',
      JWT_REFRESH_SECRET: 'integration-refresh-secret-0123456789',
      CLIENT_URL: 'http://localhost:5173',
      SMTP_HOST: '127.0.0.1',
      SMTP_PORT: String(SMTP_PORT),
      SMTP_USER: 'cadence@example.com',
      SMTP_PASS: 'secret',
      EMAIL_FROM: 'Cadence <cadence@example.com>',
      AUTH_RATE_LIMIT_MAX: '10000', // the suite signs up many people from one address
      API_RATE_LIMIT_MAX: '10000',
    });

    smtp = new SMTPServer({
      authOptional: false,
      allowInsecureAuth: true,
      disabledCommands: ['STARTTLS'],
      onAuth: (auth, _s, cb) => (auth.password === 'secret' ? cb(null, { user: 1 }) : cb(new Error('bad credentials'))),
      onData: (stream, _s, cb) => simpleParser(stream).then((m) => (mails.push(m), cb())),
    });
    await new Promise((resolve) => smtp.listen(SMTP_PORT, '127.0.0.1', resolve));

    mongoose = (await import('mongoose')).default;
    if (process.env.TEST_DB_NO_COLLATION) mongoose.Query.prototype.collation = function noCollation() { return this; };
    await mongoose.connect(URI);
    await mongoose.connection.dropDatabase();
    ({ Application } = await import('../../src/models/Application.js'));

    const { default: app } = await import('../../src/app.js');
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    server?.close();
    smtp?.close();
    await mongoose?.disconnect();
  });

  describe('auth', () => {
    const credentials = { name: 'Asha Rao', email: uniqueEmail('asha'), password: 'Password123' };
    const client = () => new Client(base);

    it('registers, sets httpOnly cookies and never returns the password hash', async () => {
      const c = client();
      const res = await c.post('/api/auth/register', credentials);
      assert.equal(res.status, 201);
      assert.equal(res.data.user.email, credentials.email);
      assert.equal('passwordHash' in res.data.user, false);
      assert.equal('refreshTokens' in res.data.user, false);
      const cookies = res.headers.getSetCookie().join('\n');
      assert.match(cookies, /accessToken=.*HttpOnly/i);
      assert.match(cookies, /refreshToken=.*HttpOnly/i);
    });

    it('rejects a duplicate email', async () => {
      const res = await client().post('/api/auth/register', credentials);
      assert.equal(res.status, 409);
      assert.equal(res.body.code, 'EMAIL_TAKEN');
    });

    it('rejects a weak password with field errors', async () => {
      const res = await client().post('/api/auth/register', { name: 'X Y', email: uniqueEmail(), password: 'short' });
      assert.equal(res.status, 400);
      assert.equal(res.body.code, 'VALIDATION_ERROR');
      assert.ok(res.body.errors.some((e) => e.field === 'password'));
    });

    it('logs in with the right password only', async () => {
      const bad = await client().post('/api/auth/login', { email: credentials.email, password: 'Wrong12345' });
      assert.equal(bad.status, 401);
      assert.equal(bad.body.code, 'INVALID_CREDENTIALS');

      const unknown = await client().post('/api/auth/login', { email: uniqueEmail('nobody'), password: 'Password123' });
      assert.equal(unknown.status, 401);
      assert.equal(unknown.body.message, bad.body.message); // does not reveal which emails exist

      const c = client();
      assert.equal((await c.post('/api/auth/login', { email: credentials.email, password: credentials.password })).status, 200);
      assert.equal((await c.get('/api/auth/me')).data.user.email, credentials.email);
    });

    it('protects /me', async () => {
      assert.equal((await client().get('/api/auth/me')).status, 401);
    });

    it('rotates refresh tokens and revokes everything if an old one is replayed', async () => {
      const c = client();
      await c.post('/api/auth/login', { email: credentials.email, password: credentials.password });
      const oldRefresh = c.cookies.get('refreshToken');

      assert.equal((await c.post('/api/auth/refresh')).status, 200);
      const newRefresh = c.cookies.get('refreshToken');
      assert.notEqual(newRefresh, oldRefresh);

      const thief = c.withCookies({ refreshToken: oldRefresh });
      const replay = await thief.post('/api/auth/refresh');
      assert.equal(replay.status, 401);
      assert.equal(replay.body.code, 'REFRESH_REUSED');

      // The legitimate session was revoked too.
      assert.equal((await c.post('/api/auth/refresh')).status, 401);
    });

    it('logs out by revoking the refresh token', async () => {
      const c = client();
      await c.post('/api/auth/login', { email: credentials.email, password: credentials.password });
      const refresh = c.cookies.get('refreshToken');
      assert.equal((await c.post('/api/auth/logout')).status, 200);
      assert.equal((await c.withCookies({ refreshToken: refresh }).post('/api/auth/refresh')).status, 401);
    });
  });

  describe('applications', () => {
    let alice;
    let bob;

    before(async () => {
      alice = (await signUp(base, 'Alice A')).client;
      bob = (await signUp(base, 'Bob B')).client;
    });

    const add = (client, body) => client.post('/api/applications', { company: 'Acme', role: 'SDE Intern', ...body });

    it('requires sign-in', async () => {
      assert.equal((await new Client(base).get('/api/applications')).status, 401);
    });

    it('creates with defaults and records the first status', async () => {
      const res = await add(alice, {});
      assert.equal(res.status, 201);
      const a = res.data.application;
      assert.equal(a.status, 'Applied');
      assert.equal(a.jobType, 'Internship');
      assert.equal(a.statusHistory.length, 1);
      assert.equal('user' in a, false);
    });

    it('validates input', async () => {
      assert.equal((await alice.post('/api/applications', { company: '', role: 'x' })).status, 400);
      assert.equal((await add(alice, { link: 'javascript:alert(1)' })).status, 400);
      assert.equal((await add(alice, { status: 'Ghosted' })).status, 400);
    });

    it('lists with pagination, search, filters and sorting', async () => {
      const carol = (await signUp(base, 'Carol C')).client;
      const names = ['Zeta', 'alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Eta'];
      for (const [i, company] of names.entries()) {
        await add(carol, { company, role: 'Dev', status: i < 3 ? 'Interview' : 'Applied', location: i === 0 ? 'Pune' : 'Delhi' });
      }

      const page1 = await carol.get('/api/applications?limit=3&page=1&sortBy=company&sortDir=asc');
      assert.equal(page1.status, 200);
      if (!process.env.TEST_DB_NO_COLLATION) {
        assert.deepEqual(page1.data.items.map((a) => a.company), ['alpha', 'Beta', 'Delta']); // case-insensitive sort
      }
      assert.deepEqual(page1.data.pagination, { page: 1, limit: 3, total: 7, totalPages: 3, hasNext: true, hasPrev: false });

      // Walking every page returns each application exactly once.
      const seen = [];
      for (let page = 1; page <= 3; page++) {
        const res = await carol.get(`/api/applications?limit=3&page=${page}&sortBy=company&sortDir=asc`);
        seen.push(...res.data.items.map((a) => a.id));
      }
      assert.equal(new Set(seen).size, 7);
      assert.equal((await carol.get('/api/applications?limit=3&page=3&sortBy=company&sortDir=asc')).data.pagination.hasNext, false);

      assert.equal((await carol.get('/api/applications?status=Interview')).data.pagination.total, 3);
      assert.deepEqual((await carol.get('/api/applications?q=pune')).data.items.map((a) => a.company), ['Zeta']);
      assert.equal((await carol.get('/api/applications?q=' + encodeURIComponent('.*'))).data.pagination.total, 0); // regex is escaped
      assert.equal((await carol.get('/api/applications?limit=500')).status, 400);
      assert.equal((await carol.get('/api/applications?sortBy=passwordHash')).status, 400);
    });

    it('keeps each person’s data private', async () => {
      const mine = (await add(alice, { company: 'Private Co' })).data.application;
      assert.equal((await bob.get(`/api/applications/${mine.id}`)).status, 404);
      assert.equal((await bob.patch(`/api/applications/${mine.id}`, { notes: 'hacked' })).status, 404);
      assert.equal((await bob.delete(`/api/applications/${mine.id}`)).status, 404);
      assert.equal((await bob.get('/api/applications?q=Private')).data.pagination.total, 0);
      assert.equal((await alice.get(`/api/applications/${mine.id}`)).status, 200);
      assert.equal((await alice.get('/api/applications/not-an-id')).status, 404);
    });

    it('updates partially, tracks stage changes and clears fields with null', async () => {
      const a = (await add(alice, { notes: 'first', salary: '₹30k' })).data.application;
      const res = await alice.patch(`/api/applications/${a.id}`, { status: 'Interview', notes: '' });
      assert.equal(res.status, 200);
      assert.equal(res.data.application.status, 'Interview');
      assert.equal(res.data.application.notes, null);
      assert.equal(res.data.application.salary, '₹30k');
      assert.deepEqual(res.data.application.statusHistory.map((s) => s.status), ['Applied', 'Interview']);

      await alice.patch(`/api/applications/${a.id}`, { notes: 'again' }); // not a stage change
      const after = (await alice.get(`/api/applications/${a.id}`)).data.application;
      assert.equal(after.statusHistory.length, 2);

      assert.equal((await alice.patch(`/api/applications/${a.id}`, {})).status, 400);
    });

    it('deletes', async () => {
      const a = (await add(alice, { company: 'Gone Inc' })).data.application;
      assert.equal((await alice.delete(`/api/applications/${a.id}`)).status, 200);
      assert.equal((await alice.get(`/api/applications/${a.id}`)).status, 404);
    });

    it('summarises counts for the dashboard', async () => {
      const dana = (await signUp(base, 'Dana D')).client;
      await add(dana, { status: 'Applied', appliedDate: new Date().toISOString().slice(0, 10) });
      await add(dana, { status: 'Interview' });
      await add(dana, { status: 'Offer' });
      await add(dana, { status: 'Rejected' });
      const s = (await dana.get('/api/applications/stats')).data;
      assert.equal(s.total, 4);
      assert.equal(s.inProgress, 2);
      assert.equal(s.interviews, 1);
      assert.equal(s.offers, 1);
      assert.equal(s.appliedThisWeek, 1);
      assert.equal(s.byStatus.Rejected, 1);
    });
  });

  describe('kanban board', () => {
    let client;
    let other;
    const board = async () => (await client.get('/api/applications/board')).data.columns;
    const names = async (status) => (await board())[status].map((c) => c.company);
    const create = async (company, status = 'Applied') =>
      (await client.post('/api/applications', { company, role: 'Dev', status })).data.application;

    before(async () => {
      client = (await signUp(base, 'Board User')).client;
      other = (await signUp(base, 'Other User')).client;
    });

    it('puts new cards at the top of their column', async () => {
      await create('A');
      await create('B');
      await create('C');
      assert.deepEqual(await names('Applied'), ['C', 'B', 'A']);
    });

    it('gives older applications without an order a stable position', async () => {
      const dana = (await signUp(base, 'Legacy User')).client;
      const { user } = (await dana.get('/api/auth/me')).data;
      await Application.collection.insertMany(
        ['Old1', 'Old2', 'Old3'].map((company, i) => ({
          user: new mongoose.Types.ObjectId(user.id), company, role: 'Dev', status: 'Applied', statusHistory: [],
          createdAt: new Date(), updatedAt: new Date(Date.now() - i * 1000),
        }))
      );
      const first = (await dana.get('/api/applications/board')).data.columns.Applied;
      assert.deepEqual(first.map((c) => c.company), ['Old1', 'Old2', 'Old3']); // newest activity first
      assert.ok(first.every((c) => typeof c.order === 'number'));
      const second = (await dana.get('/api/applications/board')).data.columns.Applied;
      assert.deepEqual(second.map((c) => c.id), first.map((c) => c.id)); // stable on reload
    });

    it('reorders inside a column and keeps the order', async () => {
      const cards = (await board()).Applied; // C, B, A
      const [c, b, a] = cards;
      const res = await client.patch(`/api/applications/${a.id}/move`, { status: 'Applied', prevId: c.id, nextId: b.id });
      assert.equal(res.status, 200);
      assert.deepEqual(await names('Applied'), ['C', 'A', 'B']);
    });

    it('moves to another column, records history and handles an empty target', async () => {
      const [first] = (await board()).Applied;
      const res = await client.patch(`/api/applications/${first.id}/move`, { status: 'Offer', prevId: null, nextId: null });
      assert.equal(res.status, 200);
      assert.equal(res.data.application.status, 'Offer');
      assert.deepEqual(res.data.application.statusHistory.map((s) => s.status), ['Applied', 'Offer']);
      assert.deepEqual(await names('Offer'), [first.company]);
    });

    it('drops at the top and bottom of a populated column', async () => {
      const one = await create('Top1', 'Assessment');
      const two = await create('Top2', 'Assessment');
      const three = await create('Top3', 'Assessment'); // Top3, Top2, Top1
      await client.patch(`/api/applications/${three.id}/move`, { status: 'Assessment', prevId: one.id, nextId: null }); // to bottom
      assert.deepEqual(await names('Assessment'), ['Top2', 'Top1', 'Top3']);
      await client.patch(`/api/applications/${three.id}/move`, { status: 'Assessment', prevId: null, nextId: two.id }); // to top
      assert.deepEqual(await names('Assessment'), ['Top3', 'Top2', 'Top1']);
    });

    it('renumbers the column when there is no room between two cards', async () => {
      const x = await create('X', 'Final Round');
      const y = await create('Y', 'Final Round');
      const z = await create('Z', 'Final Round');
      const mover = await create('Mover', 'Final Round');
      // Squeeze X and Y together so the midpoint cannot be told apart from either.
      await Application.collection.updateOne({ _id: new mongoose.Types.ObjectId(y.id) }, { $set: { order: 5 } });
      await Application.collection.updateOne({ _id: new mongoose.Types.ObjectId(x.id) }, { $set: { order: 5 + 1e-9 } });
      await Application.collection.updateOne({ _id: new mongoose.Types.ObjectId(z.id) }, { $set: { order: 99 } });
      await Application.collection.updateOne({ _id: new mongoose.Types.ObjectId(mover.id) }, { $set: { order: 200 } });
      assert.deepEqual(await names('Final Round'), ['Y', 'X', 'Z', 'Mover']);

      const res = await client.patch(`/api/applications/${mover.id}/move`, { status: 'Final Round', prevId: y.id, nextId: x.id });
      assert.equal(res.status, 200);
      const column = (await board())['Final Round'];
      assert.deepEqual(column.map((c) => c.company), ['Y', 'Mover', 'X', 'Z']);
      const orders = column.map((c) => c.order);
      assert.deepEqual([...orders].sort((p, q) => p - q), orders); // strictly increasing
      assert.equal(new Set(orders).size, orders.length);
    });

    it('rejects a move whose neighbours are not in the target column or belong to someone else', async () => {
      const mine = await create('Mine', 'Applied');
      const wrongColumn = (await board()).Offer[0];
      assert.equal((await client.patch(`/api/applications/${mine.id}/move`, { status: 'Applied', prevId: wrongColumn.id })).body.code, 'BOARD_STALE');
      assert.equal((await client.patch(`/api/applications/${mine.id}/move`, { status: 'Applied', prevId: mine.id })).status, 409);

      const theirs = (await other.post('/api/applications', { company: 'Theirs', role: 'Dev' })).data.application;
      assert.equal((await client.patch(`/api/applications/${mine.id}/move`, { status: 'Applied', prevId: theirs.id })).status, 409);
      assert.equal((await other.patch(`/api/applications/${mine.id}/move`, { status: 'Offer' })).status, 404);
      assert.equal((await client.patch(`/api/applications/${mine.id}/move`, { status: 'Nope' })).status, 400);
    });

    it('filters the board', async () => {
      assert.deepEqual(await Promise.all([(await client.get('/api/applications/board?q=Top1')).data.total]), [1]);
    });
  });

  describe('interviews', () => {
    let client;
    let other;
    let application;

    before(async () => {
      client = (await signUp(base, 'Interview User')).client;
      other = (await signUp(base, 'Someone Else')).client;
      application = (await client.post('/api/applications', { company: 'Initech', role: 'SDE' })).data.application;
    });

    const schedule = (body) =>
      client.post('/api/interviews', { application: application.id, round: 'Technical 1', scheduledAt: hoursFromNow(48), ...body });

    it('schedules an interview and returns the application summary', async () => {
      const res = await schedule({ type: 'Technical', meetingLink: 'https://meet.example.com/abc' });
      assert.equal(res.status, 201);
      assert.equal(res.data.interview.application.company, 'Initech');
      assert.equal(res.data.interview.status, 'Scheduled');
      assert.equal('reminderSentAt' in res.data.interview, false);
    });

    it('validates input and ownership', async () => {
      assert.equal((await schedule({ scheduledAt: 'sometime' })).status, 400);
      assert.equal((await schedule({ meetingLink: 'javascript:1' })).status, 400);
      const foreign = await other.post('/api/interviews', { application: application.id, round: 'R1', scheduledAt: hoursFromNow(5) });
      assert.equal(foreign.status, 404);
      assert.equal((await client.post('/api/interviews', { application: 'zzz', round: 'R1', scheduledAt: hoursFromNow(5) })).status, 400);
    });

    it('splits upcoming and past, soonest first', async () => {
      const dana = (await signUp(base, 'Split User')).client;
      const app = (await dana.post('/api/applications', { company: 'Hooli', role: 'SDE' })).data.application;
      const mk = (round, hours, extra = {}) => dana.post('/api/interviews', { application: app.id, round, scheduledAt: hoursFromNow(hours), ...extra });
      await mk('Later', 72);
      await mk('Soon', 5);
      await mk('Done', -48, { status: 'Completed', outcome: 'Passed' });
      await mk('Missed', -2); // still "Scheduled" but already over
      await mk('Cancelled', 10, { status: 'Cancelled' });

      const upcoming = (await dana.get('/api/interviews?when=upcoming')).data;
      assert.deepEqual(upcoming.items.map((i) => i.round), ['Soon', 'Later']);
      const past = (await dana.get('/api/interviews?when=past')).data;
      assert.deepEqual(past.items.map((i) => i.round), ['Cancelled', 'Missed', 'Done']);
      assert.equal((await dana.get('/api/interviews?when=all')).data.pagination.total, 5);
      assert.equal((await dana.get('/api/interviews?when=upcoming&limit=1')).data.pagination.totalPages, 2);

      const stats = (await dana.get('/api/applications/stats')).data;
      assert.equal(stats.upcomingInterviews, 2);
      const card = (await dana.get('/api/applications/board')).data.columns.Applied[0];
      assert.ok(card.nextInterviewAt);
    });

    it('updates and deletes, and hides them from other people', async () => {
      const created = (await schedule({ round: 'HR' })).data.interview;
      const res = await client.patch(`/api/interviews/${created.id}`, { status: 'Completed', outcome: 'Passed', questionsAsked: 'Tell me about yourself' });
      assert.equal(res.status, 200);
      assert.equal(res.data.interview.outcome, 'Passed');
      assert.equal((await other.patch(`/api/interviews/${created.id}`, { outcome: 'Failed' })).status, 404);
      assert.equal((await other.delete(`/api/interviews/${created.id}`)).status, 404);
      assert.equal((await client.delete(`/api/interviews/${created.id}`)).status, 200);
      assert.equal((await client.patch(`/api/interviews/${created.id}`, { round: 'x' })).status, 404);
    });

    it('removes interviews when their application is deleted', async () => {
      const app = (await client.post('/api/applications', { company: 'Cascade Co', role: 'SDE' })).data.application;
      await client.post('/api/interviews', { application: app.id, round: 'R1', scheduledAt: hoursFromNow(3) });
      await client.delete(`/api/applications/${app.id}`);
      const rest = (await client.get(`/api/interviews?when=all&application=${app.id}`)).data;
      assert.equal(rest.pagination.total, 0);
    });
  });

  describe('analytics', () => {
    it('builds the funnel from stage history', async () => {
      const { client } = await signUp(base, 'Analytics User');
      const make = (status) => client.post('/api/applications', { company: `Co ${status}`, role: 'Dev', status, source: 'LinkedIn' });
      await make('Applied');
      await make('Interview');
      await make('Offer');
      await make('Wishlist');
      const rejected = (await make('Applied')).data.application;
      await client.patch(`/api/applications/${rejected.id}`, { status: 'Assessment' });
      await client.patch(`/api/applications/${rejected.id}`, { status: 'Rejected' });

      const res = await client.get('/api/analytics?range=all');
      assert.equal(res.status, 200);
      const a = res.data;
      assert.equal(a.applied, 4); // wishlist item not counted
      assert.deepEqual(a.funnel.map((f) => f.count), [4, 3, 2, 1, 1]);
      assert.equal(a.rates.response, 75); // 3 of 4 got a reply, one is still waiting
      assert.equal(a.sources[0].name, 'LinkedIn');
      assert.equal(a.weekly.length, 12);
      assert.equal((await client.get('/api/analytics?range=nope')).status, 400);
      assert.equal((await new Client(base).get('/api/analytics')).status, 401);
    });
  });

  describe('settings and email reminders', () => {
    let client;
    let email;

    before(async () => {
      ({ client, email } = await signUp(base, 'Reminder User'));
    });

    const mailsTo = (address) => mails.filter((m) => m.to.text.includes(address));

    it('returns defaults and updates preferences', async () => {
      const got = (await client.get('/api/settings')).data;
      assert.deepEqual(got.reminders, { enabled: true, followUps: true, interviews: true, interviewLeadHours: 24 });
      assert.equal(got.emailConfigured, true);

      const res = await client.patch('/api/settings', { reminders: { interviewLeadHours: 12 } });
      assert.equal(res.data.reminders.interviewLeadHours, 12);
      assert.equal((await client.patch('/api/settings', { reminders: {} })).status, 400);
      assert.equal((await client.patch('/api/settings', { reminders: { interviewLeadHours: 200 } })).status, 400);
      await client.patch('/api/settings', { reminders: { interviewLeadHours: 24 } });
    });

    it('sends a test email', async () => {
      const res = await client.post('/api/settings/test-email');
      assert.equal(res.status, 200);
      assert.equal(mailsTo(email).length, 1);
      assert.match(mailsTo(email)[0].subject, /test/i);
    });

    it('emails due interviews and follow-ups once, escaping user text', async () => {
      const app = (await client.post('/api/applications', {
        company: 'Evil <b>Corp</b>', role: 'SDE', status: 'Applied', followUpDate: new Date(Date.now() - 3_600_000).toISOString(),
      })).data.application;
      const interview = (await client.post('/api/interviews', { application: app.id, round: 'Round <i>1</i>', scheduledAt: hoursFromNow(3) })).data.interview;
      await client.post('/api/interviews', { application: app.id, round: 'Far away', scheduledAt: hoursFromNow(60) }); // outside the 24h window

      const before = mailsTo(email).length;
      const run = await client.post('/api/settings/run-reminders');
      assert.equal(run.status, 200);
      assert.deepEqual({ ...run.data }, { emails: 1, interviews: 1, followUps: 1, failed: 0 });

      const sent = mailsTo(email).at(-1);
      assert.equal(mailsTo(email).length, before + 1);
      assert.match(sent.text, /Round <i>1<\/i>/);
      assert.equal(sent.html.includes('<b>Corp</b>'), false);
      assert.match(sent.html, /&lt;b&gt;Corp&lt;\/b&gt;/);

      // Running again sends nothing: each item is emailed once.
      const repeat = await client.post('/api/settings/run-reminders');
      assert.equal(repeat.status, 200, JSON.stringify(repeat.body));
      assert.equal(repeat.data.emails, 0);

      // Saving the same follow-up date again must not trigger another email.
      await client.patch(`/api/applications/${app.id}`, { followUpDate: (await client.get(`/api/applications/${app.id}`)).data.application.followUpDate, notes: 'edited' });
      assert.equal((await client.post('/api/settings/run-reminders')).data.emails, 0);

      // Rescheduling an interview earns a new reminder.
      await client.patch(`/api/interviews/${interview.id}`, { scheduledAt: hoursFromNow(5) });
      const again = await client.post('/api/settings/run-reminders');
      assert.deepEqual({ ...again.data }, { emails: 1, interviews: 1, followUps: 0, failed: 0 });

      // A new follow-up date earns a new reminder too.
      await client.patch(`/api/applications/${app.id}`, { followUpDate: new Date(Date.now() - 1_800_000).toISOString() });
      assert.equal((await client.post('/api/settings/run-reminders')).data.followUps, 1);
    });

    it('respects the person’s preferences', async () => {
      const { client: quiet, email: quietEmail } = await signUp(base, 'Quiet User');
      const app = (await quiet.post('/api/applications', { company: 'Silent Co', role: 'SDE', followUpDate: new Date(Date.now() - 3_600_000).toISOString() })).data.application;
      await quiet.post('/api/interviews', { application: app.id, round: 'R1', scheduledAt: hoursFromNow(2) });

      await quiet.patch('/api/settings', { reminders: { enabled: false } });
      assert.equal((await quiet.post('/api/settings/run-reminders')).data.emails, 0);

      await quiet.patch('/api/settings', { reminders: { enabled: true, followUps: false } });
      const run = await quiet.post('/api/settings/run-reminders');
      assert.deepEqual({ ...run.data }, { emails: 1, interviews: 1, followUps: 0, failed: 0 });
      assert.equal(mailsTo(quietEmail).length, 1);

      // Offers and rejections do not need follow-ups.
      const closed = (await quiet.post('/api/applications', { company: 'Closed Co', role: 'SDE', status: 'Rejected', followUpDate: new Date(Date.now() - 3_600_000).toISOString() })).data.application;
      await quiet.patch('/api/settings', { reminders: { followUps: true } });
      const second = await quiet.post('/api/settings/run-reminders');
      assert.equal(second.data.followUps, 1); // only Silent Co, never Closed Co
      assert.ok(closed);
    });
  });

  describe('platform', () => {
    it('serves health, security headers and JSON 404s', async () => {
      const c = new Client(base);
      const health = await c.get('/api/health');
      assert.equal(health.status, 200);
      assert.equal(health.data.status, 'ok');
      assert.ok(health.headers.get('x-content-type-options'));
      const missing = await c.get('/api/nope');
      assert.equal(missing.status, 404);
      assert.equal(missing.body.success, false);
      const bad = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{oops' });
      assert.equal(bad.status, 400);
    });
  });
});
