import { useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle, AlertTriangle, Copy, Map, Home } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { statusLabel } from '../../utils/reportLabels.js';
import { formatTimestamp } from '../../services/api.js';
const SubmissionStatusPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  // Status comes from location state when the submission flow navigates here.
  // No fallback ID is invented: without real state we say so honestly.
  const state = location.state || null;

  if (!state) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[70vh] py-8">
        <div className="w-full max-w-md border border-slate-300 border-t-4 border-t-green-800 bg-white p-6 text-center sm:p-8">
          <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center bg-slate-100 text-slate-700" aria-hidden="true">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <h1 className="mb-2 font-serif text-3xl font-bold text-slate-900">
            No submission data
          </h1>
          <p className="mb-8 text-sm leading-relaxed text-slate-600 sm:text-base">
            This page is shown right after a report is submitted. If you came
            here directly, there is nothing to display. Submit a report or
            check your reports to see their status.
          </p>
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => navigate('/report')}
              className="min-h-11 w-full bg-green-800 px-4 py-3 font-semibold text-white transition-colors hover:bg-green-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
            >
              Submit a Report
            </button>
            <button
              type="button"
              onClick={() => navigate('/my-reports')}
              className="min-h-11 w-full border border-slate-300 px-4 py-3 font-semibold text-slate-700 transition-colors hover:bg-green-50 hover:text-green-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
            >
              <Home className="w-4 h-4 inline mr-2" /> My Reports
            </button>
          </div>
        </div>
      </div>
    );
  }
  const submittedAt = state.timestamp ? new Date(state.timestamp) : null;
  const hasValidTimestamp =
    submittedAt && !Number.isNaN(submittedAt.getTime());
  const copyId = async () => {
    if (!state.id) return;
    try {
      await navigator.clipboard.writeText(String(state.id));
      toast.success('Copied submission ID to clipboard');
    } catch {
      toast.error('Could not copy the submission ID. Please copy it manually.');
    }
  };
  return (
    <div className="flex flex-col items-center justify-center min-h-[70vh] py-8">
      <div className="w-full max-w-md border border-slate-300 border-t-4 border-t-green-800 bg-white p-6 text-center sm:p-8">
        {state.status === 'valid' ? (
          <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center bg-green-100 text-green-800" aria-hidden="true">
            <CheckCircle className="w-8 h-8" />
          </div>
        ) : (
          <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center bg-amber-100 text-amber-800" aria-hidden="true">
            <AlertTriangle className="w-8 h-8" />
          </div>
        )}
        <h1 className="mb-2 font-serif text-3xl font-bold text-slate-900">
          {state.status === 'valid'
            ? 'Report Submitted Successfully'
            : state.status === 'flagged'
              ? 'Report Flagged for Review'
              : 'Report Submitted'}
        </h1>
        <p className="mb-8 text-sm leading-relaxed text-slate-600 sm:text-base">
          {state.status === 'valid'
            ? 'Your heat vulnerability report has been received and queued for quality checks.'
            : state.status === 'flagged'
              ? 'Your submission was flagged for manual review before it appears on public maps.'
              : 'Your heat vulnerability report has been received.'}
        </p>
        <div className="mb-8 space-y-3 border border-slate-200 bg-slate-50 p-4 text-left">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pb-3 border-b border-slate-200">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">Submission ID</span>
            <span className="flex min-w-0 items-center gap-2 break-all font-mono text-sm font-semibold text-slate-900">
              {state.id || 'Not recorded'}
              {state.id && (
                <button
                  type="button"
                  onClick={copyId}
                  className="flex min-h-11 min-w-11 shrink-0 items-center justify-center text-slate-700 transition-colors hover:bg-green-100 hover:text-green-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
                  title="Copy submission ID"
                  aria-label="Copy submission ID"
                >
                  <Copy className="w-4 h-4" />
                </button>
              )}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pb-3 border-b border-slate-200">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">Status</span>
            <span className="border border-slate-300 bg-white px-2.5 py-1 text-sm font-semibold text-slate-800">
              {state.status === 'valid' ? 'Received' : statusLabel(state.status)}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">Timestamp</span>
            <span className="text-sm font-semibold text-slate-900">
              {hasValidTimestamp
                ? formatTimestamp(state.timestamp)
                : 'Not recorded'}
            </span>
          </div>
        </div>
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="flex min-h-11 w-full items-center justify-center gap-2 bg-green-800 px-4 py-3 font-semibold text-white transition-colors hover:bg-green-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
          >
            <Map className="w-4 h-4" /> View Map Dashboard
          </button>
          <button
            type="button"
            onClick={() => navigate('/my-reports')}
            className="flex min-h-11 w-full items-center justify-center gap-2 border border-slate-300 px-4 py-3 font-semibold text-slate-700 transition-colors hover:bg-green-50 hover:text-green-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
          >
            <Home className="w-4 h-4" /> View My Reports
          </button>
        </div>
      </div>
    </div>
  );
};
export default SubmissionStatusPage;
