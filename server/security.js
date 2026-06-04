const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");
const Joi = require("joi");

const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "1h";
const BCRYPT_ROUNDS = Number(process.env.BCRYPT_ROUNDS || 10);

const getJwtSecret = () => String(process.env.JWT_SECRET || "").trim();
const getJwtExpiresIn = () => process.env.JWT_EXPIRES_IN || JWT_EXPIRES_IN;

const ensureJwtSecret = () => {
  if (!getJwtSecret()) {
    throw new Error("JWT_SECRET is missing in server/.env");
  }
};

const createAuthToken = (user) => {
  ensureJwtSecret();

  return jwt.sign(
    {
      userId: String(user._id),
      email: user.email,
    },
    getJwtSecret(),
    {
      expiresIn: getJwtExpiresIn(),
    }
  );
};

const verifyAuthToken = (token) => {
  const jwtSecret = getJwtSecret();

  if (!jwtSecret || !token) {
    return null;
  }

  try {
    return jwt.verify(token, jwtSecret);
  } catch {
    return null;
  }
};

const hashPasswordSecure = async (password) => ({
  passwordHash: await bcrypt.hash(String(password), BCRYPT_ROUNDS),
  passwordSalt: "bcrypt",
  passwordHashType: "bcrypt",
});

const isBcryptPassword = (user = {}) => user.passwordHashType === "bcrypt" || user.passwordSalt === "bcrypt";

const comparePasswordSecure = async (password, user) => {
  if (!user?.passwordHash) {
    return false;
  }

  if (isBcryptPassword(user)) {
    return bcrypt.compare(String(password), user.passwordHash);
  }

  return null;
};

const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: Number(process.env.RATE_LIMIT_MAX || 100),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: "Too many requests. Please try again later.",
  },
});

const authRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: Number(process.env.AUTH_RATE_LIMIT_MAX || 20),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: "Too many authentication attempts. Please try again later.",
  },
});

const validateBody = (schema) => (req, res, next) => {
  const { error, value } = schema.validate(req.body, {
    abortEarly: true,
    stripUnknown: true,
  });

  if (error) {
    const { AppError } = require("./errors");
    return next(new AppError(error.details[0]?.message || "Invalid request body.", 400));
  }

  req.body = value;
  return next();
};

const loginSchema = Joi.object({
  username: Joi.string().trim().min(1).required(),
  password: Joi.string().min(6).required(),
});

const signupSendOtpSchema = Joi.object({
  username: Joi.string().trim().min(1).required(),
  email: Joi.string().trim().email().required(),
  phoneNumber: Joi.string().trim().allow("").optional(),
  password: Joi.string().min(6).required(),
});

const signupVerifySchema = signupSendOtpSchema.keys({
  otp: Joi.string().trim().length(6).pattern(/^\d+$/).required(),
});

const googleLoginSchema = Joi.object({
  accessToken: Joi.string().trim().min(1).required(),
});

const profileUpdateSchema = Joi.object({
  username: Joi.string().trim().min(1).optional(),
  phoneNumber: Joi.string().trim().allow("").optional(),
}).or("username", "phoneNumber");

const passwordChangeSchema = Joi.object({
  otp: Joi.string().trim().length(6).pattern(/^\d+$/).required(),
  newPassword: Joi.string().min(6).required(),
  confirmPassword: Joi.string().valid(Joi.ref("newPassword")).required(),
});

const reportProblemSchema = Joi.object({
  category: Joi.string().trim().min(1).required(),
  otherCategory: Joi.string().trim().allow("").optional(),
  description: Joi.string().trim().min(1).required(),
  contactEmail: Joi.string().trim().email().required(),
  attachment: Joi.object({
    filename: Joi.string().trim().min(1).required(),
    mimeType: Joi.string()
      .trim()
      .valid("image/jpeg", "image/png", "application/pdf")
      .required(),
    contentBase64: Joi.string().trim().min(1).required(),
  })
    .optional()
    .allow(null),
});

module.exports = {
  JWT_EXPIRES_IN,
  createAuthToken,
  verifyAuthToken,
  hashPasswordSecure,
  comparePasswordSecure,
  isBcryptPassword,
  apiRateLimiter,
  authRateLimiter,
  validateBody,
  loginSchema,
  signupSendOtpSchema,
  signupVerifySchema,
  googleLoginSchema,
  profileUpdateSchema,
  passwordChangeSchema,
  reportProblemSchema,
};
