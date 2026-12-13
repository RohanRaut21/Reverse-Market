import crypto from 'node:crypto';
import nodemailer from 'nodemailer';

export const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
export const MAX_OTP_ATTEMPTS = 5;

/**
 * Generates a cryptographically random 6-digit numeric OTP string.
 */
export const generateOtp = () => crypto.randomInt(100000, 1000000).toString();

/**
 * Computes a SHA-256 hex digest of an OTP so raw codes are never stored in the DB.
 */
export const hashOtp = (otp) =>
  crypto.createHash('sha256').update(String(otp)).digest('hex');

/**
 * Constant-time comparison between a submitted OTP and its stored SHA-256 hash.
 */
export const verifyOtpHash = (submittedOtp, storedHash) => {
  if (!submittedOtp || !storedHash) return false;
  const submittedHash = hashOtp(submittedOtp);
  const a = Buffer.from(submittedHash, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

const parseSender = (rawFrom, fallbackEmail) => {
  if (!rawFrom) {
    return { name: 'ReverseMarket', email: fallbackEmail || '' };
  }
  const match = rawFrom.match(/^(?:"?([^"<]+)"?\s*)?<([^>]+)>$/);
  if (match) {
    return {
      name: (match[1] || 'ReverseMarket').trim(),
      email: match[2].trim(),
    };
  }
  return { name: 'ReverseMarket', email: rawFrom.trim() };
};

const createTransporter = () => {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    throw new Error(
      'Email service is not configured. Set BREVO_API_KEY / RESEND_API_KEY or SMTP_HOST, SMTP_USER, and SMTP_PASS.'
    );
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
  });
};

const buildOtpEmailContent = ({ name, otp }) => {
  const displayName = name || 'there';
  const subject = `${otp} is your ReverseMarket verification code`;
  const text = `Hi ${displayName},\n\nYour ReverseMarket email verification code is: ${otp}\n\nThis code expires in 10 minutes. If you did not create an account, you can safely ignore this email.\n`;
  const html = `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #0b0d19; color: #ffffff; border-radius: 12px; border: 1px solid #1f243d;">
        <h2 style="margin: 0 0 12px; color: #ffffff;">Verify your email</h2>
        <p style="margin: 0 0 20px; color: #94a3b8; font-size: 14px; line-height: 1.5;">
          Hi ${displayName}, enter the verification code below to activate your ReverseMarket account:
        </p>
        <div style="font-size: 32px; font-weight: 800; letter-spacing: 8px; text-align: center; padding: 16px; background: #121426; border: 1px solid #5c42ff; border-radius: 10px; color: #ffffff; margin-bottom: 20px;">
          ${otp}
        </div>
        <p style="margin: 0; color: #64748b; font-size: 12px;">
          This code expires in 10 minutes. If you didn't request this, you can safely ignore this email.
        </p>
      </div>
    `;

  return { displayName, subject, text, html };
};

let cachedBrevoSenders = { emails: [], fetchedAt: 0 };
const BREVO_SENDER_CACHE_MS = 10 * 60 * 1000;

const getActiveBrevoSenders = async (apiKey) => {
  if (
    cachedBrevoSenders.emails.length > 0 &&
    Date.now() - cachedBrevoSenders.fetchedAt < BREVO_SENDER_CACHE_MS
  ) {
    return cachedBrevoSenders.emails;
  }

  try {
    const res = await fetch('https://api.brevo.com/v3/senders', {
      headers: {
        'api-key': apiKey,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) return [];
    const data = await res.json();
    const active = (data.senders || [])
      .filter((s) => s.active && s.email)
      .map((s) => s.email.trim().toLowerCase());

    if (active.length > 0) {
      cachedBrevoSenders = { emails: active, fetchedAt: Date.now() };
    }
    return active;
  } catch {
    return [];
  }
};

const resolveBrevoSender = async (apiKey) => {
  const parsed = parseSender(process.env.EMAIL_FROM?.trim(), process.env.SMTP_USER?.trim());
  const activeSenders = await getActiveBrevoSenders(apiKey);
  const candidateEmail = parsed.email.toLowerCase();

  if (activeSenders.length > 0 && (!candidateEmail || !activeSenders.includes(candidateEmail))) {
    console.warn(
      `Configured EMAIL_FROM (${parsed.email || 'unset'}) is not an active Brevo sender; using verified sender ${activeSenders[0]}.`
    );
    return {
      name: parsed.name || 'ReverseMarket',
      email: activeSenders[0],
    };
  }

  const resolvedEmail = parsed.email || activeSenders[0];
  if (!resolvedEmail) {
    throw new Error('No verified sender email found for Brevo. Set EMAIL_FROM to a verified Brevo sender.');
  }

  return {
    name: parsed.name || 'ReverseMarket',
    email: resolvedEmail,
  };
};

const sendViaBrevoApi = async ({ to, displayName, subject, text, html }) => {
  const apiKey = process.env.BREVO_API_KEY.trim();
  const sender = await resolveBrevoSender(apiKey);

  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender,
      to: [{ email: to, name: displayName }],
      subject,
      htmlContent: html,
      textContent: text,
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`Email API request failed (${res.status}): ${errBody || res.statusText}`);
  }
};

const sendViaResendApi = async ({ to, subject, text, html }) => {
  const from = process.env.EMAIL_FROM?.trim() || 'ReverseMarket <onboarding@resend.dev>';

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      html,
      text,
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`Email API request failed (${res.status}): ${errBody || res.statusText}`);
  }
};

/**
 * Sends a 6-digit verification OTP to the user's email address.
 * Prefers HTTPS email APIs (Brevo / Resend) over SMTP so cloud hosts that block ports 587/465 work reliably.
 */
export const sendVerificationOtpEmail = async ({ to, name, otp }) => {
  const { displayName, subject, text, html } = buildOtpEmailContent({ name, otp });

  if (process.env.BREVO_API_KEY?.trim()) {
    await sendViaBrevoApi({ to, displayName, subject, text, html });
    return;
  }

  if (process.env.RESEND_API_KEY?.trim()) {
    await sendViaResendApi({ to, subject, text, html });
    return;
  }

  const transporter = createTransporter();
  const from = process.env.EMAIL_FROM || `ReverseMarket <${process.env.SMTP_USER}>`;

  try {
    await transporter.sendMail({
      from,
      to,
      subject,
      text,
      html,
    });
  } catch (err) {
    if (err.code === 'ETIMEDOUT' || err.code === 'ESOCKET' || err.code === 'ECONNREFUSED') {
      throw new Error(
        'SMTP connection timed out. Cloud hosts often block outbound SMTP ports (587/465); set BREVO_API_KEY or RESEND_API_KEY for HTTPS email delivery.'
      );
    }
    throw err;
  }
};
