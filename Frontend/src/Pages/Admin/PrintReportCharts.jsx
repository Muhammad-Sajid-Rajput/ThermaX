function humaniseCategory(category) {
  const text = String(category || '').trim().replace(/[_-]+/g, ' ');
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : null;
}
const SEVERITY_WORDS = { 1: 'Mild', 2: 'Moderate', 3: 'High', 4: 'Severe', 5: 'Extreme' };
function severityLabel(level) {
  const word = SEVERITY_WORDS[Number(level)];
  return word ? `Level ${Number(level)} (${word})` : null;
}

// Charts for the print report. Plain inline SVG so they render the same
// in Chrome print-to-PDF and in other print engines. No chart library,
// no canvas. Every reading under a chart is worked out from the data
// passed in; when the data is too thin, the text says so.

const GREEN = '#2f6b3a';
const RED = '#b03a2e';
const GREY = '#6b7280';
const AXIS = '#444444';
const GRID = '#dddddd';

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function isNum(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

// Dates arrive as YYYY-MM-DD. Parse by hand so time zones cannot shift
// the day.
function shortDate(date) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date || ''));
  if (!match) return String(date || '');
  return `${Number(match[3])} ${MONTHS[Number(match[2]) - 1] || ''}`.trim();
}

function longDate(date) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date || ''));
  if (!match) return String(date || '');
  return `${Number(match[3])} ${MONTHS[Number(match[2]) - 1] || ''} ${match[1]}`.trim();
}

function Figure({ number, title, reading, children }) {
  return (
    <figure className="print-report-figure">
      {children}
      <figcaption>
        <strong>Figure {number}.</strong> {title}
      </figcaption>
      {reading && <p className="print-report-reading">{reading}</p>}
    </figure>
  );
}

function Note({ children }) {
  return <p className="print-report-reading">{children}</p>;
}

// X labels for a daily series, thinned so they never overlap.
function dayLabels(series, xFor, y) {
  const labelCount = Math.min(8, series.length);
  const labelled = new Set(
    Array.from({ length: labelCount }, (_, k) =>
      labelCount === 1
        ? 0
        : Math.round((k * (series.length - 1)) / (labelCount - 1))
    )
  );
  return series.map((point, i) => {
    if (!labelled.has(i)) return null;
    return (
      <text
        key={point.date}
        x={xFor(i)}
        y={y}
        textAnchor="middle"
        fontSize="10"
        fill={AXIS}
      >
        {shortDate(point.date)}
      </text>
    );
  });
}

function temperatureFigure(series, number) {
  const measured = series.filter((p) => isNum(p.avgTemp));
  if (measured.length === 0) {
    return (
      <Note key="temp-none">
        Daily temperature is not charted because no report in this period
        recorded a temperature.
      </Note>
    );
  }

  const width = 640;
  const height = 250;
  const left = 56;
  const right = 20;
  const top = 22;
  const bottom = 44;
  const plotW = width - left - right;
  const plotH = height - top - bottom;

  const temps = measured.map((p) => p.avgTemp);
  let lo = Math.floor(Math.min(...temps) - 1);
  let hi = Math.ceil(Math.max(...temps) + 1);
  if (hi - lo < 4) {
    lo -= 1;
    hi += 1;
  }
  const tickStep = Math.max(1, Math.ceil((hi - lo) / 4));
  const ticks = [];
  for (let v = lo; v <= hi; v += tickStep) ticks.push(v);

  const xFor = (i) =>
    series.length === 1
      ? left + plotW / 2
      : left + (i / (series.length - 1)) * plotW;
  const yFor = (v) => top + (1 - (v - lo) / (hi - lo)) * plotH;

  // One line per run of measured days. Missing days break the line.
  const runs = [];
  let run = [];
  series.forEach((point, i) => {
    if (isNum(point.avgTemp)) {
      run.push([xFor(i), yFor(point.avgTemp)]);
    } else if (run.length) {
      runs.push(run);
      run = [];
    }
  });
  if (run.length) runs.push(run);

  const peak = measured.reduce((a, b) => (b.avgTemp > a.avgTemp ? b : a));
  const peakIndex = series.indexOf(peak);
  const peakX = xFor(peakIndex);
  const peakY = yFor(peak.avgTemp);

  const missing = series.length - measured.length;
  let reading = `The hottest day on average was ${longDate(peak.date)} at ${round1(peak.avgTemp)} °C, from ${measured.length} measured day${measured.length === 1 ? '' : 's'}.`;
  if (measured.length >= 3) {
    const half = Math.floor(measured.length / 2);
    const first = measured.slice(0, half);
    const second = measured.slice(half);
    const mean = (list) =>
      list.reduce((sum, p) => sum + p.avgTemp, 0) / list.length;
    const diff = round1(mean(second) - mean(first));
    if (Math.abs(diff) < 0.3) {
      reading +=
        ' The second half of the period was about as warm as the first half.';
    } else {
      reading += ` The second half of the period averaged ${Math.abs(diff)} °C ${diff > 0 ? 'warmer' : 'cooler'} than the first half.`;
    }
  } else {
    reading +=
      ' There are too few measured days to say whether it is getting warmer or cooler.';
  }
  if (missing > 0) {
    reading += ` ${missing} day${missing === 1 ? '' : 's'} had no temperature measurement, so the line breaks there instead of guessing.`;
  }

  return (
    <Figure
      key="temp"
      number={number}
      title="Daily average temperature from verified reports. Dots are measured days; gaps are days with no measurement."
      reading={reading}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        preserveAspectRatio="xMidYMid meet"
        className="print-report-chart"
        style={{ printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}
        role="img"
        aria-label="Line chart of daily average temperature"
      >
        {ticks.map((v) => (
          <g key={v}>
            <line
              x1={left}
              x2={left + plotW}
              y1={yFor(v)}
              y2={yFor(v)}
              stroke={GRID}
              strokeWidth="1"
            />
            <text
              x={left - 6}
              y={yFor(v) + 3}
              textAnchor="end"
              fontSize="10"
              fill={AXIS}
            >
              {v}
            </text>
          </g>
        ))}
        <line
          x1={left}
          x2={left}
          y1={top}
          y2={top + plotH}
          stroke={AXIS}
          strokeWidth="1"
        />
        <line
          x1={left}
          x2={left + plotW}
          y1={top + plotH}
          y2={top + plotH}
          stroke={AXIS}
          strokeWidth="1"
        />
        {runs
          .filter((points) => points.length > 1)
          .map((points, i) => (
            <polyline
              key={i}
              points={points.map(([x, y]) => `${x},${y}`).join(' ')}
              fill="none"
              stroke={RED}
              strokeWidth="2"
            />
          ))}
        {series.map((point, i) =>
          isNum(point.avgTemp) ? (
            <circle
              key={point.date}
              cx={xFor(i)}
              cy={yFor(point.avgTemp)}
              r="3"
              fill={RED}
            />
          ) : null
        )}
        <text
          x={Math.min(Math.max(peakX, left + 52), left + plotW - 52)}
          y={Math.max(peakY - 10, 12)}
          textAnchor="middle"
          fontSize="11"
          fontWeight="bold"
          fill="#222222"
        >
          Peak {round1(peak.avgTemp)} °C, {shortDate(peak.date)}
        </text>
        {dayLabels(series, xFor, top + plotH + 16)}
        <text
          x={left + plotW / 2}
          y={height - 4}
          textAnchor="middle"
          fontSize="11"
          fill={AXIS}
        >
          Date
        </text>
        <text
          x={14}
          y={top + plotH / 2}
          textAnchor="middle"
          fontSize="11"
          fill={AXIS}
          transform={`rotate(-90 14 ${top + plotH / 2})`}
        >
          Average temperature (°C)
        </text>
      </svg>
    </Figure>
  );
}

function volumeFigure(series, number) {
  const total = series.reduce((sum, p) => sum + (p.count || 0), 0);
  if (series.length === 0 || total === 0) {
    return (
      <Note key="volume-none">
        Reports per day are not charted because there were no verified
        reports in this period.
      </Note>
    );
  }

  const width = 640;
  const height = 230;
  const left = 44;
  const right = 16;
  const top = 20;
  const bottom = 44;
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const max = Math.max(...series.map((p) => p.count || 0));
  const tickStep = Math.max(1, Math.ceil(max / 4));
  const hi = tickStep * Math.ceil(max / tickStep);
  const ticks = [];
  for (let v = 0; v <= hi; v += tickStep) ticks.push(v);

  const slot = plotW / series.length;
  const barW = Math.max(2, slot * 0.7);
  const xFor = (i) => left + slot * i + slot / 2;
  const yFor = (v) => top + (1 - v / hi) * plotH;
  const showLabels = slot >= 13;

  const busiest = series.reduce((a, b) =>
    (b.count || 0) > (a.count || 0) ? b : a
  );
  const zeroDays = series.filter((p) => !p.count).length;
  let reading = `${total} verified report${total === 1 ? '' : 's'} came in over ${series.length} days. The busiest day was ${longDate(busiest.date)} with ${busiest.count} report${busiest.count === 1 ? '' : 's'}.`;
  if (zeroDays > 0) {
    reading += ` ${zeroDays} day${zeroDays === 1 ? '' : 's'} had no verified reports.`;
  }

  return (
    <Figure
      key="volume"
      number={number}
      title="Verified reports received each day."
      reading={reading}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        preserveAspectRatio="xMidYMid meet"
        className="print-report-chart"
        style={{ printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}
        role="img"
        aria-label="Bar chart of verified reports per day"
      >
        {ticks.map((v) => (
          <g key={v}>
            <line
              x1={left}
              x2={left + plotW}
              y1={yFor(v)}
              y2={yFor(v)}
              stroke={GRID}
              strokeWidth="1"
            />
            <text
              x={left - 6}
              y={yFor(v) + 3}
              textAnchor="end"
              fontSize="10"
              fill={AXIS}
            >
              {v}
            </text>
          </g>
        ))}
        <line
          x1={left}
          x2={left}
          y1={top}
          y2={top + plotH}
          stroke={AXIS}
          strokeWidth="1"
        />
        <line
          x1={left}
          x2={left + plotW}
          y1={top + plotH}
          y2={top + plotH}
          stroke={AXIS}
          strokeWidth="1"
        />
        {series.map((point, i) => (
          <g key={point.date}>
            <rect
              x={xFor(i) - barW / 2}
              y={yFor(point.count || 0)}
              width={barW}
              height={top + plotH - yFor(point.count || 0)}
              fill={point === busiest ? RED : GREEN}
            />
            {showLabels && point.count > 0 && (
              <text
                x={xFor(i)}
                y={yFor(point.count) - 4}
                textAnchor="middle"
                fontSize="9"
                fill="#222222"
              >
                {point.count}
              </text>
            )}
          </g>
        ))}
        {dayLabels(series, xFor, top + plotH + 16)}
        <text
          x={left + plotW / 2}
          y={height - 4}
          textAnchor="middle"
          fontSize="11"
          fill={AXIS}
        >
          Date
        </text>
        <text
          x={14}
          y={top + plotH / 2}
          textAnchor="middle"
          fontSize="11"
          fill={AXIS}
          transform={`rotate(-90 14 ${top + plotH / 2})`}
        >
          Reports
        </text>
      </svg>
    </Figure>
  );
}

function severityFigure(distribution, number) {
  const counts = [1, 2, 3, 4, 5].map((level) => ({
    level,
    count:
      distribution.find((d) => Number(d.severity) === level)?.count || 0,
  }));
  const total = counts.reduce((sum, d) => sum + d.count, 0);
  if (total === 0) {
    return (
      <Note key="severity-none">
        Severity is not charted because no verified report in this period
        recorded a severity level.
      </Note>
    );
  }

  const width = 640;
  const height = 240;
  const left = 44;
  const right = 16;
  const top = 24;
  const bottom = 48;
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const max = Math.max(...counts.map((d) => d.count));
  const tickStep = Math.max(1, Math.ceil(max / 4));
  const hi = tickStep * Math.ceil(max / tickStep);
  const ticks = [];
  for (let v = 0; v <= hi; v += tickStep) ticks.push(v);
  const slot = plotW / counts.length;
  const barW = Math.min(72, slot * 0.55);
  const xFor = (i) => left + slot * i + slot / 2;
  const yFor = (v) => top + (1 - v / hi) * plotH;
  const share = (count) => Math.round((count / total) * 100);

  const severe = counts[3].count + counts[4].count;
  const common = counts.reduce((a, b) => (b.count > a.count ? b : a));
  const reading = `${severe} of ${total} reports (${share(severe)}%) were Level 4 (Severe) or Level 5 (Extreme). The most common level was ${severityLabel(common.level)} with ${common.count} report${common.count === 1 ? '' : 's'}.`;

  return (
    <Figure
      key="severity"
      number={number}
      title="How severe people rated the heat, Level 1 (Mild) to Level 5 (Extreme)."
      reading={reading}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        preserveAspectRatio="xMidYMid meet"
        className="print-report-chart"
        style={{ printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}
        role="img"
        aria-label="Bar chart of report severity levels"
      >
        {ticks.map((v) => (
          <g key={v}>
            <line
              x1={left}
              x2={left + plotW}
              y1={yFor(v)}
              y2={yFor(v)}
              stroke={GRID}
              strokeWidth="1"
            />
            <text
              x={left - 6}
              y={yFor(v) + 3}
              textAnchor="end"
              fontSize="10"
              fill={AXIS}
            >
              {v}
            </text>
          </g>
        ))}
        <line
          x1={left}
          x2={left}
          y1={top}
          y2={top + plotH}
          stroke={AXIS}
          strokeWidth="1"
        />
        <line
          x1={left}
          x2={left + plotW}
          y1={top + plotH}
          y2={top + plotH}
          stroke={AXIS}
          strokeWidth="1"
        />
        {counts.map((d, i) => (
          <g key={d.level}>
            <rect
              x={xFor(i) - barW / 2}
              y={yFor(d.count)}
              width={barW}
              height={top + plotH - yFor(d.count)}
              fill={d.level >= 4 ? RED : GREY}
            />
            <text
              x={xFor(i)}
              y={yFor(d.count) - 5}
              textAnchor="middle"
              fontSize="11"
              fill="#222222"
            >
              {d.count} ({share(d.count)}%)
            </text>
            <text
              x={xFor(i)}
              y={top + plotH + 16}
              textAnchor="middle"
              fontSize="10"
              fill={AXIS}
            >
              {severityLabel(d.level)}
            </text>
          </g>
        ))}
        <text
          x={left + plotW / 2}
          y={height - 4}
          textAnchor="middle"
          fontSize="11"
          fill={AXIS}
        >
          Severity level reported
        </text>
        <text
          x={14}
          y={top + plotH / 2}
          textAnchor="middle"
          fontSize="11"
          fill={AXIS}
          transform={`rotate(-90 14 ${top + plotH / 2})`}
        >
          Reports
        </text>
      </svg>
    </Figure>
  );
}

// Horizontal bars with a label column on the left and the value at the
// end of each bar. Used for causes and hotspots.
function horizontalBars({ rows, max, ticks, tickLabel, valueLabel }) {
  const width = 640;
  const labelW = 200;
  const right = 110;
  const top = 8;
  const rowH = 26;
  const bottom = 34;
  const plotW = width - labelW - right;
  const height = top + rows.length * rowH + bottom;
  const xFor = (v) => labelW + (max > 0 ? (v / max) * plotW : 0);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      preserveAspectRatio="xMidYMid meet"
      className="print-report-chart"
      style={{ printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}
      role="img"
      aria-label="Horizontal bar chart"
    >
      {ticks.map((v) => (
        <g key={v}>
          <line
            x1={xFor(v)}
            x2={xFor(v)}
            y1={top}
            y2={top + rows.length * rowH}
            stroke={GRID}
            strokeWidth="1"
          />
          <text
            x={xFor(v)}
            y={top + rows.length * rowH + 15}
            textAnchor="middle"
            fontSize="10"
            fill={AXIS}
          >
            {tickLabel(v)}
          </text>
        </g>
      ))}
      {rows.map((row, i) => {
        const y = top + i * rowH;
        return (
          <g key={row.key}>
            <text
              x={labelW - 8}
              y={y + rowH / 2 + 4}
              textAnchor="end"
              fontSize="11"
              fill="#222222"
            >
              {row.label}
            </text>
            <rect
              x={labelW}
              y={y + 4}
              width={Math.max(0, xFor(row.value) - labelW)}
              height={rowH - 9}
              fill={row.color || GREEN}
            />
            <text
              x={xFor(row.value) + 6}
              y={y + rowH / 2 + 4}
              fontSize="11"
              fill="#222222"
            >
              {valueLabel(row)}
            </text>
          </g>
        );
      })}
      <line
        x1={labelW}
        x2={labelW}
        y1={top}
        y2={top + rows.length * rowH}
        stroke={AXIS}
        strokeWidth="1"
      />
    </svg>
  );
}

function truncate(text, max) {
  const clean = String(text || 'Not recorded');
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function causesFigure(causes, number, plainText) {
  if (!causes.length) {
    return (
      <Note key="causes-none">
        Reported causes are not shown because too few reports recorded a
        cause to read anything into the split.
      </Note>
    );
  }
  const rows = causes.map((item, i) => ({
    key: `${item.cause}-${i}`,
    label: truncate(plainText(item.cause), 30),
    value: item.count || 0,
    pct: item.pct,
  }));
  const max = Math.max(...rows.map((r) => r.value));
  const topCause = causes[0];
  const reading = `The cause named most often was "${plainText(topCause.cause)}", in ${topCause.count} report${topCause.count === 1 ? '' : 's'}${isNum(topCause.pct) ? ` (${round1(topCause.pct)}% of reports that recorded a cause)` : ''}. One report can name more than one cause, so the shares do not add up to 100%.`;

  return (
    <Figure
      key="causes"
      number={number}
      title="Causes people gave for the heat in their reports."
      reading={reading}
    >
      {horizontalBars({
        rows,
        max,
        ticks: [0, Math.ceil(max / 2), max].filter(
          (v, i, list) => list.indexOf(v) === i
        ),
        tickLabel: (v) => v,
        valueLabel: (row) =>
          isNum(row.pct) ? `${row.value} (${round1(row.pct)}%)` : `${row.value}`,
      })}
      <p className="print-report-axis-note">Reports naming each cause</p>
    </Figure>
  );
}

function hotspotsFigure(hotspots, number, formatLocation, comparative) {
  if (!hotspots.length) return null;

  const scored = hotspots
    .filter((h) => isNum(h.tvi))
    .sort((a, b) => b.tvi - a.tvi)
    .slice(0, 10);

  if (scored.length === 0) {
    const tiers = ['critical', 'high', 'moderate', 'low'];
    const rows = tiers
      .map((tier) => ({
        key: tier,
        label: `${humaniseCategory(tier)} risk`,
        value: hotspots.filter(
          (h) => String(h.riskTier || '').toLowerCase() === tier
        ).length,
        color: tier === 'critical' || tier === 'high' ? RED : GREY,
      }))
      .filter((row) => row.value > 0);
    const unknown = hotspots.length - rows.reduce((s, r) => s + r.value, 0);
    if (!rows.length) {
      return (
        <Note key="hotspots-none">
          Hotspots are listed in the table below. None has a TVI score or
          risk tier recorded, so there is nothing honest to chart.
        </Note>
      );
    }
    const max = Math.max(...rows.map((r) => r.value));
    let reading = `No hotspot has a TVI score in this run, so the chart counts hotspots by risk tier instead. ${hotspots.length} hotspot${hotspots.length === 1 ? '' : 's'} in total.`;
    if (unknown > 0) {
      reading += ` ${unknown} had no risk tier recorded and ${unknown === 1 ? 'is' : 'are'} not in the chart.`;
    }
    return (
      <Figure
        key="hotspots"
        number={number}
        title="Hotspots by risk tier. TVI scores were not recorded for this run."
        reading={reading}
      >
        {horizontalBars({
          rows,
          max,
          ticks: [0, Math.ceil(max / 2), max].filter(
            (v, i, list) => list.indexOf(v) === i
          ),
          tickLabel: (v) => v,
          valueLabel: (row) => `${row.value}`,
        })}
        <p className="print-report-axis-note">Hotspots</p>
      </Figure>
    );
  }

  const rows = scored.map((h, i) => ({
    key: h.id || h._id || `hs-${i}`,
    label: truncate(
      formatLocation ? formatLocation(h) : h.area || h.city,
      30
    ),
    value: h.tvi,
    tier:
      h.riskTier && h.riskTier !== 'unknown'
        ? humaniseCategory(h.riskTier) || h.riskTier
        : null,
    color:
      String(h.riskTier || '').toLowerCase() === 'critical' ||
      String(h.riskTier || '').toLowerCase() === 'high'
        ? RED
        : GREEN,
  }));
  const topHotspot = scored[0];
  const unscored = hotspots.length - hotspots.filter((h) => isNum(h.tvi)).length;
  let reading = `The highest TVI is ${topHotspot.tvi.toFixed(2)} for ${formatLocation ? formatLocation(topHotspot) : topHotspot.area || topHotspot.city || 'the top hotspot'}${rows[0].tier ? ` (${rows[0].tier} risk)` : ''}, so that area needs attention first.`;
  if (hotspots.length > scored.length && unscored === 0) {
    reading += ` Only the top ${scored.length} of ${hotspots.length} hotspots are charted; all are in the table below.`;
  }
  if (unscored > 0) {
    reading += ` ${unscored} hotspot${unscored === 1 ? '' : 's'} had no TVI score and ${unscored === 1 ? 'is' : 'are'} left out of the chart.`;
  }
  if (
    comparative &&
    isNum(comparative.areaRank) &&
    isNum(comparative.areasRanked) &&
    comparative.areasRanked >= 2
  ) {
    reading += ` This area ranks ${comparative.areaRank} of ${comparative.areasRanked} areas by average hotspot TVI.`;
  }

  return (
    <Figure
      key="hotspots"
      number={number}
      title="Hotspots ranked by TVI score, highest first. TVI runs from 0 to 1; higher needs attention first."
      reading={reading}
    >
      {horizontalBars({
        rows,
        max: 1,
        ticks: [0, 0.25, 0.5, 0.75, 1],
        tickLabel: (v) => v.toFixed(2).replace(/0$/, ''),
        valueLabel: (row) =>
          row.tier
            ? `${row.value.toFixed(2)} (${row.tier})`
            : row.value.toFixed(2),
      })}
      <p className="print-report-axis-note">TVI score (0 to 1)</p>
    </Figure>
  );
}

export default function PrintReportCharts({
  data,
  formatLocation,
  plainText = (t) => t,
}) {
  const figures = [];
  let number = 0;
  const next = () => {
    number += 1;
    return number;
  };

  const baseline = data.baseline || {};
  const baselineLine =
    isNum(baseline.cityAvgTemp) && isNum(baseline.areaAvgTempDelta)
      ? baseline.areaAvgTempDelta === 0
        ? `For comparison, the city average temperature in this period was ${round1(baseline.cityAvgTemp)} °C, the same as this area.`
        : `For comparison, the city average temperature in this period was ${round1(baseline.cityAvgTemp)} °C. This area averaged ${Math.abs(round1(baseline.areaAvgTempDelta))} °C ${baseline.areaAvgTempDelta > 0 ? 'above' : 'below'} that.`
      : null;

  // Figure numbers only go to real charts. Honest notes take no number,
  // so numbering never skips.
  const temp = data.tempSeries || [];
  figures.push(
    temperatureFigure(temp, temp.some((p) => isNum(p.avgTemp)) ? next() : null)
  );
  if (baselineLine) {
    figures.push(<Note key="baseline">{baselineLine}</Note>);
  }
  const volume = data.volumeSeries || [];
  figures.push(
    volumeFigure(
      volume,
      volume.some((p) => p.count > 0) ? next() : null
    )
  );
  const severity = data.severityDistribution || [];
  figures.push(
    severityFigure(
      severity,
      severity.some((d) => d.count > 0) ? next() : null
    )
  );
  const causes = data.causeBreakdown || [];
  figures.push(causesFigure(causes, causes.length ? next() : null, plainText));
  const hotspots = data.hotspots || [];
  const hotspotChartable = hotspots.some(
    (h) =>
      isNum(h.tvi) ||
      ['critical', 'high', 'moderate', 'low'].includes(
        String(h.riskTier || '').toLowerCase()
      )
  );
  const hotspotChart = hotspotsFigure(
    hotspots,
    hotspotChartable ? next() : null,
    formatLocation,
    data.comparative
  );
  if (hotspotChart) figures.push(hotspotChart);

  return (
    <section>
      <h2>Charts and analysis</h2>
      {figures}
    </section>
  );
}
