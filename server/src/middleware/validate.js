const ApiError = require('../utils/ApiError');

function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse({ body: req.body, query: req.query, params: req.params });
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.filter((part) => part !== 'body').join('.') || 'request',
        message: issue.message,
      }));
      return next(new ApiError(400, 'Validation failed', details));
    }
    req.body = result.data.body;
    req.validatedQuery = result.data.query;
    req.validatedParams = result.data.params;
    return next();
  };
}

module.exports = validate;
