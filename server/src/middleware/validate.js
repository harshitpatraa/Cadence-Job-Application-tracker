import { ApiError } from '../utils/ApiError.js';

// validate(schema) checks req.body; validate(schema, 'query') checks req.query.
// On success the cleaned, coerced value replaces the original so controllers can trust it.
export const validate =
  (schema, source = 'body') =>
  (req, _res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const errors = result.error.issues.map((i) => ({
        field: i.path.join('.'),
        message: i.message,
      }));
      return next(ApiError.badRequest('Check the highlighted fields', { code: 'VALIDATION_ERROR', errors }));
    }
    req[source] = result.data;
    next();
  };
