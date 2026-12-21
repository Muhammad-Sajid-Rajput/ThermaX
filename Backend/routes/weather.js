import express from 'express';
import rateLimit from 'express-rate-limit';
import {
  authenticate,
  authorizeAdmin,
  optionalAuth,
} from '../middleware/auth.js';
import { validate, validateQuery, schemas } from '../middleware/validation.js';
import * as weatherController from '../controllers/weatherController.js';

const router = express.Router();

const weatherLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: {
    error: 'Too many weather requests. Please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

router.use(weatherLimiter);

router.get(
  '/current',
  optionalAuth,
  validateQuery(schemas.weatherCurrent),
  // Reading weather is public; persisting a snapshot (save=true) writes
  // to the database and requires a signed-in user.
  (req, res, next) => {
    if (req.validatedQuery?.save && !req.user) {
      return res.status(401).json({
        error: 'Authentication required',
        message: 'Sign in to save weather snapshots.',
      });
    }
    return next();
  },
  weatherController.getCurrent
);

router.get(
  '/history',
  authenticate,
  validateQuery(schemas.weatherHistory),
  weatherController.getHistory
);

router.get(
  '/analytics/summary',
  authenticate,
  authorizeAdmin,
  weatherController.getAnalyticsSummary
);

router.post(
  '/refresh',
  authenticate,
  authorizeAdmin,
  validate(schemas.weatherRefresh),
  weatherController.refreshWeather
);

export { router as weatherRoutes };
