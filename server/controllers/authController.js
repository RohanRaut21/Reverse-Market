import User from '../models/User.js';
import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../config/jwt.js';
import { validateRegistrationEmail, normalizeEmail } from '../utils/emailValidator.js';
import {
  OTP_EXPIRY_MS,
  OTP_RESEND_COOLDOWN_MS,
  MAX_OTP_ATTEMPTS,
  generateOtp,
  hashOtp,
  verifyOtpHash,
  sendVerificationOtpEmail,
} from '../utils/sendEmail.js';

// Helper to sign JWT token
const signToken = (id) => {
  return jwt.sign({ id }, getJwtSecret(), {
    expiresIn: '30d',
  });
};

// Send token response via cookie & JSON
const sendTokenResponse = (user, statusCode, res) => {
  const token = signToken(user._id);

  const cookieOptions = {
    expires: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
  };

  // Remove password from output
  user.password = undefined;

  res
    .status(statusCode)
    .cookie('token', token, cookieOptions)
    .json({
      success: true,
      token,
      user,
    });
};

// Map Mongoose validation/duplicate errors to 400 instead of 500
const sendMutationError = (error, res, duplicateMessage = 'User already exists') => {
  if (error.name === 'ValidationError') {
    const messages = Object.values(error.errors).map((e) => e.message);
    return res.status(400).json({ success: false, message: messages[0] });
  }
  if (error.code === 11000) {
    return res.status(400).json({ success: false, message: duplicateMessage });
  }
  return res.status(500).json({ success: false, message: error.message });
};

// Generate, store (hashed), and email a fresh 6-digit OTP
const issueAndSendVerificationOtp = async (user) => {
  const otp = generateOtp();
  user.emailOtpHash = hashOtp(otp);
  user.emailOtpExpires = new Date(Date.now() + OTP_EXPIRY_MS);
  user.emailOtpAttempts = 0;
  user.emailOtpLastSentAt = new Date();
  await user.save();

  await sendVerificationOtpEmail({
    to: user.email,
    name: user.name,
    otp,
  });
};

// @desc    Register user
// @route   POST /api/auth/register
// @access  Public
export const register = async (req, res) => {
  let createdUserId = null;
  try {
    const { name, email: rawEmail, password, role, tier, businessName, phone } = req.body;

    // 1. Validate format, disposable list, and MX record
    const emailCheck = await validateRegistrationEmail(rawEmail);
    if (!emailCheck.valid) {
      return res.status(400).json({ success: false, message: emailCheck.message });
    }

    const email = emailCheck.email;

    // 2. Check existing account (allow overwriting abandoned unverified signups)
    let user = await User.findOne({ email }).select('+emailOtpLastSentAt');
    if (user && user.isEmailVerified) {
      return res.status(400).json({ success: false, message: 'User already exists' });
    }

    if (user) {
      user.name = name;
      user.password = password;
      user.role = role || 'Buyer';
      user.tier = tier || 'Free';
      user.businessName = businessName || '';
      user.phone = phone || '';
      user.isEmailVerified = false;
    } else {
      user = new User({
        name,
        email,
        password,
        role: role || 'Buyer',
        tier: tier || 'Free',
        businessName,
        phone,
        isEmailVerified: false,
      });
      await user.validate();
      await user.save();
      createdUserId = user._id;
    }

    // 3. Issue and email 6-digit OTP (do not log user in until verified)
    await issueAndSendVerificationOtp(user);

    res.status(201).json({
      success: true,
      requiresVerification: true,
      email: user.email,
      message: 'Verification code sent to your email.',
    });
  } catch (error) {
    if (createdUserId) {
      await User.deleteOne({ _id: createdUserId }).catch(() => {});
    }
    sendMutationError(error, res);
  }
};

// @desc    Verify email OTP and sign user in
// @route   POST /api/auth/verify-email
// @access  Public
export const verifyEmailOtp = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const otp = typeof req.body.otp === 'string' ? req.body.otp.trim() : '';

    if (!email || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide your email and the 6-digit verification code.',
      });
    }

    const user = await User.findOne({ email }).select(
      '+emailOtpHash +emailOtpExpires +emailOtpAttempts'
    );

    if (!user) {
      return res.status(400).json({ success: false, message: 'Account not found. Please sign up first.' });
    }

    if (user.isEmailVerified) {
      return res.status(400).json({ success: false, message: 'Email is already verified. Please log in.' });
    }

    if (!user.emailOtpHash || !user.emailOtpExpires) {
      return res.status(400).json({
        success: false,
        message: 'No active verification code found. Please request a new one.',
      });
    }

    if (user.emailOtpExpires <= new Date()) {
      return res.status(400).json({
        success: false,
        message: 'Verification code has expired. Please request a new one.',
      });
    }

    if (user.emailOtpAttempts >= MAX_OTP_ATTEMPTS) {
      user.emailOtpHash = undefined;
      user.emailOtpExpires = undefined;
      await user.save();
      return res.status(429).json({
        success: false,
        message: 'Too many invalid attempts. Please request a new verification code.',
      });
    }

    if (!verifyOtpHash(otp, user.emailOtpHash)) {
      user.emailOtpAttempts += 1;
      await user.save();
      const remaining = Math.max(0, MAX_OTP_ATTEMPTS - user.emailOtpAttempts);
      return res.status(400).json({
        success: false,
        message:
          remaining > 0
            ? `Invalid verification code. ${remaining} attempt(s) remaining.`
            : 'Too many invalid attempts. Please request a new verification code.',
      });
    }

    user.isEmailVerified = true;
    user.emailOtpHash = undefined;
    user.emailOtpExpires = undefined;
    user.emailOtpAttempts = 0;
    user.emailOtpLastSentAt = undefined;
    await user.save();

    sendTokenResponse(user, 200, res);
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Resend email verification OTP
// @route   POST /api/auth/resend-otp
// @access  Public
export const resendVerificationOtp = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    if (!email) {
      return res.status(400).json({ success: false, message: 'Please provide an email address.' });
    }

    const user = await User.findOne({ email }).select('+emailOtpLastSentAt');
    if (!user) {
      return res.status(400).json({ success: false, message: 'Account not found. Please sign up first.' });
    }

    if (user.isEmailVerified) {
      return res.status(400).json({ success: false, message: 'Email is already verified. Please log in.' });
    }

    if (user.emailOtpLastSentAt) {
      const elapsed = Date.now() - user.emailOtpLastSentAt.getTime();
      if (elapsed < OTP_RESEND_COOLDOWN_MS) {
        const retryAfterSeconds = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
        return res.status(429).json({
          success: false,
          retryAfterSeconds,
          message: `Please wait ${retryAfterSeconds}s before requesting another code.`,
        });
      }
    }

    await issueAndSendVerificationOtp(user);

    res.status(200).json({
      success: true,
      message: 'A new verification code has been sent to your email.',
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    const normalizedEmail = normalizeEmail(email);

    // Validate email & password
    if (!normalizedEmail || !password) {
      return res.status(400).json({ success: false, message: 'Please provide an email and password' });
    }

    // Check for user
    const user = await User.findOne({ email: normalizedEmail }).select(
      '+password +emailOtpExpires +emailOtpLastSentAt'
    );
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    // Check if password matches
    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    // Require email verification before issuing an auth session
    if (!user.isEmailVerified) {
      const otpExpired = !user.emailOtpExpires || user.emailOtpExpires <= new Date();
      const cooldownElapsed =
        !user.emailOtpLastSentAt ||
        Date.now() - user.emailOtpLastSentAt.getTime() >= OTP_RESEND_COOLDOWN_MS;

      if (otpExpired && cooldownElapsed) {
        await issueAndSendVerificationOtp(user);
      }

      return res.status(403).json({
        success: false,
        requiresVerification: true,
        email: user.email,
        message: 'Please verify your email address before logging in. Check your inbox for the verification code.',
      });
    }

    sendTokenResponse(user, 200, res);
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Log user out / clear cookie
// @route   GET /api/auth/logout
// @access  Public
export const logout = async (req, res) => {
  res.cookie('token', 'none', {
    expires: new Date(Date.now() + 10 * 1000),
    httpOnly: true,
  });

  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
};

// @desc    Get current logged in user
// @route   GET /api/auth/me
// @access  Private
export const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    res.status(200).json({
      success: true,
      user,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update user profile settings
// @route   PUT /api/auth/profile
// @access  Private
export const updateProfile = async (req, res) => {
  try {
    const existingUser = await User.findById(req.user.id);
    if (!existingUser) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    let validatedEmail;
    if (req.body.email !== undefined) {
      const requestedEmail = normalizeEmail(req.body.email);
      if (requestedEmail !== existingUser.email) {
        const emailCheck = await validateRegistrationEmail(requestedEmail);
        if (!emailCheck.valid) {
          return res.status(400).json({ success: false, message: emailCheck.message });
        }
        const existingOwner = await User.findOne({
          email: emailCheck.email,
          _id: { $ne: req.user.id },
        });
        if (existingOwner) {
          return res.status(400).json({ success: false, message: 'Email is already in use by another account' });
        }
        validatedEmail = emailCheck.email;
      }
    }

    const fieldsToUpdate = {
      name: req.body.name,
      email: validatedEmail,
      businessName: req.body.businessName,
      phone: req.body.phone,
      profileImage: req.body.profileImage,
      role: req.body.role, // Allow toggling profile main view
    };

    // Remove undefined fields
    Object.keys(fieldsToUpdate).forEach(
      (key) => fieldsToUpdate[key] === undefined && delete fieldsToUpdate[key]
    );

    const user = await User.findByIdAndUpdate(req.user.id, fieldsToUpdate, {
      new: true,
      runValidators: true,
    });

    res.status(200).json({
      success: true,
      user,
    });
  } catch (error) {
    sendMutationError(error, res, 'Email is already in use by another account');
  }
};

// @desc    Redirect to Google OAuth consent screen
// @route   GET /api/auth/google
// @access  Public
export const googleAuth = (req, res) => {
  const client_id = process.env.GOOGLE_CLIENT_ID;

  if (!client_id) {
    return res.status(400).send('Google Client ID is not configured in .env file. Please add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.');
  }

  const protocol = (process.env.NODE_ENV === 'production' || process.env.RENDER === 'true') ? 'https' : req.protocol;
  const redirect_uri = `${protocol}://${req.get('host')}/api/auth/google/callback`;
  const googleUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${client_id}&redirect_uri=${encodeURIComponent(redirect_uri)}&response_type=code&scope=email%20profile`;

  res.redirect(googleUrl);
};

// @desc    Google OAuth Callback endpoint
// @route   GET /api/auth/google/callback
// @access  Public
export const googleCallback = async (req, res) => {
  try {
    const { code } = req.query;

    if (!code) {
      return res.status(400).json({ success: false, message: 'Authorization code not provided by Google' });
    }

    const client_id = process.env.GOOGLE_CLIENT_ID;
    const client_secret = process.env.GOOGLE_CLIENT_SECRET;
    const protocol = (process.env.NODE_ENV === 'production' || process.env.RENDER === 'true') ? 'https' : req.protocol;
    const redirect_uri = `${protocol}://${req.get('host')}/api/auth/google/callback`;

    // 1. Exchange authorization code for tokens
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id,
        client_secret,
        redirect_uri,
        grant_type: 'authorization_code'
      })
    });

    const tokenData = await tokenRes.json();

    if (tokenData.error) {
      return res.status(400).json({ success: false, message: tokenData.error_description || 'Token exchange failed' });
    }

    const accessToken = tokenData.access_token;

    // 2. Fetch user profile info from Google UserInfo endpoint
    const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` }
    });

    const profile = await profileRes.json();

    const googleEmail = normalizeEmail(profile.email);
    if (!googleEmail || profile.email_verified === false) {
      return res.status(400).json({ success: false, message: 'Google account does not expose a verified email address' });
    }

    // 3. Find user by email or create new
    let user = await User.findOne({ email: googleEmail });

    if (!user) {
      user = await User.create({
        name: profile.name,
        email: googleEmail,
        password: Math.random().toString(36).substring(2, 10), // Random temporary password
        role: 'Buyer', // Default role for Google login
        profileImage: profile.picture || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(profile.name)}`,
        tier: 'Free',
        isEmailVerified: true,
      });
    } else if (!user.isEmailVerified) {
      user.isEmailVerified = true;
      user.emailOtpHash = undefined;
      user.emailOtpExpires = undefined;
      user.emailOtpAttempts = 0;
      user.emailOtpLastSentAt = undefined;
      await user.save();
    }

    // 4. Generate JWT Token
    const token = signToken(user._id);

    const cookieOptions = {
      expires: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
    };

    // 5. Send cookie and redirect back to frontend client dashboard
    res.cookie('token', token, cookieOptions);

    // Redirect to the client's home/dashboard url
    let clientRedirectUrl = process.env.CLIENT_REDIRECT_URL;
    const isLocalhostRedirect = clientRedirectUrl && (clientRedirectUrl.includes('localhost') || clientRedirectUrl.includes('127.0.0.1'));
    if (!clientRedirectUrl || ((process.env.NODE_ENV === 'production' || process.env.RENDER === 'true') && isLocalhostRedirect)) {
      clientRedirectUrl = (process.env.NODE_ENV === 'production' || process.env.RENDER === 'true')
        ? `https://${req.get('host')}`
        : 'http://localhost:5173';
    }
    res.redirect(clientRedirectUrl);

  } catch (error) {
    res.status(500).send(`Error in Google Authentication: ${error.message}`);
  }
};
