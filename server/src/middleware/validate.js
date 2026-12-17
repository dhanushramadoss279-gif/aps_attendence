const { badRequest } = require('../utils/http');

/** Validate req[source] with a zod schema and replace it with the parsed value */
const validate = (schema, source = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[source] ?? {});
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return next(badRequest(details[0]?.message || 'Invalid input', details));
  }
  if (source === 'query') req.validQuery = result.data;
  else req[source] = result.data;
  return next();
};

module.exports = { validate };
