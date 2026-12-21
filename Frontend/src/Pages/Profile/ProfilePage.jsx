import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNavigate, Link } from 'react-router-dom';
import {
  Calendar,
  FileText,
  MapPin,
  Thermometer,
  CheckCircle,
  Clock,
  AlertTriangle,
  XCircle,
  ArrowLeft,
  ArrowRight,
  Flag,
  Flame,
  CheckCircle2,
  Phone,
  Building2,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import { fetchMyReports, fetchCurrentUser, formatTimestamp, deleteAccount } from '../../services/api';
import { formatAdminDate } from '../../utils/formatDate.js';
import { toast } from 'react-hot-toast';
import Panel from '../../components/ui/Panel';
import SectionHeading from '../../components/ui/SectionHeading';
import { ConfirmDialog } from '../../components/ui/Modal';
import {
  SYNTHETIC_LABEL,
  canonicalStatus,
  humaniseCategory,
  isSyntheticReport,
  severityLabel,
  statusLabel,
} from '../../utils/reportLabels.js';

function ProfilePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [profileUser, setProfileUser] = useState(user);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  const handleDeleteAccount = async () => {
    setIsDeletingAccount(true);
    try {
      await deleteAccount(profileUser?._id);
      toast.success('Your account has been deleted.');
      await logout();
      navigate('/signup');
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to delete account.';
      toast.error(msg);
      setIsDeletingAccount(false);
      setShowDeleteModal(false);
    }
  };

  // Sync profileUser with AuthContext and fetch /me if createdAt is missing
  useEffect(() => {
    if (user) {
      setProfileUser((prev) => ({ ...prev, ...user }));
    }
    fetchCurrentUser()
      .then((freshUser) => {
        if (freshUser) {
          setProfileUser((prev) => ({ ...prev, ...freshUser }));
        }
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    loadUserReports();
  }, []);

  const loadUserReports = async () => {
    try {
      setLoading(true);
      setLoadError(false);
      const data = await fetchMyReports();
      const list = data?.reports || [];
      setReports(list);
    } catch {
      // Shown as an error state with retry, never as zero statistics.
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  const stats = useMemo(() => {
    const total = reports.length;
    const countByStatus = (status) =>
      reports.filter((r) => canonicalStatus(r.status) === status).length;
    const verified = countByStatus('verified');
    const pending = countByStatus('pending');
    const flagged = countByStatus('flagged');
    const rejected = countByStatus('rejected');

    const severityValues = reports
      .map((r) => Number(r.severityLevel ?? r.severity))
      .filter((v) => Number.isFinite(v) && v >= 1 && v <= 5);
    const avgSeverity = severityValues.length > 0
      ? (severityValues.reduce((sum, v) => sum + v, 0) / severityValues.length).toFixed(1)
      : 'Not recorded';

    return {
      totalReports: total,
      verifiedReports: verified,
      pendingReports: pending,
      flaggedReports: flagged,
      rejectedReports: rejected,
      flaggedOrRejected: flagged + rejected,
      avgSeverity,
    };
  }, [reports]);

  const getRoleBadge = (role) => {
    const normalized = String(role || '').toUpperCase();
    if (normalized === 'ADMIN') {
      return {
        label: 'Administrator',
        className: 'bg-slate-100 text-slate-800 border border-slate-200',
      };
    }
    if (normalized === 'USER' || normalized === 'CITIZEN') {
      return {
        label: 'Citizen Contributor',
        className: 'bg-green-100 text-green-800 border border-green-200',
      };
    }
    return {
      label: humaniseCategory(role) || 'Role not recorded',
      className: 'bg-slate-100 text-slate-700 border border-slate-200',
    };
  };

  const renderStatusBadge = (status) => {
    const key = canonicalStatus(status);
    const styles = {
      verified: 'bg-green-100 text-green-800 border-green-200',
      flagged: 'bg-amber-100 text-amber-800 border-amber-200',
      rejected: 'bg-red-100 text-red-800 border-red-200',
      pending: 'bg-amber-100 text-amber-800 border-amber-200',
    };
    const icons = { verified: CheckCircle, flagged: Flag, rejected: XCircle, pending: Clock };
    const Icon = icons[key] || Clock;
    return (
      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold border ${styles[key] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
        <Icon className="w-3.5 h-3.5" />
        {statusLabel(status)}
      </span>
    );
  };

  const getSeverityBadge = (severity) => {
    if (!severityLabel(severity)) return 'bg-slate-50 text-slate-700 border-slate-200';
    const sev = Number(severity);
    if (sev >= 4) return 'bg-red-50 text-red-700 border-red-200';
    if (sev === 3) return 'bg-orange-50 text-orange-700 border-orange-200';
    return 'bg-green-50 text-green-700 border-green-200';
  };

  const roleInfo = getRoleBadge(profileUser?.role);
  const statValue = (value) =>
    loading ? (
      <span className="inline-block h-7 w-12 animate-pulse rounded bg-slate-200 align-middle" role="status" aria-label="Loading" />
    ) : loadError ? (
      <span className="text-base font-semibold text-slate-600">Not available</span>
    ) : (
      value
    );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="border-b-2 border-green-800 pb-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-widest text-green-800">Your account</p>
            <h1 className="mt-1 font-serif text-3xl font-bold text-slate-900 sm:text-4xl">My Profile</h1>
            <p className="mt-1 max-w-xl text-sm leading-snug text-slate-600 sm:text-base">
              Your account details and the reports you have submitted
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="flex min-h-11 items-center gap-2 self-start border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-green-50 hover:text-green-900 sm:self-auto cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
          >
            <ArrowLeft className="w-4 h-4 text-slate-600" aria-hidden="true" />
            Back to Dashboard
          </button>
        </div>
      </div>

      <div>
        <div className="grid items-start gap-4 lg:grid-cols-[330px_minmax(0,1fr)]">
          {/* Profile Identity Card */}
          <div>
            <Panel padding="none" className="flex w-full flex-col gap-4 rounded-none! border-slate-300 bg-white p-5">
              <div>
                <div className="flex flex-col items-center text-center pb-4 border-b border-slate-100">
                  <div className="relative mb-3 flex h-20 w-20 items-center justify-center bg-green-800 font-serif text-3xl font-bold text-white" aria-hidden="true">
                    {profileUser?.name?.charAt(0)?.toUpperCase() || '?'}
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 leading-tight">
                    {profileUser?.name || 'Name not recorded'}
                  </h2>
                  <p className="mt-1 text-xs text-slate-600 break-all px-2 max-w-full font-mono" title={profileUser?.email}>
                    {profileUser?.email}
                  </p>
                  <div className="mt-2.5 flex items-center gap-1.5 flex-wrap justify-center">
                    <span className={`inline-flex items-center px-3 py-0.5 text-xs font-semibold ${roleInfo.className}`}>
                      {roleInfo.label}
                    </span>
                    {profileUser?.isEmailVerified && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold bg-green-50 text-green-700 border border-green-200">
                        <CheckCircle2 className="w-3.5 h-3.5 text-green-700" />
                        Verified
                      </span>
                    )}
                  </div>
                </div>

                {/* Profile Details List */}
                <div className="mt-4 space-y-2.5">
                  {/* Member Since */}
                  <div className="flex items-start gap-3 bg-slate-50 p-3 border border-slate-200">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center bg-green-50 text-green-800 mt-0.5">
                      <Calendar className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">Member Since</p>
                      <p className="text-sm font-semibold text-slate-800 mt-0.5 break-words">
                        {profileUser?.createdAt &&
                        !Number.isNaN(new Date(profileUser.createdAt).getTime())
                          ? formatAdminDate(profileUser.createdAt)
                          : 'Not recorded'}
                      </p>
                    </div>
                  </div>

                  {/* Phone (if available) */}
                  {profileUser?.phone && (
                    <div className="flex items-start gap-3 bg-slate-50 p-3 border border-slate-200">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center bg-green-50 text-green-800 mt-0.5">
                        <Phone className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">Phone</p>
                        <p className="text-sm font-semibold text-slate-800 mt-0.5 break-words">{profileUser.phone}</p>
                      </div>
                    </div>
                  )}

                  {/* Organization (if available) */}
                  {profileUser?.organization && (
                    <div className="flex items-start gap-3 bg-slate-50 p-3 border border-slate-200">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center bg-green-50 text-green-800 mt-0.5">
                        <Building2 className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">Organization</p>
                        <p className="text-sm font-semibold text-slate-800 mt-0.5 break-words">{profileUser.organization}</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowDeleteModal(true)}
                  className="w-full min-h-11 flex items-center justify-center gap-2 bg-red-50 text-red-700 border border-red-200 px-4 py-2.5 text-sm font-semibold transition-colors hover:bg-red-700 hover:text-white hover:border-red-700 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2"
                >
                  <Trash2 className="w-4 h-4 text-red-700 group-hover:text-white transition-colors" />
                  Delete Account
                </button>
              </div>
            </Panel>
          </div>

          {/* Right Main Column (Statistics & Real Activity) */}
          <div className="flex min-w-0 flex-col gap-4">
            {/* Report Statistics Cards */}
            <div>
              <SectionHeading
                title="Report Statistics"
                subtitle="Overview and lifecycle metrics of your urban heat submissions"
              />
            </div>

            {loadError && !loading && (
              <div className="flex flex-wrap items-center justify-between gap-3 border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
                <span>Your report statistics could not be loaded. This does not mean you have no reports.</span>
                <button type="button" onClick={loadUserReports} className="min-h-11 border border-red-300 bg-white px-4 py-2 font-semibold text-red-800 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2">
                  Try again
                </button>
              </div>
            )}
            <div className="grid gap-3 grid-cols-2 lg:grid-cols-5">
              {/* Total Reports */}
              <div className="border border-slate-300 bg-white p-4 min-w-0">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">Total</p>
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-slate-100 text-slate-700">
                    <FileText className="h-4 w-4" />
                  </div>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <p className="font-serif text-3xl font-bold text-slate-900">
                    {statValue(stats.totalReports)}
                  </p>
                  <span className="text-xs text-slate-600">Submitted</span>
                </div>
              </div>

              {/* Verified */}
              <div className="border border-slate-300 bg-white p-4 min-w-0">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-green-800">Verified</p>
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-green-100 text-green-800">
                    <CheckCircle className="h-4 w-4" />
                  </div>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <p className="font-serif text-3xl font-bold text-slate-900">
                    {statValue(stats.verifiedReports)}
                  </p>
                  <span className="text-xs text-slate-600">On public maps</span>
                </div>
              </div>

              {/* Pending */}
              <div className="border border-slate-300 bg-white p-4 min-w-0">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">Pending</p>
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-amber-100 text-amber-800">
                    <Clock className="h-4 w-4" />
                  </div>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <p className="font-serif text-3xl font-bold text-slate-900">
                    {statValue(stats.pendingReports)}
                  </p>
                  <span className="text-xs text-slate-600">Awaiting checks</span>
                </div>
              </div>

              {/* Flagged / Rejected */}
              <div className="border border-slate-300 bg-white p-4 min-w-0">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-red-700">Flagged or rejected</p>
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-red-100 text-red-700">
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <p className="font-serif text-3xl font-bold text-slate-900">
                    {statValue(stats.flaggedOrRejected)}
                  </p>
                  <span className="text-xs text-slate-600">Combined</span>
                </div>
              </div>

              {/* Average Severity */}
              <div className="border border-slate-300 bg-white p-4 min-w-0 col-span-2 lg:col-span-1">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-orange-800">Avg Severity</p>
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-orange-100 text-orange-800">
                    <Thermometer className="h-4 w-4" />
                  </div>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <p className="font-serif text-3xl font-bold text-slate-900">
                    {statValue(stats.avgSeverity)}
                  </p>
                  <span className="text-xs text-slate-600">{!loading && !loadError && stats.avgSeverity !== 'Not recorded' ? '/ 5.0' : ''}</span>
                </div>
              </div>
            </div>

            {/* Real Recent Activity Feed */}
            <Panel padding="none" className="flex flex-col rounded-none! border-slate-300 bg-white p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="font-serif text-xl font-bold text-slate-900">Recent Report Activity</h3>
                  <p className="text-sm text-slate-600">Reports recorded under your account</p>
                </div>
                {reports.length > 0 && (
                  <button
                    type="button"
                    onClick={() => navigate('/my-reports')}
                    className="flex min-h-11 shrink-0 items-center gap-1.5 px-2 text-sm font-semibold text-green-800 hover:text-green-900 hover:underline transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
                  >
                    View All ({reports.length})
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                {loading ? (
                  <div className="py-8 text-center text-sm text-slate-600" role="status">
                    <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-green-700 border-t-transparent mb-2" />
                    <p>Loading your reports...</p>
                  </div>
                ) : loadError ? (
                  <div className="py-10 text-center text-slate-600">
                    <p className="text-sm font-semibold text-slate-800">Report activity could not be loaded</p>
                    <button type="button" onClick={loadUserReports} className="mt-3 min-h-11 border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2">
                      Try again
                    </button>
                  </div>
                ) : reports.length === 0 ? (
                  <div className="py-10 text-center text-slate-600 flex flex-col items-center">
                    <div className="h-12 w-12 bg-green-50 flex items-center justify-center text-green-800 mb-3">
                      <FileText className="h-6 w-6" />
                    </div>
                    <p className="text-sm font-semibold text-slate-800">No reports submitted yet</p>
                    <p className="text-sm text-slate-600 mt-1 max-w-sm">
                      Your reports help identify heat hotspots in your neighbourhood.
                    </p>
                    <Link
                      to="/report"
                      className="mt-4 inline-flex min-h-11 items-center gap-2 bg-green-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
                    >
                      <Flame className="w-3.5 h-3.5" />
                      Submit First Report
                    </Link>
                  </div>
                ) : (
                  reports.slice(0, 5).map((r) => {
                    const sev = r.severityLevel ?? r.severity ?? null;
                    const sevText = severityLabel(sev);
                    const areaBase = r.areaName || r.area || r.district || null;
                    const area =
                      areaBase && r.city && areaBase !== r.city
                        ? `${areaBase}, ${r.city}`
                        : areaBase || r.city || 'Area not recorded';
                    const category = humaniseCategory(r.category);
                    const temp = r.ambientTemp ?? r.temperature ?? null;

                    return (
                      <button
                        type="button"
                        key={r._id || r.id}
                        onClick={() => navigate('/my-reports')}
                        className="group flex min-h-11 w-full min-w-0 flex-col sm:flex-row sm:items-center justify-between gap-3 border border-slate-300 bg-white hover:bg-green-50 hover:border-green-700 p-3.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
                      >
                        <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                          <div className={`flex h-10 w-10 shrink-0 items-center justify-center border font-mono font-bold text-xs ${getSeverityBadge(sev)}`} title={sevText || 'Severity not recorded'}>
                            {sevText ? `${sev}/5` : 'N/A'}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              {r.reportRef && (
                                <span className="font-mono text-xs font-bold text-slate-900 group-hover:text-green-800">
                                  {r.reportRef}
                                </span>
                              )}
                              <span className="text-xs font-medium text-slate-700">
                                {category || 'Category not recorded'}
                              </span>
                              {isSyntheticReport(r) && (
                                <span className="text-[11px] font-bold px-2 py-0.5 bg-slate-100 text-slate-700 border border-slate-300">
                                  {SYNTHETIC_LABEL}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-3 mt-1 text-xs text-slate-600 flex-wrap">
                              <span className="flex min-w-0 items-center gap-1 break-words" title={area}>
                                <MapPin className="w-3 h-3 text-slate-600 shrink-0" aria-hidden="true" />
                                {area}
                              </span>
                              <span>{sevText || 'Severity not recorded'}</span>
                              {temp != null && Number.isFinite(Number(temp)) && (
                                <span className="flex items-center gap-0.5 text-orange-700 font-medium shrink-0">
                                  <Thermometer className="w-3 h-3" />
                                  {temp}\u00b0C
                                </span>
                              )}
                              <span className="shrink-0">
                                {formatTimestamp(r.createdAt || r.timestamp)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 justify-between sm:justify-end shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                          {renderStatusBadge(r.status)}
                          <ExternalLink className="w-3.5 h-3.5 text-slate-600 group-hover:text-green-800 transition-colors" aria-hidden="true" />
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </Panel>
          </div>
        </div>
      </div>

      {/* Delete account confirmation: names the account email */}
      {showDeleteModal && (
        <ConfirmDialog
          title="Delete your account?"
          message={
            <>
              This action is permanent and cannot be undone. All your profile
              details, contributed reports, and account access for{' '}
              <strong className="break-all text-slate-900">
                {profileUser?.email}
              </strong>{' '}
              will be permanently removed from ThermaX.
            </>
          }
          confirmLabel="Yes, delete my account"
          busy={isDeletingAccount}
          busyLabel="Deleting..."
          onClose={() => setShowDeleteModal(false)}
          onConfirm={handleDeleteAccount}
        />
      )}
    </div>
  );
}

export default ProfilePage;
