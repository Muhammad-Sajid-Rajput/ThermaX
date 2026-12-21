import Report from '../models/Report.js';
import WeatherSnapshot from '../models/WeatherSnapshot.js';
import SatelliteAnalysis from '../models/SatelliteAnalysis.js';
import AIAnalysis from '../models/AIAnalysis.js';
import { ROLES } from '../models/User.js';
import { REPORT_CATEGORIES } from '../constants/categories.js';
import { resolveDistrictAndCityAsync } from '../services/boundaryService.js';
import { enrichAndSaveSnapshot } from '../services/weatherService.js';
import { triggerReportEnrichment } from '../services/mlServiceClient.js';
import { snapToGrid } from '../services/anonymizationService.js';
import { assertTransition } from '../utils/reportLifecycle.js';
import { logAuditEvent } from '../middleware/auditLogger.js';
import crypto from 'crypto';


const VALID_CATEGORIES = Object.values(REPORT_CATEGORIES);
const MAX_CAUSES = 10;
const MAX_CAUSE_LENGTH = 80;

/** Validate the citizen-supplied `causes` array; returns the cleaned array. */
function parseCauses(raw) {
  if (raw == null) return [];
  if (!Array.isArray(raw)) {
    const err = new Error('Causes must be an array of strings.');
    err.statusCode = 400;
    throw err;
  }
  if (raw.length > MAX_CAUSES) {
    const err = new Error(`At most ${MAX_CAUSES} causes are accepted.`);
    err.statusCode = 400;
    throw err;
  }
  return raw.map((c) => {
    if (typeof c !== 'string' || !c.trim()) {
      const err = new Error('Each cause must be a non-empty string.');
      err.statusCode = 400;
      throw err;
    }
    if (c.trim().length > MAX_CAUSE_LENGTH) {
      const err = new Error(`Each cause must be at most ${MAX_CAUSE_LENGTH} characters.`);
      err.statusCode = 400;
      throw err;
    }
    return c.trim();
  });
}

/**
 * Validate the citizen-supplied observation time. Returns a Date or null.
 * It must be a real date and not in the future (small clock skew allowed).
 */
function parseObservedAt(raw) {
  if (raw == null || raw === '') return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) {
    const err = new Error('observedAt must be a valid date/time.');
    err.statusCode = 400;
    throw err;
  }
  // If the date is excessively in the future (> 14h, outside any timezone offset), reject
  if (d.getTime() > Date.now() + 14 * 60 * 60 * 1000) {
    const err = new Error('observedAt cannot be in the future.');
    err.statusCode = 400;
    throw err;
  }
  // If ahead of server UTC due to local client timezone or slight clock skew, clamp to now
  if (d.getTime() > Date.now()) {
    return new Date();
  }
  return d;
}

// NOTE: This controller never fabricates data. Database failures surface as
// 503; missing required fields surface as 400. There are no mock fallbacks.

// Statuses a non-admin may ever see on the public listing. Moderation
// internals (flagged / rejected) are admin-only; a public `?status=`
// value outside this list is rejected instead of honored.
const PUBLIC_REPORT_STATUSES = ['verified'];

export const getReports = async (req, res) => {
  try {
    const { status, severity, limit, area } = req.query;
    for (const [name, value] of Object.entries({ status, severity, area })) {
      if (value !== undefined && typeof value !== 'string') {
        return res.status(400).json({ error: `${name} must be a string` });
      }
    }
    if (area && area.length > 120) {
      return res.status(400).json({ error: 'area filter is too long' });
    }
    const isAdmin = req.user && String(req.user.role).toLowerCase() === ROLES.ADMIN;
    const filter = {};
    if (isAdmin) {
      if (status && status !== 'all') filter.status = status.toLowerCase();
    } else {
      // Public listing is verified-only: pending reports are unmoderated
      // citizen submissions and must not be browsable before review.
      if (status && status !== 'all' && status.toLowerCase() !== 'verified') {
        return res.status(400).json({
          error: 'Invalid status filter',
          message: 'Public report listing supports only: verified.',
        });
      }
      filter.status = 'verified';
    }
    if (severity && severity !== 'all') {
      const parsedSeverity = parseInt(severity, 10);
      if (!Number.isInteger(parsedSeverity) || parsedSeverity < 1 || parsedSeverity > 5) {
        return res.status(400).json({ error: 'severity must be an integer between 1 and 5' });
      }
      filter.severityLevel = parsedSeverity;
    }
    if (area && area !== 'all') {
      // Escape regex metacharacters: the area filter is a literal substring
      // search, not a user-supplied pattern (ReDoS hardening — a crafted
      // pattern like (a+)+$ would otherwise be evaluated server-side).
      const escapedArea = area.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.areaName = { $regex: escapedArea, $options: 'i' };
    }

    // Privacy: reporter name/email is populated for admins only. The
    // public endpoint must not hand every visitor PII alongside exact
    // GPS coordinates. (`isAdmin` was computed above, next to the
    // status-filter allowlist.)
    let query = Report.find(filter);
    if (isAdmin) {
      query = query.populate('user', 'name email');
    }
    query = query.sort({ createdAt: -1 });
    let cappedLimit = 100;
    if (limit !== undefined && limit !== '') {
      const parsed = parseInt(limit, 10);
      if (isNaN(parsed) || !/^-?\d+$/.test(String(limit).trim())) {
        return res.status(400).json({
          error: 'Validation failed',
          message: 'limit must be a valid integer',
        });
      }
      cappedLimit = Math.min(Math.max(parsed, 1), 1000);
    }
    query = query.limit(cappedLimit);

    const reports = await query;

    // Privacy: the public endpoint returns a safe DTO with no free-text
    // description. Exact GPS coordinates
    // (latitude/longitude + the `coordinates` virtual) and reporter identity
    // never leave the server for non-admins — map pins use the snapped
    // (grid-anonymized) location instead. Admins keep the full documents.
    const payload = isAdmin
      ? reports
      : reports.map((r) => {
          // Coarse 0.01 degree grid (~1.1 km) for the public DTO, even
          // though a finer snapped location is stored.
          const snapped =
            r.latitude != null && r.longitude != null
              ? snapToGrid(r.latitude, r.longitude, 0.01)
              : null;
          return {
            id: r._id,
            city: r.city,
            area: r.areaName,
            severity: r.severityLevel,
            category: r.category,
            status: r.status,
            causes: r.causes,
            observedAt: r.observedAt,
            source: r.source,
            location: snapped,
            createdAt: r.createdAt,
          };
        });

    res.json({
      message: 'Reports retrieved successfully',
      reports: payload,
      total: payload.length,
    });
  } catch (error) {
    console.error('getReports DB error:', error.message);
    res
      .status(503)
      .json({ error: 'Service unavailable', message: 'Database unavailable. Please try again.' });
  }
};

export const getReportStats = async (req, res) => {
  try {
    const counts = await Report.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    const statusMap = Object.fromEntries(counts.map((c) => [c._id, c.count]));
    const totalAll = await Report.countDocuments({});
    res.json({
      total: totalAll,
      pending: statusMap.pending || 0,
      verified: statusMap.verified || 0,
      flagged: statusMap.flagged || 0,
      rejected: statusMap.rejected || 0,
    });
  } catch (error) {
    console.error('getReportStats error:', error.message);
    res.status(503).json({ error: 'Service unavailable', message: 'Failed to compute report stats.' });
  }
};

export const submitReport = async (req, res) => {
  try {
    let data = req.body;

    if (req.body.reportData) {
      if (typeof req.body.reportData !== 'string' || req.body.reportData.length > 16 * 1024) {
        return res.status(400).json({ error: 'Validation failed', message: 'Invalid reportData JSON.' });
      }
      try {
        data = JSON.parse(req.body.reportData);
      } catch (e) {
        return res.status(400).json({ error: 'Validation failed', message: 'Invalid reportData JSON.' });
      }
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return res.status(400).json({ error: 'Validation failed', message: 'Report data must be an object.' });
    }
    // Prototype-pollution keys are never legitimate report fields.
    const hasPollutedKey = (obj) =>
      obj &&
      typeof obj === 'object' &&
      Object.keys(obj).some((k) => ['__proto__', 'constructor', 'prototype'].includes(k));
    if (hasPollutedKey(data) || hasPollutedKey(data.location)) {
      return res.status(400).json({ error: 'Validation failed', message: 'Invalid report fields.' });
    }
    for (const [field, max] of [['description', 1000], ['areaName', 120], ['city', 100]]) {
      const value = data[field];
      if (value !== undefined && value !== null && (typeof value !== 'string' || value.length > max)) {
        return res.status(400).json({
          error: 'Validation failed',
          message: `${field} must be a string of at most ${max} characters.`,
        });
      }
    }

    const { location, severity, severityLevel, description, areaName, city: clientCity, temperature, category, causes, observedAt } =
      data;
    const user = req.user || { _id: null, name: 'Anonymous', email: '', role: 'USER' };

    // Location is required: a heat report without coordinates is meaningless,
    // and defaulting to a city center would fabricate data.
    if (location !== undefined && location !== null && (typeof location !== 'object' || Array.isArray(location))) {
      return res.status(400).json({ error: 'Validation failed', message: 'Report location must be an object.' });
    }
    const lat = location?.lat ?? data.lat ?? data.latitude;
    const lng = location?.lng ?? data.lng ?? data.longitude;
    const isNumericInput = (v) =>
      typeof v === 'number' || (typeof v === 'string' && v.trim() !== '');
    const latNum = Number(lat);
    const lngNum = Number(lng);
    if (
      !isNumericInput(lat) ||
      !isNumericInput(lng) ||
      Number.isNaN(latNum) ||
      Number.isNaN(lngNum) ||
      latNum < -90 ||
      latNum > 90 ||
      lngNum < -180 ||
      lngNum > 180
    ) {
      return res.status(400).json({
        error: 'Validation failed',
        message: 'Report location (valid lat/lng) is required.',
      });
    }

    // Severity is required (1-5): never assume a default on the citizen's behalf.
    const severityNum = isNumericInput(severity ?? severityLevel) ? Number(severity ?? severityLevel) : NaN;
    if (!Number.isInteger(severityNum) || severityNum < 1 || severityNum > 5) {
      return res.status(400).json({
        error: 'Validation failed',
        message: 'Severity (integer 1-5) is required.',
      });
    }

    // Temperature is optional. When absent it stays null — never a fake 38.0.
    const tempNum = temperature == null ? null : isNumericInput(temperature) ? Number(temperature) : NaN;
    if (tempNum != null && (Number.isNaN(tempNum) || tempNum < -50 || tempNum > 70)) {
      return res.status(400).json({
        error: 'Validation failed',
        message: 'Temperature must be a plausible number when provided.',
      });
    }

    // Category comes from a closed enum — never store free text.
    const categoryValue = category === undefined || category === null ? REPORT_CATEGORIES.URBAN_HEAT_ISLAND : category;
    if (!VALID_CATEGORIES.includes(categoryValue)) {
      return res.status(400).json({
        error: 'Validation failed',
        message: `Category must be one of: ${VALID_CATEGORIES.join(', ')}.`,
      });
    }

    // Citizen-supplied context the frontend collects (previously dropped).
    let causesList;
    let observedAtDate;
    try {
      causesList = parseCauses(causes);
      observedAtDate = parseObservedAt(observedAt);
    } catch (validationError) {
      return res.status(validationError.statusCode || 400).json({
        error: 'Validation failed',
        message: validationError.message,
      });
    }

    // Server-side Pakistan boundary & city resolution. Any location inside
    // Pakistan is accepted and resolved to its actual city/town; coordinates
    // outside Pakistan are rejected.
    const geofence = await resolveDistrictAndCityAsync(latNum, lngNum, clientCity);
    if (!geofence.city) {
      return res.status(400).json({
        error: 'Validation failed',
        message: 'Report location is outside Pakistan.',
      });
    }
    const city = geofence.city;
    const snappedCoords = snapToGrid(latNum, lngNum);

    const reportData = {
      user: user._id,
      userId: user._id,
      latitude: latNum,
      longitude: lngNum,
      location: { lat: latNum, lng: lngNum },
      snappedLocation: snappedCoords,
      areaName: (areaName || geofence.areaName || '').slice(0, 120),
      district: geofence.district,
      city,
      severityLevel: severityNum,
      severity: severityNum,
      ambientTemp: tempNum,
      temperature: tempNum,
      description,
      category: categoryValue,
      causes: causesList,
      observedAt: observedAtDate,
      source: 'Citizen',
      status: 'pending',
      reportRef: `HTX-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
    };

    const newReport = new Report(reportData);
    await newReport.save();

    // Log PDPB Privacy & Governance Audit Event
    logAuditEvent({
      action: 'REPORT_SUBMITTED',
      performedBy: user._id,
      targetType: 'REPORT',
      targetId: newReport._id,
      details: { district: geofence.district, city, snappedCoords },
      req
    });

    // Weather snapshot enrichment runs first; the ML trigger fires only
    // after it settles. enrichAndSaveSnapshot never rejects — it resolves
    // null when the provider is unavailable — so by the time enrichment
    // runs, weather is either complete or explicitly unavailable. The ML
    // pipeline must never run QC against a snapshot that is still in
    // flight. Submission itself stays non-blocking: the 201 below is sent
    // without awaiting either step, and the ML client retries failures
    // with backoff (see mlServiceClient).
    enrichAndSaveSnapshot(newReport._id, latNum, lngNum)
      .then(async (snapshot) => {
        if (snapshot) {
          newReport.weatherSnapshotRef = snapshot._id;
          await newReport.save();
        } else {
          console.warn(
            `Weather unavailable for report ${newReport._id}: ML enrichment will run with an explicit no-weather state.`
          );
        }
      })
      .catch((err) => console.warn('Weather snapshot async error:', err.message))
      .finally(() => {
        // Non-blocking ML trigger call — after weather has settled.
        triggerReportEnrichment(newReport._id);
      });

    res
      .status(201)
      .json({ message: 'Report submitted successfully', report: newReport });
  } catch (error) {
    console.error('Submit error:', error);
    res
      .status(503)
      .json({ error: 'Service unavailable', message: 'Could not save the report. Please try again.' });
  }
};

export const getMyReports = async (req, res) => {
  try {
    const userId = req.user._id;
    const parsedLimit = parseInt(req.query.limit, 10);
    const cappedLimit = Number.isInteger(parsedLimit)
      ? Math.min(Math.max(parsedLimit, 1), 500)
      : 500;
    const parsedPage = parseInt(req.query.page, 10);
    const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
    const reports = await Report.find({ $or: [{ user: userId }, { userId }] })
      .sort({ createdAt: -1 })
      .skip((page - 1) * cappedLimit)
      .limit(cappedLimit);
    res.json({ reports, user: req.user });
  } catch (error) {
    console.error('getMyReports DB error:', error.message);
    res
      .status(503)
      .json({ error: 'Service unavailable', message: 'Database unavailable. Please try again.' });
  }
};

export const getReportById = async (req, res) => {
  try {
    const { id } = req.params;
    const report = await Report.findById(id)
      .populate('weatherSnapshotRef')
      .populate('satelliteAnalysisRef')
      .populate('aiAnalysisRef');

    if (!report) {
      return res.status(404).json({ error: 'Report not found' });
    }

    res.json({ report });
  } catch (error) {
    console.error('getReportById DB error:', error.message);
    res
      .status(503)
      .json({ error: 'Service unavailable', message: 'Database unavailable. Please try again.' });
  }
};

export const updateReportStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body || {};
    if (typeof status !== 'string') {
      return res.status(400).json({ error: 'Invalid status', message: 'status must be a string.' });
    }

    const report = await Report.findById(id);
    if (!report) return res.status(404).json({ error: 'Report not found' });
    const previousStatus = report.status;

    // Enforce the lifecycle state machine in one place. Illegal moves
    // (e.g. rejected → verified) and unknown statuses are 400.
    let nextStatus;
    try {
      nextStatus = assertTransition(report.status, status);
    } catch (transitionError) {
      return res.status(transitionError.statusCode || 400).json({
        error: 'Invalid status transition',
        code: transitionError.code,
        message: transitionError.message,
      });
    }

    report.status = nextStatus;
    await report.save();

    if (req.user) {
      logAuditEvent({
        action: 'REPORT_MODERATE',
        performedBy: req.user._id,
        targetType: 'Report',
        targetId: report._id,
        details: { from: previousStatus, to: nextStatus, area: report.areaName },
      }).catch((err) => console.error('Audit log error:', err));
    }

    res.json({ message: 'Report status updated', report });
  } catch (error) {
    console.error('updateReportStatus DB error:', error.message);
    res
      .status(503)
      .json({ error: 'Service unavailable', message: 'Database unavailable. Please try again.' });
  }
};

export const deleteReport = async (req, res) => {
  try {
    const { id } = req.params;
    const report = await Report.findById(id);
    if (!report) return res.status(404).json({ error: 'Report not found' });

    const isAdmin = String(req.user?.role || '').toLowerCase() === ROLES.ADMIN;
    const requesterId = String(req.user?._id || '');
    const isOwner =
      (report.user && String(report.user) === requesterId) ||
      (report.userId && String(report.userId) === requesterId);

    // Citizen self-delete is legitimate but narrow: only the owner's own
    // report, and only while it is still pending (unmoderated). Anything
    // under moderation is evidence — only an admin can remove it.
    if (!isAdmin) {
      if (!isOwner) {
        return res.status(403).json({
          error: 'Access denied',
          message: 'You can only delete your own reports.',
        });
      }
      if (report.status !== 'pending') {
        return res.status(400).json({
          error: 'Cannot delete report',
          code: 'DELETE_ONLY_PENDING',
          message: `Reports with status '${report.status}' can only be deleted by an admin.`,
        });
      }
    }

    // Cascade: leave no orphaned enrichment rows behind.
    await WeatherSnapshot.deleteMany({ report: report._id });
    await SatelliteAnalysis.deleteMany({ report: report._id });
    await AIAnalysis.deleteMany({ report: report._id });



    const deleteFilter = isAdmin
      ? { _id: id }
      : {
          _id: id,
          status: 'pending',
          $or: [{ user: req.user?._id }, { userId: req.user?._id }],
        };

    const deleted = await Report.findOneAndDelete(deleteFilter);
    if (!deleted) {
      return res.status(400).json({
        error: 'Cannot delete report',
        code: 'DELETE_ONLY_PENDING',
        message: `Reports with status '${report.status}' can only be deleted by an admin.`,
      });
    }

    if (req.user) {
      logAuditEvent({
        action: 'REPORT_DELETED',
        performedBy: req.user._id,
        targetType: 'Report',
        targetId: report._id,
        details: { status: report.status, byAdmin: isAdmin },
      }).catch((err) => console.error('Audit log error:', err));
    }

    res.json({ message: 'Report deleted successfully' });
  } catch (error) {
    console.error('deleteReport DB error:', error.message);
    res
      .status(503)
      .json({ error: 'Service unavailable', message: 'Database unavailable. Please try again.' });
  }
};

export const getUserReports = getMyReports;

export default {
  getReports,
  submitReport,
  getMyReports,
  getReportById,
  updateReportStatus,
  deleteReport,
  getUserReports,
};
