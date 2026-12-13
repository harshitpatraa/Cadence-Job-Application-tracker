import jwt from 'jsonwebtoken';
import { isProd } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export const notFoundHandler = (req, _res, next) =>
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`, { code: 'ROUTE_NOT_FOUND' }));

// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, _req, res, _next) => {
  let { statusCode = 500, message = 'Something went wrong', code, errors } = err;

  if (err.code === 11000) {
    statusCode = 409;
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    message = `That ${field} is already in use`;
    code = 'DUPLICATE';
    errors = [{ field, message }];
  } else if (err.name === 'CastError') {
    statusCode = 400;
    message = 'Invalid identifier';
    code = 'INVALID_ID';
  } else if (err.name === 'ValidationError' && err.errors) {
    statusCode = 400;
    message = 'Check the highlighted fields';
    code = 'VALIDATION_ERROR';
    errors = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
  } else if (err instanceof jwt.JsonWebTokenError) {
    statusCode = 401;
    message = 'Invalid session';
    code = 'TOKEN_INVALID';
  } else if (err.name === 'MulterError') {
    // Problems with an uploaded file (too big, wrong field name, too many parts).
    statusCode = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    code = err.code === 'LIMIT_FILE_SIZE' ? 'FILE_TOO_LARGE' : 'BAD_UPLOAD';
    message = err.code === 'LIMIT_FILE_SIZE' ? 'That file is too large. The maximum size is 5 MB.' : 'The upload was not valid. Send one file in the "resume" field.';
    errors = [{ field: 'resume', message }];
  } else if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Request body is not valid JSON';
    code = 'BAD_JSON';
  }

  if (statusCode >= 500) console.error(err);

  res.status(statusCode).json({
    success: false,
    message: statusCode >= 500 && isProd ? 'Something went wrong' : message,
    ...(code && { code }),
    ...(errors && { errors }),
    ...(!isProd && statusCode >= 500 && { stack: err.stack }),
  });
};
