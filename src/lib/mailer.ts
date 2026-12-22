import nodemailer from 'nodemailer';
import { env } from './env';

interface MailOptions {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export async function sendMail(options: MailOptions): Promise<{ delivered: boolean; mode: 'smtp' | 'console' }> {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const port = Number(process.env.SMTP_PORT || '465');
  const secure = process.env.SMTP_SECURE !== 'false';
  const from = process.env.SMTP_FROM || `${env.appName} <no-reply@localhost>`;

  if (!host || !user || !pass) {
    console.info(`\n[MAILER:CONSOLE] To: ${options.to}\nSubject: ${options.subject}\n${options.text}\n`);
    return { delivered: false, mode: 'console' };
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });

  await transporter.sendMail({
    from,
    to: options.to,
    subject: options.subject,
    html: options.html,
    text: options.text,
  });

  return { delivered: true, mode: 'smtp' };
}

export async function sendVerificationEmail(email: string, name: string, token: string) {
  const verifyUrl = `${env.appUrl}/verify-email?token=${encodeURIComponent(token)}`;
  return sendMail({
    to: email,
    subject: `Verify your ${env.appName} account`,
    text: `Hi ${name},\n\nVerify your email by opening: ${verifyUrl}\n\nThis link expires in 24 hours.`,
    html: `<p>Hi ${name},</p><p>Verify your email by clicking below:</p><p><a href="${verifyUrl}">Verify Email Address</a></p><p>This link expires in 24 hours.</p>`,
  });
}

export async function sendPasswordResetEmail(email: string, name: string, token: string) {
  const resetUrl = `${env.appUrl}/reset-password?token=${encodeURIComponent(token)}`;
  return sendMail({
    to: email,
    subject: `Reset your ${env.appName} password`,
    text: `Hi ${name},\n\nReset your password by opening: ${resetUrl}\n\nIf you didn't request this, ignore this email. Link expires in 1 hour.`,
    html: `<p>Hi ${name},</p><p>Click below to reset your password:</p><p><a href="${resetUrl}">Reset Password</a></p><p>If you didn't request this, you can safely ignore this email. Link expires in 1 hour.</p>`,
  });
}
