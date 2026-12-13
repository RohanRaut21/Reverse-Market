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

const createTransporter = () => {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    throw new Error(
      'Email service is not configured. Please set SMTP_HOST, SMTP_USER, and SMTP_PASS in server/.env.'
    );
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
};

/**
 * Sends a 6-digit verification OTP to the user's email address.
 */
export const sendVerificationOtpEmail = async ({ to, name, otp }) => {
  const transporter = createTransporter();
  const from = process.env.EMAIL_FROM || `ReverseMarket <${process.env.SMTP_USER}>`;
  const displayName = name || 'there';

  await transporter.sendMail({
    from,
    to,
    subject: `${otp} is your ReverseMarket verification code`,
    text: `Hi ${displayName},\n\nYour ReverseMarket email verification code is: ${otp}\n\nThis code expires in 10 minutes. If you did not create an account, you can safely ignore this email.\n`,
    html: `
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
    `,
  });
};
