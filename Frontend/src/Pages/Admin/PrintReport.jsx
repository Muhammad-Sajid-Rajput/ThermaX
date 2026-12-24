function humaniseCategory(category) {
  const text = String(category || '').trim().replace(/[_-]+/g, ' ');
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : null;
}
function formatAdminDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date not recorded';
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Karachi' }).format(date);
}
import PrintReportCharts from './PrintReportCharts.jsx';

// Action plan rows for the printed report. Every row is derived from the
// report payload itself: the top hotspot, the peak heat hours, the cause
// named most often, severe ratings, and the recommendations already in
// the briefing. Priorities and timeframes are suggestions based on that
// evidence, not commitments, and no owner is named.
function buildActionPlan(data, recommendations, plainText, formatLocation) {
  const rows = [];
  const hotspots = (data.hotspots || [])
    .filter((h) => typeof h.tvi === 'number')
    .sort((a, b) => b.tvi - a.tvi);
  const top = hotspots[0] || (data.hotspots || [])[0];
  const place = (h) =>
    formatLocation ? formatLocation(h) : h.area || h.city || 'the top hotspot';

  if (top) {
    const tier = String(top.riskTier || '').toLowerCase();
    rows.push({
      action: `Focus first on ${place(top)}: check shade, drinking water and resting places where people wait outdoors.`,
      evidence:
        typeof top.tvi === 'number'
          ? `Highest TVI in this report, ${top.tvi.toFixed(2)}${tier && tier !== 'unknown' ? ` (${humaniseCategory(tier)} risk)` : ''}, from ${top.reportCount ?? 'an unrecorded number of'} reports${top.peakTemp != null ? `, highest temperature ${top.peakTemp} °C` : ''}.`
          : `Listed first among the hotspots in this report, from ${top.reportCount ?? 'an unrecorded number of'} reports.`,
      priority: tier === 'critical' || tier === 'high' ? 'High' : 'Medium',
      timeframe:
        tier === 'critical' || tier === 'high'
          ? 'Immediate (0 to 48 hours)'
          : 'This week',
    });
  }

  if (data.dangerWindow?.window) {
    rows.push({
      action: `Keep water points and shaded waiting areas ready during the peak heat hours, ${data.dangerWindow.window}.`,
      evidence: `Reports in this period cluster in the peak heat hours, ${data.dangerWindow.window}.`,
      priority: 'High',
      timeframe: 'Daily during this period',
    });
  }

  const topCause = (data.causeBreakdown || [])[0];
  if (topCause) {
    rows.push({
      action: `Address the cause named most often, "${plainText(topCause.cause)}", in the hotspot areas above.`,
      evidence: `Named in ${topCause.count} report${topCause.count === 1 ? '' : 's'}${typeof topCause.pct === 'number' ? `, ${Math.round(topCause.pct * 10) / 10}% of reports that recorded a cause` : ''}.`,
      priority: 'Medium',
      timeframe: 'This month',
    });
  }

  const severity = data.severityDistribution || [];
  const severe = severity
    .filter((d) => Number(d.severity) >= 4)
    .reduce((sum, d) => sum + (d.count || 0), 0);
  const rated = severity.reduce((sum, d) => sum + (d.count || 0), 0);
  if (rated > 0 && severe > 0) {
    rows.push({
      action:
        'Warn people in the hotspot areas on days when severe heat is expected, and point them to the nearest water and shade.',
      evidence: `${severe} of ${rated} rated reports (${Math.round((severe / rated) * 100)}%) were Level 4 (Severe) or Level 5 (Extreme).`,
      priority: severe / rated >= 0.4 ? 'High' : 'Medium',
      timeframe: 'This week',
    });
  }

  recommendations.forEach((item) => {
    rows.push({
      action: `${item.title}. ${plainText(item.text)}`,
      evidence: 'Recommendation carried in the briefing for this area and period.',
      priority: 'Medium',
      timeframe: item.timeline
        ? `Suggested: ${item.timeline}`
        : 'Suggested: this month',
    });
  });

  if (data.actionPlan?.[0]?.action) {
    rows.unshift({
      action: plainText(data.actionPlan[0].action),
      evidence: 'First step named in the briefing for this area and period.',
      priority: 'High',
      timeframe: 'Immediate (0 to 48 hours)',
    });
  }

  return rows;
}

// Print-only report. On screen this is hidden; in print it replaces the
// app page so the download reads as a plain report, not a web page.
// Same data as the screen briefing, no extra figures.
export default function PrintReport({
  data,
  reportTitle,
  placeLabel,
  windowDays,
  recommendations = [],
  findings = [],
  formatLocation,
  formatCode,
  plainText = (t) => t,
}) {
  if (!data) return null;
  const summary = data.summary || {};
  const hotspots = data.hotspots || [];
  const actionPlan = buildActionPlan(
    data,
    recommendations,
    plainText,
    formatLocation
  );
  const generated = formatAdminDate(new Date().toISOString());
  const windowEnd = data.scope?.to ? formatAdminDate(data.scope.to) : null;
  const windowStart = data.scope?.from ? formatAdminDate(data.scope.from) : null;

  const figures = [
    ['Confirmed reports', summary.totalReports ?? 'Not recorded'],
    [
      'Average temperature',
      summary.avgTemp != null ? `${summary.avgTemp} °C` : 'Not recorded',
    ],
    [
      'Highest temperature',
      summary.peakTemp != null ? `${summary.peakTemp} °C` : 'Not recorded',
    ],
    ['Active hotspots', summary.activeHotspots ?? 'Not recorded'],
    ['Critical hotspots', summary.criticalHotspots ?? 'Not recorded'],
    [
      'Average severity',
      summary.avgSeverity != null ? `${summary.avgSeverity} of 5` : 'Not recorded',
    ],
  ];
  if (data.dangerWindow?.window) {
    figures.push(['Peak heat hours', data.dangerWindow.window]);
  }
  if (data.scope?.population?.count != null) {
    figures.push([
      'Population of the area',
      Number(data.scope.population.count).toLocaleString(),
    ]);
  }

  const summaryText = data.ministerBrief
    ? plainText(data.ministerBrief)
        .split(/(?<=\.)\s+/)
        .filter((sentence) => !/^Recommended first step:/i.test(sentence))
        .join(' ')
    : null;

  return (
    <article className="print-report-document">
      <header className="print-report-head">
        <p className="print-report-brand">ThermaX</p>
        <h1>{reportTitle}</h1>
        <table className="print-report-meta">
          <tbody>
            <tr>
              <th scope="row">Area</th>
              <td>{placeLabel}</td>
              <th scope="row">Period</th>
              <td>
                Past {windowDays} days
                {windowStart && windowEnd
                  ? ` (${windowStart} to ${windowEnd})`
                  : windowEnd
                    ? ` (ending ${windowEnd})`
                    : ''}
              </td>
            </tr>
            <tr>
              <th scope="row">Generated</th>
              <td>{generated}</td>
              <th scope="row">Reference</th>
              <td>{data.scope?.briefRef || 'Not recorded'}</td>
            </tr>
          </tbody>
        </table>
      </header>

      <section>
        <h2>Summary</h2>
        {summaryText ? (
          <p>{summaryText}</p>
        ) : (
          <p>
            This report covers verified heat reports for {placeLabel} over
            the past {windowDays} days. The figures and hotspot list below
            come from those reports and the latest hotspot run.
          </p>
        )}
        {data.actionPlan?.[0]?.action && (
          <p>
            <strong>First step:</strong> {plainText(data.actionPlan[0].action)}
          </p>
        )}
      </section>

      <section className="print-report-keep">
        <h2>Key figures</h2>
        <table className="print-report-table">
          <thead>
            <tr>
              <th scope="col">Figure</th>
              <th scope="col">Value</th>
            </tr>
          </thead>
          <tbody>
            {figures.map(([label, value]) => (
              <tr key={label}>
                <td>{label}</td>
                <td>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {findings.length > 0 && (
        <section className="print-report-keep">
          <h2>Main findings</h2>
          <ul>
            {findings.map((item) => (
              <li key={item}>{plainText(item)}</li>
            ))}
          </ul>
        </section>
      )}

      <PrintReportCharts
        data={data}
        formatLocation={formatLocation}
        plainText={plainText}
      />

      <section className="print-report-keep">
        <h2>Comparison and peak hours</h2>
        <table className="print-report-table">
          <tbody>
            <tr>
              <td>City average temperature</td>
              <td>{data.baseline?.cityAvgTemp != null ? `${data.baseline.cityAvgTemp} °C` : 'Not recorded'}</td>
            </tr>
            <tr>
              <td>Area difference from city average</td>
              <td>{data.baseline?.areaAvgTempDelta != null ? `${data.baseline.areaAvgTempDelta > 0 ? '+' : ''}${data.baseline.areaAvgTempDelta} °C` : 'Not recorded'}</td>
            </tr>
            <tr>
              <td>City reports in period</td>
              <td>{data.baseline?.cityReportCount ?? 'Not recorded'}</td>
            </tr>
            <tr>
              <td>Area rank by hotspot TVI</td>
              <td>{data.comparative?.areaRank != null && data.comparative?.areasRanked != null ? `${data.comparative.areaRank} of ${data.comparative.areasRanked} areas` : 'Not recorded'}</td>
            </tr>
            <tr>
              <td>Peak heat hours</td>
              <td>{data.dangerWindow?.window || 'Not recorded'}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="print-report-keep">
        <h2>Hotspots</h2>
        {hotspots.length === 0 ? (
          <p>
            No hotspots were recorded for this area and period. Reports did
            not group into a hotspot, or no hotspot run has been published
            yet.
          </p>
        ) : (
          <table className="print-report-table print-report-hotspots">
            <thead>
              <tr>
                <th scope="col">No.</th>
                <th scope="col">Code</th>
                <th scope="col">Area</th>
                <th scope="col">Risk</th>
                <th scope="col">TVI (0 to 1)</th>
                <th scope="col">Reports</th>
                <th scope="col">Highest temp</th>
                <th scope="col">Heat index</th>
              </tr>
            </thead>
            <tbody>
              {hotspots.map((h, i) => (
                <tr key={h.id || h._id || `${h.clusterId || 'hs'}-${i}`}>
                  <td>{i + 1}</td>
                  <td>{formatCode ? formatCode(h, i) : 'Not recorded'}</td>
                  <td>
                    {formatLocation
                      ? formatLocation(h)
                      : h.area || h.city || 'Not recorded'}
                  </td>
                  <td>
                    {h.riskTier && h.riskTier !== 'unknown'
                      ? humaniseCategory(h.riskTier) || h.riskTier
                      : 'Not recorded'}
                  </td>
                  <td>{h.tvi != null ? h.tvi.toFixed(2) : 'Not scored'}</td>
                  <td>{h.reportCount ?? 'Not recorded'}</td>
                  <td>{h.peakTemp != null ? `${h.peakTemp} °C` : 'Not recorded'}</td>
                  <td>
                    {h.heatIndexMean != null
                      ? `${h.heatIndexMean} °C`
                      : 'Not recorded'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="print-report-note">
          TVI is the Thermal Vulnerability Index. It combines heat, report
          density, and population density into one score from 0 to 1. A
          higher score means the area needs attention first.
        </p>
      </section>

      <section className="print-report-keep">
        <h2>Action plan</h2>
        <p>
          Suggested actions based only on the figures in this report.
          Priorities and timeframes are suggestions, not commitments.
        </p>
        {actionPlan.length === 0 ? (
          <p>
            No actions are suggested from the current data. Keep checking
            new reports.
          </p>
        ) : (
          <table className="print-report-table print-report-action-plan">
            <thead>
              <tr>
                <th scope="col">No.</th>
                <th scope="col">Suggested action</th>
                <th scope="col">Reason (evidence in this report)</th>
                <th scope="col">Suggested priority</th>
                <th scope="col">Suggested timeframe</th>
              </tr>
            </thead>
            <tbody>
              {actionPlan.map((row, i) => (
                <tr key={`${row.action}-${i}`}>
                  <td>{i + 1}</td>
                  <td>{row.action}</td>
                  <td>{row.evidence}</td>
                  <td>{row.priority}</td>
                  <td>{row.timeframe}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="print-report-notes print-report-keep">
        <h2>Notes on the data</h2>
        <ul>
          <li>
            Figures come from verified citizen reports in the period above.
            Hotspot report counts come from the latest published hotspot run
            and may not add up to the report total.
          </li>
          <li>
            A hotspot is a group of at least 3 reports within 1 km of each
            other. Areas with fewer reports will not appear as hotspots.
          </li>
          <li>
            Temperatures are as reported and checked against weather and
            satellite data. Missing values are shown as not recorded, not
            estimated.
          </li>
          {data.dataQuality?.hotspotRunId && (
            <li>Hotspot run reference: {data.dataQuality.hotspotRunId}.</li>
          )}
        </ul>
        <p>Prepared with ThermaX, {generated}.</p>
      </section>
    </article>
  );
}
