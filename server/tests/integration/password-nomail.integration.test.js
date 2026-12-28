// Password reset when email is NOT configured: in development the link is printed so the flow can still be tried,
// and in production it is never printed. Runs only when MONGO_URI_TEST is set.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { after, before, describe, it } from 'node:test';
import { Client, dbUriFor, signUp } from './helpers.js';

const URI = process.env.MONGO_URI_TEST && dbUriFor(process.env.MONGO_URI_TEST, 'passwordnomail');
const skip = process.env.MONGO_URI_TEST ? false : 'set MONGO_URI_TEST to run the integration tests';

describe('Password reset without email', { skip }, () => {
  let base;
  let server;
  let mongoose;
  const logged = [];
  const originalLog = console.log;

  before(async () => {
    Object.assign(process.env, {
      NODE_ENV: 'development',
      MONGO_URI: URI,
      JWT_ACCESS_SECRET: 'nomail-access-secret-0123456789',
      JWT_REFRESH_SECRET: 'nomail-refresh-secret-0123456789',
      CLIENT_URL: 'http://localhost:5173',
      AUTH_RATE_LIMIT_MAX: '10000',
      PASSWORD_RESET_RATE_LIMIT_MAX: '10000',
    });
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;

    mongoose = (await import('mongoose')).default;
    await mongoose.connect(URI);
    await mongoose.connection.dropDatabase();
    const { default: app } = await import('../../src/app.js');
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}`;
    console.log = (...args) => {
      logged.push(args.join(' '));
    };
  });

  after(async () => {
    console.log = originalLog;
    server?.close();
    await mongoose?.disconnect();
  });

  it('prints the link in development so the flow can be tried, and the link works', async () => {
    const { email } = await signUp(base);
    const res = await new Client(base).post('/api/auth/forgot-password', { email });
    assert.equal(res.status, 200);

    const line = logged.find((l) => l.includes('Password reset link') && l.includes(email));
    assert.ok(line, 'the link should be printed');
    const token = /#token=([A-Za-z0-9_-]+)/.exec(line)?.[1];
    assert.ok(token);
    assert.equal((await new Client(base).post('/api/auth/reset-password', { token, password: 'NewPassword456' })).status, 200);
    assert.equal((await new Client(base).post('/api/auth/login', { email, password: 'NewPassword456' })).status, 200);
  });

  it('prints nothing for an unknown address', async () => {
    const before = logged.length;
    const res = await new Client(base).post('/api/auth/forgot-password', { email: 'ghost@example.com' });
    assert.equal(res.status, 200);
    assert.equal(logged.length, before);
  });

  it('never prints the link in production', () => {
    // A separate process, because the environment is read once at start-up.
    const script = `
      process.env.NODE_ENV = 'production';
      const { default: app } = await import('./src/app.js');
      const { default: mongoose } = await import('mongoose');
      await mongoose.connect(process.env.MONGO_URI);
      const { User } = await import('./src/models/User.js');
      await User.create({ name: 'Prod User', email: process.env.PROD_TEST_EMAIL, passwordHash: 'x' });
      const server = app.listen(0);
      const res = await fetch('http://127.0.0.1:' + server.address().port + '/api/auth/forgot-password', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: process.env.PROD_TEST_EMAIL }),
      });
      console.log('STATUS ' + res.status + ' ' + (await res.text()));
      server.close(); await mongoose.disconnect();`;
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      cwd: new URL('../../', import.meta.url),
      encoding: 'utf8',
      env: { ...process.env, PROD_TEST_EMAIL: `prod${Date.now()}@example.com`, NODE_ENV: 'production', MONGO_URI: dbUriFor(process.env.MONGO_URI_TEST, 'passwordprod'), PORT: '0' },
      timeout: 30_000,
    });
    const output = `${result.stdout}\n${result.stderr}`;
    assert.match(output, /STATUS 200/);
    assert.ok(!output.includes('reset-password#token'), 'the link must not be printed in production');
    assert.match(output, /email is not configured/);
  });
});
