const { AppError } = require("./errors");

const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

const notFoundHandler = (req, res, next) => {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
};

const errorHandler = (err, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  if (err?.code === 11000) {
    err = new AppError("This record already exists.", 409);
  }

  const statusCode = err instanceof AppError ? err.statusCode : Number(err.statusCode) || 500;
  const message =
    err instanceof AppError || statusCode < 500
      ? err.message || "Request failed."
      : "Internal server error.";

  if (statusCode >= 500 && !(err instanceof AppError && err.statusCode < 500)) {
    console.error("[API Error]", err);
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(err instanceof AppError && err.details ? { details: err.details } : {}),
  });
};

const sendSuccess = (res, statusCode, payload = {}) => {
  res.status(statusCode).json({
    success: true,
    ...payload,
  });
};

const handleMongoDuplicateError = (error, message = "This record already exists.") => {
  if (error?.code === 11000) {
    throw new AppError(message, 409);
  }

  throw error;
};

module.exports = {
  AppError,
  asyncHandler,
  notFoundHandler,
  errorHandler,
  sendSuccess,
  handleMongoDuplicateError,
};
