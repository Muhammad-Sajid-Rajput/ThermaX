import { humaniseCategory } from '../../utils/reportLabels.js';
import { formatAdminDate } from '../../utils/formatDate.js';
import PrintReportCharts from './PrintReportCharts.jsx';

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
            {data.actionPlan[0].owner
              ? ` Suggested lead: ${data.actionPlan[0].owner}.`
              : ''}
          </p>
        )}
      </section>

      <section>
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
        <section>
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

      <section>
        <h2>Hotspots</h2>
        {hotspots.length === 0 ? (
          <p>
            No hotspots were recorded for this area and period. Reports did
            not group into a hotspot, or no hotspot run has been published
            yet.
          </p>
        ) : (
          <table className="print-report-table">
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

      <section>
        <h2>Recommended actions</h2>
        {recommendations.length === 0 ? (
          <p>
            No actions are recommended from the current data. Keep checking
            new reports.
          </p>
        ) : (
          <ol>
            {recommendations.map((item) => (
              <li key={item.key || item.title}>
                <strong>{item.title}.</strong> {plainText(item.text)}
                {item.leadAgency ? ` Lead: ${item.leadAgency}.` : ''}
                {item.timeline ? ` When: ${item.timeline}.` : ''}
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="print-report-notes">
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
