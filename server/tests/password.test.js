import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildPasswordChangedEmail, buildResetEmail } from '../src/services/passwordEmails.js';
import { checkResetTokenSchema, forgotPasswordSchema, resetPasswordSchema } from '../src/validators/auth.validators.js';

const LINK = 'http://localhost:5173/reset-password#token=abc';

describe('password reset emails', () => {
  it('contains the link, the lifetime and a safe way out', () => {
    const { subject, text, html } = buildResetEmail({ name: 'Asha Rao', link: LINK, minutes: 30 });
    assert.equal(subject, 'Reset your Cadence password');
    assert.match(text, /Hi Asha,/);
    assert.ok(text.includes(LINK));
    assert.match(text, /30 minutes/);
    assert.match(text, /ignore this email/);
    assert.ok(html.includes(`href="${LINK}"`));
  });
  it('escapes names and links before they go into HTML', () => {
    const { html } = buildResetEmail({ name: '<img src=x onerror=1> Bob', link: 'http://x.test/?a=1&b="2"', minutes: 30 });
    assert.equal(html.includes('<img'), false);
    assert.match(html, /&lt;img/);
    assert.match(html, /a=1&amp;b=&quot;2&quot;/);
  });
  it('tells the person when their password changed, and what to do if it was not them', () => {
    const { subject, text } = buildPasswordChangedEmail({ name: 'Asha', loginUrl: 'http://localhost:5173/login' });
    assert.equal(subject, 'Your Cadence password was changed');
    assert.match(text, /every device was signed out/);
    assert.match(text, /If this was not you/);
    assert.match(text, /http:\/\/localhost:5173\/login/);
  });
  it('copes with a missing name', () => {
    assert.match(buildResetEmail({ name: '', link: LINK, minutes: 30 }).text, /^Hi,/);
  });
});

describe('password reset input', () => {
  const token = 'a'.repeat(43);
  it('normalises the email', () => {
    assert.equal(forgotPasswordSchema.parse({ email: '  Asha@Example.COM ' }).email, 'asha@example.com');
    assert.equal(forgotPasswordSchema.safeParse({ email: 'not-an-email' }).success, false);
  });
  it('only accepts tokens shaped like real ones', () => {
    assert.equal(checkResetTokenSchema.safeParse({ token }).success, true);
    for (const bad of ['', 'short', 'a'.repeat(31), 'a'.repeat(101), `${token}!`, `${token} `, '../../etc/passwd'.padEnd(40, 'x')]) {
      assert.equal(checkResetTokenSchema.safeParse({ token: bad }).success, false, bad);
    }
  });
  it('holds the new password to the same rules as sign-up', () => {
    assert.equal(resetPasswordSchema.safeParse({ token, password: 'Password123' }).success, true);
    for (const password of ['short1', 'onlyletters', '12345678', 'a1'.repeat(40)]) {
      assert.equal(resetPasswordSchema.safeParse({ token, password }).success, false, password);
    }
  });
});
