import express from 'express';
import { optionalAuth } from '../middleware/auth.js';
import Report from '../models/Report.js';
import { dbFailureStatus } from '../utils/dbErrors.js';
import { snapToGrid } from '../services/anonymizationService.js';

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const router = express.Router();

router.get('/', optionalAuth, async (req, res) => {
  try {
    // Privacy + honesty: the public heatmap plots grid-anonymized snapped
    // points — never a citizen's exact GPS. Only verified reports feed the
    // heatmap; pending, flagged, and rejected submissions are excluded.
    const query = {
      status: 'verified',
    };
    if (typeof req.query.city === 'string' && req.query.city.trim()) {
      const cityParam = req.query.city.trim();
      query.city = { $regex: `^${escapeRegex(cityParam)}$`, $options: 'i' };
    }
    const reports = await Report.find(query).select('snappedLocation latitude longitude severityLevel status').limit(1000);
    // Reports without a snapped grid point fall back to snapToGrid on their real coordinates.
    // Rows without coordinates or severity are skipped.
    const heatmap = reports
      .map(r => {
        const snapped = (r.snappedLocation?.lat != null && r.snappedLocation?.lng != null)
          ? r.snappedLocation
          : snapToGrid(r.latitude, r.longitude);
        if (!snapped || snapped.lat == null || snapped.lng == null || r.severityLevel == null) return null;
        return {
          lat: snapped.lat,
          lng: snapped.lng,
          intensity: Math.min(1.0, r.severityLevel / 5),
        };
      })
      .filter(Boolean);
    res.json({ message: 'Heatmap data retrieved successfully', heatmap, total: heatmap.length, lastUpdated: new Date().toISOString() });
  } catch (error) {
    res.status(dbFailureStatus(error)).json({
      error: 'Failed to fetch heatmap data',
      message: process.env.NODE_ENV === 'development' ? error.message : 'An error occurred fetching heatmap data',
      heatmap: [],
    });
  }
});

export { router as heatmapRoutes };
