// Forgot / reset password end to end against a real MongoDB, with a local mail server that captures the emails.
// Runs only when MONGO_URI_TEST is set (see api.integration.test.js).

import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { simpleParser } from 'mailparser';
import { SMTPServer } from 'smtp-server';
import { Client, dbUriFor, signUp, uniqueEmail } from './helpers.js';

const URI = process.env.MONGO_URI_TEST && dbUriFor(process.env.MONGO_URI_TEST, 'password');
const skip = process.env.MONGO_URI_TEST ? false : 'set MONGO_URI_TEST to run the integration tests';
const SMTP_PORT = 2527;
const CLIENT_URL = 'https://app.example.com';
const ASKED = 'If an account exists for that email, we sent a link to reset the password.';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe('Password reset', { skip }, () => {
  let base;
  let server;
  let smtp;
  let mongoose;
  let User;
  const mails = [];

  const mailsTo = (address) => mails.filter((m) => m.to.text.includes(address));
  const tokenIn = (mail) => /#token=([A-Za-z0-9_-]+)/.exec(mail.text)?.[1];

  /** Waits for the email to arrive (it is sent in the background after the response). */
  async function waitForMail(address, count) {
    for (let i = 0; i < 60; i++) {
      if (mailsTo(address).length >= count) return mailsTo(address).at(-1);
      await sleep(50);
    }
    throw new Error(`no email #${count} for ${address}`);
  }

  const anon = () => new Client(base);
  const forgot = (email) => anon().post('/api/auth/forgot-password', { email });
  const reset = (token, password = 'NewPassword456') => anon().post('/api/auth/reset-password', { token, password });
  const check = (token) => anon().post('/api/auth/reset-password/check', { token });
  const login = (email, password) => anon().post('/api/auth/login', { email, password });
  const pending = (email) => User.findOne({ email }).select('+passwordReset');

  /** A signed-up account plus a reset link that has been requested and received. */
  async function accountWithLink() {
    const { email, client } = await signUp(base, 'Asha Rao');
    assert.equal((await forgot(email)).status, 200);
    const token = tokenIn(await waitForMail(email, 1));
    return { email, client, token };
  }

  before(async () => {
    Object.assign(process.env, {
      NODE_ENV: 'test',
      MONGO_URI: URI,
      JWT_ACCESS_SECRET: 'password-access-secret-0123456789',
      JWT_REFRESH_SECRET: 'password-refresh-secret-0123456789',
      CLIENT_URL,
      SMTP_HOST: '127.0.0.1',
      SMTP_PORT: String(SMTP_PORT),
      SMTP_USER: 'cadence@example.com',
      SMTP_PASS: 'secret',
      EMAIL_FROM: 'Cadence <cadence@example.com>',
      AUTH_RATE_LIMIT_MAX: '10000',
      API_RATE_LIMIT_MAX: '10000',
      PASSWORD_RESET_RATE_LIMIT_MAX: '10000',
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
    await mongoose.connect(URI);
    await mongoose.connection.dropDatabase();
    ({ User } = await import('../../src/models/User.js'));
    const { default: app } = await import('../../src/app.js');
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    server?.close();
    smtp?.close();
    await mongoose?.disconnect();
  });

  it('emails a reset link and gives the same answer for an unknown address', async () => {
    const { email } = await signUp(base);
    const real = await forgot(email);
    const unknown = await forgot(uniqueEmail('nobody'));

    assert.equal(real.status, 200);
    assert.equal(unknown.status, 200);
    assert.deepEqual(real.body, unknown.body); // identical, so the form reveals nothing
    assert.equal(real.data.message, ASKED);

    const mail = await waitForMail(email, 1);
    assert.equal(mail.subject, 'Reset your Cadence password');
    assert.match(mail.text, new RegExp(`${CLIENT_URL}/reset-password#token=[A-Za-z0-9_-]{43}`));
    assert.match(mail.text, /30 minutes/);
    await sleep(300);
    assert.equal(mails.filter((m) => m.to.text.includes('nobody')).length, 0);
  });

  it('accepts the email in any capitalisation', async () => {
    const { email } = await signUp(base);
    assert.equal((await forgot(`  ${email.toUpperCase()}  `)).status, 200);
    assert.ok(tokenIn(await waitForMail(email, 1)));
  });

  it('validates the email', async () => {
    const res = await forgot('not an email');
    assert.equal(res.status, 400);
    assert.equal(res.body.code, 'VALIDATION_ERROR');
  });

  it('stores only a hash of the token, with a 30 minute life', async () => {
    const { email, token } = await accountWithLink();
    const stored = (await pending(email)).passwordReset;
    assert.notEqual(stored.tokenHash, token);
    assert.match(stored.tokenHash, /^[a-f0-9]{64}$/);
    assert.ok(!JSON.stringify(stored).includes(token));
    const minutes = (stored.expiresAt - stored.requestedAt) / 60_000;
    assert.ok(minutes > 29.9 && minutes < 30.1, `lasts ${minutes} minutes`);
  });

  it('never exposes the reset state through the API', async () => {
    const { client } = await accountWithLink();
    assert.equal('passwordReset' in (await client.get('/api/auth/me')).data.user, false);
  });

  it('checks whether a link is usable', async () => {
    const { token } = await accountWithLink();
    assert.equal((await check(token)).data.valid, true);
    assert.equal((await check('x'.repeat(43))).data.valid, false);
    assert.equal((await check('short')).status, 400);
  });

  describe('resetting', () => {
    it('sets the new password, signs out every device and sends a confirmation', async () => {
      // The browser that signed up still holds a session. (Signing in again would cancel the pending link, by design.)
      const { email, client: oldDevice, token } = await accountWithLink();
      assert.equal((await oldDevice.post('/api/auth/refresh')).status, 200);

      const res = await reset(token);
      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);

      assert.equal((await login(email, 'Password123')).status, 401); // the old password is dead
      assert.equal((await login(email, 'NewPassword456')).status, 200);
      assert.equal((await oldDevice.post('/api/auth/refresh')).status, 401); // sessions from before were revoked

      const mail = await waitForMail(email, 2);
      assert.equal(mail.subject, 'Your Cadence password was changed');
      assert.match(mail.text, new RegExp(`${CLIENT_URL}/login`));
    });

    it('works only once', async () => {
      const { token } = await accountWithLink();
      assert.equal((await reset(token)).status, 200);
      const again = await reset(token, 'AnotherPass789');
      assert.equal(again.status, 400);
      assert.equal(again.body.code, 'INVALID_RESET_TOKEN');
      assert.equal((await check(token)).data.valid, false);
    });

    it('lets only one of two simultaneous attempts win', async () => {
      const { email, token } = await accountWithLink();
      const attempts = ['FirstPass111', 'SecondPass222'];
      const results = await Promise.all(attempts.map((password) => reset(token, password)));
      const statuses = results.map((r) => r.status).sort();

      // Whatever the database does, nothing fails with a server error and the account ends up in a valid state.
      assert.ok(statuses.every((s) => s === 200 || s === 400), `statuses ${statuses}`);
      assert.ok(statuses.includes(200));
      const working = [];
      for (const password of attempts) if ((await login(email, password)).status === 200) working.push(password);
      assert.equal(working.length, 1, 'exactly one of the submitted passwords is now the password');
      assert.equal((await check(token)).data.valid, false);

      // MongoDB and Atlas make a single-document update atomic, so exactly one attempt wins. Some test databases
      // (for example FerretDB) do not, so this stronger check can be turned off for them.
      if (!process.env.TEST_DB_NON_ATOMIC) assert.deepEqual(statuses, [200, 400]);
    });

    it('rejects an expired link', async () => {
      const { email, token } = await accountWithLink();
      await User.updateOne({ email }, { $set: { 'passwordReset.expiresAt': new Date(Date.now() - 1000) } });
      assert.equal((await check(token)).data.valid, false);
      const res = await reset(token);
      assert.equal(res.status, 400);
      assert.equal(res.body.code, 'INVALID_RESET_TOKEN');
      assert.equal((await login(email, 'Password123')).status, 200); // nothing changed
    });

    it('rejects a made-up token and a weak password, and a weak password does not use up the link', async () => {
      const { email, token } = await accountWithLink();
      assert.equal((await reset('y'.repeat(43))).body.code, 'INVALID_RESET_TOKEN');

      const weak = await reset(token, 'weak');
      assert.equal(weak.status, 400);
      assert.ok(weak.body.errors.some((e) => e.field === 'password'));
      assert.equal((await check(token)).data.valid, true);

      assert.equal((await reset(token, 'StrongPass999')).status, 200);
      assert.equal((await login(email, 'StrongPass999')).status, 200);
    });

    it('cannot be used to take over a different account', async () => {
      const mine = await accountWithLink();
      const { email: victim } = await signUp(base);
      assert.equal((await reset(mine.token)).status, 200);
      assert.equal((await login(victim, 'Password123')).status, 200); // the other account is untouched
    });
  });

  describe('repeated requests', () => {
    it('sends at most one email a minute per account', async () => {
      const { email, token } = await accountWithLink();
      assert.equal((await forgot(email)).status, 200);
      assert.equal((await forgot(email)).status, 200);
      await sleep(300);
      assert.equal(mailsTo(email).length, 1);
      assert.equal((await check(token)).data.valid, true); // the first link still works
    });

    it('replaces the earlier link when a new one is sent', async () => {
      const { email, token: first } = await accountWithLink();
      await User.updateOne({ email }, { $set: { 'passwordReset.requestedAt': new Date(Date.now() - 2 * 60_000) } });

      assert.equal((await forgot(email)).status, 200);
      const second = tokenIn(await waitForMail(email, 2));
      assert.notEqual(second, first);
      assert.equal((await check(first)).data.valid, false);
      assert.equal((await check(second)).data.valid, true);
    });
  });

  it('cancels a pending link when the person signs in normally', async () => {
    const { email, token } = await accountWithLink();
    assert.equal((await login(email, 'Password123')).status, 200);
    assert.equal((await check(token)).data.valid, false);
    assert.equal((await reset(token)).status, 400);
  });
});
