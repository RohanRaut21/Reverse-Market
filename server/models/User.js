import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { isValidEmailFormat } from '../utils/emailValidator.js';

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Please add a name'],
    trim: true,
  },
  email: {
    type: String,
    required: [true, 'Please add an email'],
    unique: true,
    trim: true,
    lowercase: true,
    validate: {
      validator: isValidEmailFormat,
      message: 'Please add a valid email',
    },
  },
  password: {
    type: String,
    required: [true, 'Please add a password'],
    minlength: 6,
    select: false, // Don't return password by default
  },
  role: {
    type: String,
    enum: ['Buyer', 'Seller'],
    default: 'Buyer',
  },
  tier: {
    type: String,
    enum: ['Free', 'Pro'],
    default: 'Free',
  },
  rating: {
    type: Number,
    default: 5.0,
  },
  profileImage: {
    type: String,
    default: '',
  },
  businessName: {
    type: String,
    default: '',
  },
  phone: {
    type: String,
    default: '',
  },
  isEmailVerified: {
    type: Boolean,
    default: false,
  },
  emailOtpHash: {
    type: String,
    select: false,
  },
  emailOtpExpires: {
    type: Date,
    select: false,
  },
  emailOtpAttempts: {
    type: Number,
    default: 0,
    select: false,
  },
  emailOtpLastSentAt: {
    type: Date,
    select: false,
  },
  joinedAt: {
    type: Date,
    default: Date.now,
  }
}, {
  timestamps: true,
});

// Encrypt password using bcrypt
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) {
    return next();
  }
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Match user entered password to hashed password in database
userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

const User = mongoose.model('User', userSchema);
export default User;
