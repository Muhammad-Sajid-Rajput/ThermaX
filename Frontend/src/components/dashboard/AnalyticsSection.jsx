import React, { useMemo } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/Card';
import { BarChart2, Activity } from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  LabelList,
} from 'recharts';
import {
  severityColor,
  severityLabel,
  parseSeverityLevel,
} from '../../utils/reportLabels.js';
import { isAllZero, summariseTrend } from '../../utils/chartHelpers.js';

const AXIS_TICK = { fontSize: 11, fill: '#475569' };

// ─── Custom Tooltip ─────────────────────────────────────────────────────
const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-900/95 text-white px-3 py-2 rounded-lg text-xs shadow-xl border border-slate-800">
      <p className="font-semibold text-slate-300 mb-0.5">{label}</p>
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.color || '#34d399' }} className="font-bold">
          {p.name}: {p.value}
        </p>
      ))}
    </div>
  );
};

const ChartMessage = ({ children }) => (
  <div className="h-28 flex items-center justify-center text-center text-slate-500 text-xs px-4">
    {children}
  </div>
);

// ─── Report Trend (AreaChart) ──────────────────────────────────────────
// One chart definition drives both the responsive screen copy and the
// fixed-width print copy, so the two can never drift apart.
const TrendChart = ({ trend = [], loading = false, emptyMessage }) => {
  const data = useMemo(
    () =>
      trend.map((t) => ({
        date: t.date ?? t.label ?? '',
        reports: Number(t.reports ?? t.value ?? t.count ?? 0) || 0,
      })),
    [trend]
  );

  if (loading) return <ChartMessage>Loading report trend…</ChartMessage>;
  if (isAllZero(data.map((d) => d.reports))) {
    return <ChartMessage>{emptyMessage || 'No reports recorded in this period yet.'}</ChartMessage>;
  }

  const summary = summariseTrend(data);

  const renderChart = (width, gradientId) => (
    <AreaChart
      width={width}
      height={125}
      data={data}
      margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="5%" stopColor="#059669" stopOpacity={0.3} />
          <stop offset="95%" stopColor="#059669" stopOpacity={0} />
        </linearGradient>
      </defs>
      <XAxis
        dataKey="date"
        tick={AXIS_TICK}
        tickLine={false}
        axisLine={{ stroke: '#e2e8f0' }}
        interval="preserveStartEnd"
      />
      <YAxis
        tick={AXIS_TICK}
        tickLine={false}
        axisLine={false}
        allowDecimals={false}
        width={32}
        domain={[0, 'dataMax']}
      />
      <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#e2e8f0" />
      <Tooltip content={<CustomTooltip />} />
      <Area
        type="monotone"
        dataKey="reports"
        name="Reports"
        stroke="#059669"
        strokeWidth={2}
        fill={`url(#${gradientId})`}
        isAnimationActive={false}
      />
    </AreaChart>
  );

  return (
    <>
      <div
        className="print:hidden w-full"
        role="img"
        aria-label={
          summary
            ? `Report trend chart: ${summary.total} reports in total, peak of ${summary.peakValue} on ${summary.peakDate}.`
            : 'Report trend chart'
        }
      >
        <ResponsiveContainer width="100%" height={125} minWidth={0} initialDimension={{ width: 220, height: 125 }}>
          {renderChart(undefined, 'trendGrad')}
        </ResponsiveContainer>
      </div>
      <div className="hidden print:block w-full" aria-hidden="true">
        {renderChart(325, 'trendGradPrint')}
      </div>
      {summary && (
        <p className="mt-2 text-xs text-slate-600">
          {summary.total} {summary.total === 1 ? 'report' : 'reports'} in total.
          Peak: {summary.peakValue} on {summary.peakDate}.
        </p>
      )}
    </>
  );
};

// ─── Severity Distribution (BarChart) ──────────────────────────────────
const SeverityChart = ({ severity = [], loading = false, emptyMessage }) => {
  const data = useMemo(
    () =>
      severity.map((s) => {
        const level = parseSeverityLevel(s.severity ?? s.label ?? s.level);
        return {
          level,
          // Short axis label; the full plain wording is in the list below.
          axisLabel: level ? `Level ${level}` : String(s.severity ?? s.label ?? 'Unknown'),
          label: severityLabel(level) ?? String(s.severity ?? s.label ?? 'Severity not recorded'),
          value: Number(s.value ?? s.count ?? 0) || 0,
          fill: severityColor(level) ?? '#94a3b8',
        };
      }),
    [severity]
  );

  if (loading) return <ChartMessage>Loading severity breakdown…</ChartMessage>;
  if (isAllZero(data.map((d) => d.value))) {
    return <ChartMessage>{emptyMessage || 'No severity data in this period yet.'}</ChartMessage>;
  }

  const renderChart = (width) => (
    <BarChart
      width={width}
      height={125}
      data={data}
      margin={{ top: 16, right: 8, left: 0, bottom: 0 }}
    >
      <XAxis
        dataKey="axisLabel"
        tick={AXIS_TICK}
        tickLine={false}
        axisLine={{ stroke: '#e2e8f0' }}
        interval={0}
      />
      <YAxis
        tick={AXIS_TICK}
        tickLine={false}
        axisLine={false}
        allowDecimals={false}
        width={32}
        domain={[0, 'dataMax']}
      />
      <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#e2e8f0" />
      <Tooltip content={<CustomTooltip />} />
      <Bar dataKey="value" name="Reports" radius={[4, 4, 0, 0]} isAnimationActive={false}>
        {data.map((entry, i) => (
          <Cell key={i} fill={entry.fill} />
        ))}
        <LabelList dataKey="value" position="top" style={{ fontSize: 11, fill: '#334155', fontWeight: 600 }} />
      </Bar>
    </BarChart>
  );

  return (
    <>
      <div
        className="print:hidden w-full"
        role="img"
        aria-label={`Severity breakdown chart: ${data
          .map((d) => `${d.label}, ${d.value} reports`)
          .join('; ')}.`}
      >
        <ResponsiveContainer width="100%" height={125} minWidth={0} initialDimension={{ width: 220, height: 125 }}>
          {renderChart(undefined)}
        </ResponsiveContainer>
      </div>
      <div className="hidden print:block w-full" aria-hidden="true">
        {renderChart(325)}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
        {data.map((d, i) => (
          <li key={i} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block w-2.5 h-2.5 rounded-sm"
              style={{ background: d.fill }}
            />
            {d.label}: <span className="font-semibold text-slate-800">{d.value}</span>
          </li>
        ))}
      </ul>
    </>
  );
};

// ─── AnalyticsSection ──────────────────────────────────────────────────
// Charts are read-only: there is no click-to-filter, because no caller
// consumed it and it had no keyboard or aria path. Values are visible
// on the axes, bar labels and summary lines, not hover-only.
const AnalyticsSection = ({ charts = {}, days, loading = false, className = '', trendEmptyMessage, severityEmptyMessage }) => {
  const { trend = [], severity = [] } = charts;
  // Window label comes from the caller or from the data itself,
  // never an invented default.
  const timeLabel = days
    ? `Past ${days} days`
    : trend.length > 0
      ? `${trend.length} ${trend.length === 1 ? 'day' : 'days'} shown`
      : null;

  return (
    <div
      className={`grid grid-cols-1 md:grid-cols-2 print-grid-2 print:grid-cols-2 gap-6 print:gap-2.5 ${className}`}
      aria-busy={loading || undefined}
    >
      {/* Report Trend */}
      <Card className="lg:col-span-1 shadow-2xs border-slate-200 page-break-avoid print:shadow-none print:border-slate-300">
        <CardHeader className="pb-2 print:p-2.5 print:pb-1">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm print:text-xs font-semibold flex items-center gap-1.5 print:gap-1 text-slate-900">
              <Activity className="w-4 h-4 print:w-3.5 print:h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>Reports per Day</span>
            </CardTitle>
            {timeLabel && (
              <span className="text-[11px] print:text-[10px] text-slate-500 font-semibold shrink-0">
                {timeLabel}
              </span>
            )}
          </div>
        </CardHeader>
        <CardContent className="print:p-2.5 print:pt-0">
          <TrendChart trend={trend} loading={loading} emptyMessage={trendEmptyMessage} />
        </CardContent>
      </Card>

      {/* Severity Breakdown */}
      <Card className="lg:col-span-1 shadow-2xs border-slate-200 page-break-avoid print:shadow-none print:border-slate-300">
        <CardHeader className="pb-2 print:p-2.5 print:pb-1">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm print:text-xs font-semibold flex items-center gap-1.5 print:gap-1 text-slate-900">
              <BarChart2 className="w-4 h-4 print:w-3.5 print:h-3.5 text-orange-500 shrink-0" aria-hidden="true" />
              <span>Severity Breakdown</span>
            </CardTitle>
            <span className="text-[11px] print:text-[10px] text-slate-500 font-semibold shrink-0">
              Levels 1 to 5
            </span>
          </div>
        </CardHeader>
        <CardContent className="print:p-2.5 print:pt-0">
          <SeverityChart severity={severity} loading={loading} emptyMessage={severityEmptyMessage} />
        </CardContent>
      </Card>
    </div>
  );
};

export default AnalyticsSection;
