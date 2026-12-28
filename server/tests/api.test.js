// HTTP-level checks that need no database: security headers, error shapes, access control and rate limits.

import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

describe('API (no database)', () => {
  let server;
  let base;

  before(async () => {
    Object.assign(process.env, {
      NODE_ENV: 'test',
      MONGO_URI: 'mongodb://127.0.0.1:1/never-connected',
      JWT_ACCESS_SECRET: 'unit-access-secret-0123456789',
      JWT_REFRESH_SECRET: 'unit-refresh-secret-0123456789',
      AUTH_RATE_LIMIT_MAX: '3',
    });
    const { default: app } = await import('../src/app.js');
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(() => server.close());

  const call = async (method, path, body, headers = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json().catch(() => null), headers: res.headers };
  };

  it('reports health and sends security headers', async () => {
    const res = await call('GET', '/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, 'ok');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-powered-by'), null); // does not advertise Express
    assert.ok(res.headers.get('ratelimit') || res.headers.get('ratelimit-limit'));
  });

  it('returns JSON for unknown routes and malformed bodies', async () => {
    const missing = await call('GET', '/api/does-not-exist');
    assert.equal(missing.status, 404);
    assert.equal(missing.body.success, false);
    assert.equal(missing.body.code, 'ROUTE_NOT_FOUND');
    const bad = await call('PATCH', '/api/applications/x', '{not json');
    assert.equal(bad.status, 400);
    assert.equal(bad.body.code, 'BAD_JSON');
  });

  it('keeps every private route behind sign-in', async () => {
    const id = '0123456789abcdef01234567';
    const routes = [
      ['GET', '/api/auth/me'],
      ['GET', '/api/applications'], ['POST', '/api/applications'],
      ['GET', '/api/applications/stats'], ['GET', '/api/applications/options'], ['GET', '/api/applications/board'],
      ['GET', `/api/applications/${id}`], ['PATCH', `/api/applications/${id}`], ['DELETE', `/api/applications/${id}`],
      ['PATCH', `/api/applications/${id}/move`],
      ['GET', '/api/interviews'], ['POST', '/api/interviews'], ['PATCH', `/api/interviews/${id}`], ['DELETE', `/api/interviews/${id}`],
      ['GET', '/api/analytics'],
      ['GET', '/api/settings'], ['PATCH', '/api/settings'], ['POST', '/api/settings/test-email'], ['POST', '/api/settings/run-reminders'],
    ];
    for (const [method, path] of routes) {
      const res = await call(method, path, method === 'GET' || method === 'DELETE' ? undefined : {});
      assert.equal(res.status, 401, `${method} ${path} should require sign-in`);
      assert.equal(res.body.code, 'NO_TOKEN');
    }
  });

  it('rejects forged and expired tokens', async () => {
    const forged = await call('GET', '/api/auth/me', undefined, { cookie: 'accessToken=not-a-real-token' });
    assert.equal(forged.status, 401);
    assert.equal(forged.body.code, 'TOKEN_INVALID');

    const { default: jwt } = await import('jsonwebtoken');
    const expired = jwt.sign({ sub: '0123456789abcdef01234567' }, process.env.JWT_ACCESS_SECRET, { expiresIn: -10 });
    const res = await call('GET', '/api/auth/me', undefined, { cookie: `accessToken=${expired}` });
    assert.equal(res.status, 401);
    assert.equal(res.body.code, 'TOKEN_EXPIRED');

    const wrongSecret = jwt.sign({ sub: '0123456789abcdef01234567' }, 'some-other-secret-entirely-0123');
    assert.equal((await call('GET', '/api/auth/me', undefined, { cookie: `accessToken=${wrongSecret}` })).body.code, 'TOKEN_INVALID');
  });

  it('rejects malformed password reset requests before touching the database', async () => {
    const forgot = await call('POST', '/api/auth/forgot-password', { email: 'nope' });
    assert.equal(forgot.status, 400);
    assert.equal(forgot.body.code, 'VALIDATION_ERROR');
    const reset = await call('POST', '/api/auth/reset-password', { token: 'short', password: 'Password123' });
    assert.equal(reset.status, 400);
    assert.ok(reset.body.errors.some((e) => e.field === 'token'));
    const weak = await call('POST', '/api/auth/reset-password', { token: 'a'.repeat(43), password: 'weak' });
    assert.ok(weak.body.errors.some((e) => e.field === 'password'));
    assert.equal((await call('POST', '/api/auth/reset-password/check', { token: '' })).status, 400);
  });

  it('rate limits sign-in attempts', async () => {
    // AUTH_RATE_LIMIT_MAX is 3 for this suite. Invalid bodies are rejected before the database is touched.
    const first = await call('POST', '/api/auth/register', { name: 'x', email: 'nope', password: 'short' });
    assert.equal(first.status, 400);
    assert.equal(first.body.code, 'VALIDATION_ERROR');
    assert.ok(first.body.errors.some((e) => e.field === 'email'));

    assert.equal((await call('POST', '/api/auth/login', {})).status, 400);
    assert.equal((await call('POST', '/api/auth/login', {})).status, 400);

    const blocked = await call('POST', '/api/auth/login', {});
    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.code, 'RATE_LIMITED');
  });
});
