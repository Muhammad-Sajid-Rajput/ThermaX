import express from 'express';
import mongoose from 'mongoose';
import { optionalAuth } from '../middleware/auth.js';
import Report from '../models/Report.js';
import Hotspot from '../models/Hotspot.js';
import { dbFailureStatus } from '../utils/dbErrors.js';
import { currentHotspotRunFilter } from '../utils/currentHotspotRunFilter.js';

const router = express.Router();

const haversineKm = (lat1, lng1, lat2, lng2) => {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

router.get('/snapshot', optionalAuth, async (req, res) => {
  try {
    // Optional location scope: ?lat=&lng=&radiusKm= adds a `local`
    // block with the same KPI shape counted within the radius, so
    // the dashboard can show analytics near the user. Pakistan
    // totals above stay untouched for every other caller.
    const hasLat = req.query.lat !== undefined;
    const hasLng = req.query.lng !== undefined;
    let localScope = null;
    if (hasLat || hasLng) {
      const lat = Number(req.query.lat);
      const lng = Number(req.query.lng);
      const radiusKm = Math.min(
        200,
        Math.max(5, Number(req.query.radiusKm) || 50)
      );
      if (
        !Number.isFinite(lat) || lat < -90 || lat > 90 ||
        !Number.isFinite(lng) || lng < -180 || lng > 180
      ) {
        return res.status(400).json({
          error: 'Invalid location',
          message: 'lat and lng must be valid coordinates.',
        });
      }
      localScope = { lat, lng, radiusKm };
    }
    // Phase 5/6: hotspot KPIs resolve the publication pointer first so they
    // count exactly the current run per city — the same set /hotspots serves.
    // Counting {status:'active'} alone would double-count the retained
    // previous run.
    const runFilter = await currentHotspotRunFilter();
    const [totalReports, pendingReports, approvedReports, rejectedReports, activeHotspots] = await Promise.all([
      Report.countDocuments({}),
      Report.countDocuments({ status: 'pending' }),
      Report.countDocuments({ status: 'verified' }),
      Report.countDocuments({ status: 'rejected' }),
      Hotspot.countDocuments({ status: 'active', ...runFilter }),
    ]);

    // Real per-day aggregation over the last 7 calendar days (UTC):
    // group by calendar day, zero-fill days with no reports, and label each
    // bucket with its actual weekday — never hardcoded "1 report per day".
    const now = new Date();
    const dayStarts = [];
    for (let i = 6; i >= 0; i--) {
      dayStarts.push(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i)));
    }
    const perDay = await Report.aggregate([
      { $match: { createdAt: { $gte: dayStarts[0] } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          count: { $sum: 1 },
        },
      },
    ]);
    const countsByDay = new Map(perDay.map((d) => [d._id, d.count]));
    const trend = dayStarts.map((d) => ({
      label: d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
      reports: countsByDay.get(d.toISOString().slice(0, 10)) || 0,
    }));

    const criticalHotspots = await Hotspot.countDocuments({ status: 'active', severity: 'critical', ...runFilter });
    // TVI-derived risk tier is a separate signal from temperature severity:
    // `severity: 'critical'` = peak citizen temperature ≥ 43°C,
    // `riskTier: 'critical'` = TVI ≥ 0.65 (heat + reports + population).
    const criticalRiskTierHotspots = await Hotspot.countDocuments({ status: 'active', riskTier: 'critical', ...runFilter });

    let local = null;
    if (localScope) {
      const [scopedReports, scopedHotspots] = await Promise.all([
        Report.find({}, 'latitude longitude status').lean(),
        Hotspot.find(
          { status: 'active', ...runFilter },
          'centroid severity riskTier'
        ).lean(),
      ]);
      const nearReports = scopedReports.filter(
        (r) =>
          Number.isFinite(r.latitude) &&
          Number.isFinite(r.longitude) &&
          haversineKm(localScope.lat, localScope.lng, r.latitude, r.longitude) <=
            localScope.radiusKm
      );
      const nearHotspots = scopedHotspots.filter(
        (h) =>
          Number.isFinite(h.centroid?.lat) &&
          Number.isFinite(h.centroid?.lng) &&
          haversineKm(
            localScope.lat,
            localScope.lng,
            h.centroid.lat,
            h.centroid.lng
          ) <= localScope.radiusKm
      );
      const countBy = (rows, status) =>
        rows.filter((r) => r.status === status).length;
      const localPending = countBy(nearReports, 'pending');
      const localApproved = countBy(nearReports, 'verified');
      const localRejected = countBy(nearReports, 'rejected');
      const localCritical = nearHotspots.filter(
        (h) => h.severity === 'critical'
      ).length;
      const localCriticalRisk = nearHotspots.filter(
        (h) => h.riskTier === 'critical'
      ).length;
      local = {
        radiusKm: localScope.radiusKm,
        totalReports: nearReports.length,
        pendingReports: localPending,
        approvedReports: localApproved,
        rejectedReports: localRejected,
        activeHotspots: nearHotspots.length,
        criticalHotspots: localCritical,
        criticalRiskTierHotspots: localCriticalRisk,
        kpis: [
          { label: 'Total Reports', value: String(nearReports.length), change: `${localPending} pending`, tone: 'neutral' },
          { label: 'Active Hotspots', value: String(nearHotspots.length), change: `${localCritical} temp-severity critical · ${localCriticalRisk} TVI-critical`, tone: 'warm' },
          { label: 'Validated Reports', value: String(localApproved), change: `${localRejected} rejected`, tone: 'cool' },
          { label: 'Pending Review', value: String(localPending), change: 'Awaiting moderation', tone: 'hot' },
        ],
      };
    }

    res.json({
      kpis: [
        { label: 'Total Reports', value: String(totalReports), change: `${pendingReports} pending`, tone: 'neutral' },
        { label: 'Active Hotspots', value: String(activeHotspots), change: `${criticalHotspots} temp-severity critical · ${criticalRiskTierHotspots} TVI-critical`, tone: 'warm' },
        { label: 'Validated Reports', value: String(approvedReports), change: `${rejectedReports} rejected`, tone: 'cool' },
        { label: 'Pending Review', value: String(pendingReports), change: 'Awaiting moderation', tone: 'hot' },
      ],
      charts: { trend },
      totalReports,
      pendingReports,
      approvedReports,
      rejectedReports,
      activeHotspots,
      criticalHotspots,
      criticalRiskTierHotspots,
      ...(local ? { local } : {}),
      // Derived from the live DB connection — never a hardcoded claim.
      systemHealth: mongoose.connection.readyState === 1 ? 'operational' : 'degraded',
      lastUpdated: new Date().toISOString(),
    });
  } catch (error) {
    res.status(dbFailureStatus(error)).json({
      error: 'Failed to fetch dashboard data',
      message: process.env.NODE_ENV === 'development' ? error.message : 'An error occurred fetching dashboard data',
    });
  }
});

export { router as dashboardRoutes };
