import { humaniseCategory } from '../../utils/reportLabels.js';

// One priority pill for hotspot lists (AdminDashboard, HeatmapControl).
// Priority comes from the hotspot record or its risk tier; when neither
// is recorded the badge says so instead of inventing a level.
const PriorityBadge = ({ priority, className = '' }) => {
  const recorded =
    priority && String(priority).trim() && priority !== 'Priority not recorded';
  const level = recorded ? String(priority).trim().toLowerCase() : null;
  const classes =
    level === 'critical'
      ? 'bg-red-50 text-red-700 border-red-200'
      : level === 'high'
        ? 'bg-orange-50 text-orange-700 border-orange-200'
        : level
          ? 'bg-amber-50 text-amber-700 border-amber-200'
          : 'bg-slate-100 text-slate-600 border-slate-200';
  return (
    <span
      className={`text-[11px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${classes} ${className}`}
    >
      {recorded ? humaniseCategory(priority) || priority : 'Priority not recorded'}
    </span>
  );
};

export default PriorityBadge;
