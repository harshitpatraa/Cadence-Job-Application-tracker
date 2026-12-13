import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export const isEmailConfigured = () => Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);

let transporter;
function getTransporter() {
  transporter ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465, // 465 is implicit TLS; 587 upgrades with STARTTLS
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });
  return transporter;
}

export async function sendMail({ to, subject, html, text }) {
  if (!isEmailConfigured()) {
    throw new ApiError(503, 'Email is not set up on the server yet', { code: 'EMAIL_NOT_CONFIGURED' });
  }
  await getTransporter().sendMail({ from: env.EMAIL_FROM || env.SMTP_USER, to, subject, html, text });
}
