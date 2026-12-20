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

// Plain white cards. Only the number keeps a heat colour.
const TONE_CONFIG = {
  neutral: { value: 'text-slate-900' },
  warm: { value: 'text-orange-900' },
  hot: { value: 'text-red-900' },
  cool: { value: 'text-green-900' },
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
      <div className="col-span-full rounded-md border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-600">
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
            className="rounded-md border border-slate-200 bg-white p-4"
          >
            <div className="flex items-start justify-between gap-2 mb-3">
              <p className="min-w-0 text-sm font-medium text-slate-600 leading-snug break-words">
                {kpi.label}
              </p>
              <div className="shrink-0 text-slate-500">
                <Icon className="w-5 h-5" aria-hidden="true" />
              </div>
            </div>
            <div
              className={`text-2xl font-semibold mb-1 truncate ${config.value}`}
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
