import {
  Activity,
  CheckCircle,
  Clock,
  FileText,
  Flame,
  MapPin,
  Satellite,
  Thermometer,
} from 'lucide-react';

// Subtext uses a dark slate on every tone so it stays readable on the
// tinted card backgrounds (the old coloured-on-tint text was too faint).
const TONE_CONFIG = {
  neutral: {
    bg: 'bg-slate-50',
    border: 'border-slate-200',
    icon: 'bg-slate-100 text-slate-600',
    value: 'text-slate-900',
    label: 'text-slate-700',
  },
  warm: {
    bg: 'bg-orange-50',
    border: 'border-orange-200',
    icon: 'bg-orange-100 text-orange-700',
    value: 'text-orange-950',
    label: 'text-orange-900',
  },
  hot: {
    bg: 'bg-red-50',
    border: 'border-red-200',
    icon: 'bg-red-100 text-red-700',
    value: 'text-red-950',
    label: 'text-red-900',
  },
  cool: {
    bg: 'bg-green-50',
    border: 'border-green-200',
    icon: 'bg-green-100 text-green-800',
    value: 'text-green-950',
    label: 'text-green-900',
  },
};

// Icons follow the KPI label, not the card position, so reordered or
// renamed KPIs never show a mismatched icon.
function iconForLabel(label) {
  const text = String(label || '').toLowerCase();
  if (text.includes('pending') || text.includes('review') || text.includes('queue')) return Clock;
  if (text.includes('verified') || text.includes('approved')) return CheckCircle;
  if (text.includes('hotspot') || text.includes('zone') || text.includes('critical')) return Flame;
  if (text.includes('severity') || text.includes('temperature') || text.includes('temp')) return Thermometer;
  if (text.includes('satellite')) return Satellite;
  if (text.includes('report')) return FileText;
  if (text.includes('area') || text.includes('city') || text.includes('location')) return MapPin;
  return Activity;
}

const KpiCards = ({ kpis = [] }) => {
  // An empty KPI list is an empty state, not a loading state: the caller
  // shows skeletons while data loads. Never invent placeholder values.
  if (!kpis.length) {
    return (
      <div className="col-span-full rounded-xl border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-600">
        No summary figures are available yet.
      </div>
    );
  }

  return (
    <>
      {kpis.map((kpi) => {
        // A pending count of zero is good news, not an alarm: keep it
        // neutral instead of pink or red.
        const numericValue = Number(String(kpi.value ?? '').replace(/[^0-9.-]/g, ''));
        const isPendingZero =
          /pending|review|queue/i.test(String(kpi.label || '')) && numericValue === 0;
        const config = isPendingZero
          ? TONE_CONFIG.neutral
          : (TONE_CONFIG[kpi.tone] ?? TONE_CONFIG.neutral);
        const Icon = iconForLabel(kpi.label);
        return (
          <div
            key={kpi.label}
            className={`relative overflow-hidden rounded-xl border p-5 shadow-sm ${config.bg} ${config.border}`}
          >
            <div className="flex items-start justify-between gap-2 mb-3">
              <p className={`min-w-0 text-xs font-semibold uppercase tracking-wider leading-snug break-words ${config.label}`}>
                {kpi.label}
              </p>
              <div className={`w-9 h-9 shrink-0 rounded-lg flex items-center justify-center ${config.icon}`}>
                <Icon className="w-5 h-5" aria-hidden="true" />
              </div>
            </div>
            <div
              className={`text-3xl font-bold tracking-tight mb-1 truncate ${config.value}`}
              title={kpi.value != null ? String(kpi.value) : undefined}
            >
              {kpi.value ?? 'Not recorded'}
            </div>
            {kpi.change ? (
              <p className="text-[13px] text-slate-700 leading-snug">{kpi.change}</p>
            ) : null}
          </div>
        );
      })}
    </>
  );
};
export default KpiCards;
