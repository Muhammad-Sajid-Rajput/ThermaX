// Load .env before any module that reads process.env at import time
// (rate limiters, email service, route cookie options).
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';

import { authRoutes } from './routes/auth.js';
import { userRoutes } from './routes/users.js';
import { reportRoutes } from './routes/reports.js';
import { heatmapRoutes } from './routes/heatmap.js';
import { hotspotRoutes } from './routes/hotspots.js';
import { dashboardRoutes } from './routes/dashboard.js';
import { exportRoutes } from './routes/exports.js';
import { weatherRoutes } from './routes/weather.js';
import { adminRoutes } from './routes/admin.js';
import { insightsRoutes } from './routes/insights.js';
import geocodeRoutes from './routes/geocode.js';
import { apiLimiter } from './middleware/rateLimiters.js';


const app = express();
// Unset NODE_ENV is production-like (fail closed), not development.
const NODE_ENV = process.env.NODE_ENV || 'production';

// Trust the first proxy (nginx / load balancer) so rate limiting and
// secure cookies see the real client IP.
app.set('trust proxy', 1);

// Security settings & headers
app.disable('x-powered-by');
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        connectSrc: ["'self'", 'http:', 'https:'],
      },
    },
  })
);

const rawFrontendOrigins = process.env.FRONTEND_URL || 'http://localhost:5173';
const allowedFrontendOrigins = rawFrontendOrigins
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);
const localOriginPattern = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) {
        callback(null, true);
        return;
      }
      const normalized = origin.trim().replace(/\/+$/, '');
      // Exact configured origins only. A wildcard *.vercel.app rule would
      // trust every deployment anyone creates on that platform with
      // credentialed CORS. Localhost is explicit-development only.
      if (
        allowedFrontendOrigins.includes(normalized) ||
        (NODE_ENV === 'development' && localOriginPattern.test(normalized))
      ) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true,
  })
);

// Middleware
app.use(cookieParser());
// No public static mount for uploads: export files are served only by
// the admin-only download route, never by guessing a URL.
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb', parameterLimit: 100 }));
app.use('/api/', apiLimiter);

// ─── API Router Mounts (Supports both /api/v1/ and legacy /api/) ───────────
const routeMap = [
  ['/auth', authRoutes],
  ['/users', userRoutes],
  ['/reports', reportRoutes],
  ['/report', reportRoutes],
  ['/weather', weatherRoutes],
  ['/heatmap', heatmapRoutes],
  ['/hotspots', hotspotRoutes],
  ['/dashboard', dashboardRoutes],
  ['/exports', exportRoutes],
  ['/admin', adminRoutes],
  ['/insights', insightsRoutes],
  ['/geocode', geocodeRoutes],
];

routeMap.forEach(([path, router]) => {
  app.use(`/api/v1${path}`, router);
  app.use(`/api${path}`, router);
});

// Health check endpoint
app.get(['/health', '/api/health', '/api/v1/health'], (req, res) => {
  res.json({
    status: 'OK',
    version: '1.0.0',
    apiVersion: 'v1',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    error: 'Something went wrong!',
    message: NODE_ENV === 'development' ? err.message : 'Internal server error',
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

export default app;
