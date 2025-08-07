const { AppError } = require('./errorHandler');

/**
 * Middleware to validate request data using Joi schemas
 * @param {Object} schema - Joi validation schema
 * @returns {Function} Express middleware function
 */
const validateRequest = (schema) => {
  return (req, res, next) => {
    // Combine body, query, and params for validation
    const dataToValidate = {
      ...req.body,
      ...req.query,
      ...req.params
    };

    const { error, value } = schema.validate(dataToValidate, {
      abortEarly: false, // Return all validation errors
      stripUnknown: true, // Remove unknown fields
      allowUnknown: false // Don't allow unknown fields
    });

    if (error) {
      const errorMessage = error.details
        .map(detail => detail.message)
        .join(', ');
      
      return next(new AppError(
        `Validation error: ${errorMessage}`,
        400,
        'VALIDATION_ERROR'
      ));
    }

    // Replace request data with validated and sanitized data
    req.body = { ...req.body, ...value };
    next();
  };
};

module.exports = validateRequest;
