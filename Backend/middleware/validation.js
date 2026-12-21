import Joi from 'joi';
import zxcvbn from 'zxcvbn';

// Strong password regex: 8+ chars, 1 uppercase, 1 lowercase, 1 digit, 1 special char
const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&^#()[\]{}_\-+=~|:<>,./]).{8,}$/;

export const passwordSchema = Joi.string()
  .max(128)
  .pattern(PASSWORD_REGEX)
  .required()
  .custom((value, helpers) => {
    const evaluation = zxcvbn(value);
    if (evaluation.score < 2) {
      return helpers.message(
        'Password is too weak. Please use a mix of uppercase, lowercase, numbers, and symbols.'
      );
    }
    return value;
  })
  .messages({
    'string.empty': 'Password is required',
    'string.pattern.base':
      'Password must be at least 8 characters and include uppercase, lowercase, number, and special character.',
  });

// Validation schemas
export const schemas = {
  // User registration validation
  signup: Joi.object({
    name: Joi.string().min(2).max(100).trim().required().messages({
      'string.empty': 'Name is required',
      'string.min': 'Name must be at least 2 characters long',
      'string.max': 'Name cannot exceed 100 characters',
    }),
    email: Joi.string().email().lowercase().trim().required().messages({
      'string.email': 'Please enter a valid email address',
      'string.empty': 'Email is required',
    }),
    password: passwordSchema,
    phone: Joi.string().trim().max(20).optional(),
    organization: Joi.string().trim().max(120).optional(),
  }),

  // User login validation
  login: Joi.object({
    email: Joi.string().email().lowercase().trim().required().messages({
      'string.email': 'Please enter a valid email address',
      'string.empty': 'Email is required',
    }),
    password: Joi.string().max(128).required().messages({
      'string.empty': 'Password is required',
    }),
  }),

  verifyEmail: Joi.object({
    email: Joi.string().email().lowercase().trim().required(),
    code: Joi.string().trim().length(6).required(),
  }),

  forgotPassword: Joi.object({
    email: Joi.string().email().lowercase().trim().required(),
  }),

  resetPassword: Joi.object({
    email: Joi.string().email().lowercase().trim().required(),
    code: Joi.string().trim().length(6).required(),
    newPassword: passwordSchema,
  }),

  resendOtp: Joi.object({
    email: Joi.string().email().lowercase().trim().required(),
    type: Joi.string().valid('verification', 'password_reset').optional(),
  }),

  weatherCurrent: Joi.object({
    lat: Joi.number().min(-90).max(90).required(),
    lon: Joi.number().min(-180).max(180).optional(),
    lng: Joi.number().min(-180).max(180).optional(),
    save: Joi.boolean().truthy('true').falsy('false').optional(),
  })
    .or('lon', 'lng')
    .unknown(false),

  weatherHistory: Joi.object({
    lat: Joi.number().min(-90).max(90).required(),
    lon: Joi.number().min(-180).max(180).optional(),
    lng: Joi.number().min(-180).max(180).optional(),
    from: Joi.date().iso().optional(),
    to: Joi.date().iso().optional(),
    limit: Joi.number().integer().min(1).max(200).optional(),
  })
    .or('lon', 'lng')
    .unknown(false),

  weatherRefresh: Joi.object({
    lat: Joi.number().min(-90).max(90).required(),
    lon: Joi.number().min(-180).max(180).optional(),
    lng: Joi.number().min(-180).max(180).optional(),
  })
    .or('lon', 'lng')
    .unknown(false),
};

// Validation middleware factory
export const validate = (schema) => {
  return (req, res, next) => {
    const body = normalizeLonQuery({ ...req.body });
    const { error, value } = schema.validate(body, { abortEarly: false });

    if (error) {
      const errorMessages = error.details.map((detail) => detail.message);
      return res.status(400).json({
        error: 'Validation failed',
        messages: errorMessages,
      });
    }

    req.body = value;
    next();
  };
};

function normalizeLonQuery(raw) {
  if (raw.lon !== undefined && raw.lng === undefined) {
    raw.lng = Number(raw.lon);
  } else if (raw.lng !== undefined) {
    raw.lng = Number(raw.lng);
  }
  if (raw.lon !== undefined) raw.lon = Number(raw.lon);
  delete raw.lon;
  return raw;
}

export const validateQuery = (schema) => {
  return (req, res, next) => {
    const raw = normalizeLonQuery({ ...req.query });
    if (raw.lat !== undefined) raw.lat = Number(raw.lat);
    if (raw.limit !== undefined) raw.limit = Number(raw.limit);
    if (raw.save === 'true') raw.save = true;
    if (raw.save === 'false') raw.save = false;

    const { error, value } = schema.validate(raw, { abortEarly: false });

    if (error) {
      const errorMessages = error.details.map((detail) => detail.message);
      return res.status(400).json({
        error: 'Validation failed',
        messages: errorMessages,
      });
    }

    req.validatedQuery = value;
    next();
  };
};
