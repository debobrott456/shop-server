const { validationResult } = require('express-validator');

/**
 * Runs after express-validator chains; returns 422 with all errors if any failed.
 */
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ message: 'Validation failed', errors: errors.array() });
  }
  next();
};

module.exports = validate;
