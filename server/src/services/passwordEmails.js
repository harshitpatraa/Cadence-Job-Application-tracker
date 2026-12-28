// The two emails in the password reset flow. Pure functions, so they can be tested without sending anything.

import { escapeHtml } from './reminderLogic.js';

const wrap = (inner) =>
  `<div style="font-family:Inter,Arial,sans-serif;font-size:14px;line-height:1.5;color:#111;max-width:520px">${inner}</div>`;

const greet = (name) => (name ? `Hi ${name.split(' ')[0]},` : 'Hi,');

const button = (href, label) =>
  `<p style="margin:24px 0"><a href="${escapeHtml(href)}" style="background:#4F46E5;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">${escapeHtml(label)}</a></p>`;

export function buildResetEmail({ name, link, minutes }) {
  const text = [
    greet(name),
    '',
    'We got a request to reset your Cadence password. Open this link to choose a new one:',
    link,
    '',
    `The link works once and expires in ${minutes} minutes.`,
    'If you did not ask for this, you can ignore this email. Your password stays the same.',
  ].join('\n');

  const html = wrap(
    `<p style="margin:0 0 16px">${escapeHtml(greet(name))}</p>` +
      '<p style="margin:0 0 8px">We got a request to reset your Cadence password.</p>' +
      button(link, 'Choose a new password') +
      `<p style="margin:0 0 8px;color:#555">The link works once and expires in ${minutes} minutes.</p>` +
      `<p style="margin:0 0 8px;color:#555">If the button does not work, copy this address into your browser:<br><span style="word-break:break-all">${escapeHtml(link)}</span></p>` +
      '<p style="margin:16px 0 0;color:#777;font-size:12px">If you did not ask for this, you can ignore this email. Your password stays the same.</p>'
  );
  return { subject: 'Reset your Cadence password', text, html };
}

export function buildPasswordChangedEmail({ name, loginUrl }) {
  const text = [
    greet(name),
    '',
    'The password for your Cadence account was just changed, and every device was signed out.',
    `Sign in with your new password: ${loginUrl}`,
    '',
    'If this was not you, reset your password again right away and check that nobody else has access to your email.',
  ].join('\n');

  const html = wrap(
    `<p style="margin:0 0 16px">${escapeHtml(greet(name))}</p>` +
      '<p style="margin:0 0 8px">The password for your Cadence account was just changed, and every device was signed out.</p>' +
      button(loginUrl, 'Sign in') +
      '<p style="margin:16px 0 0;color:#777;font-size:12px">If this was not you, reset your password again right away and check that nobody else has access to your email.</p>'
  );
  return { subject: 'Your Cadence password was changed', text, html };
}
