// @vitest-environment jsdom
import { test, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import PrintReport from './PrintReport.jsx';
import { readFileSync } from 'node:fs';

afterEach(cleanup);

const data = {
  scope: { city: 'Karachi', days: 30, to: '2026-12-19', briefRef: 'TX-1' },
  summary: {
    totalReports: 42,
    avgTemp: 36.1,
    peakTemp: 41.2,
    activeHotspots: 2,
    criticalHotspots: 1,
  },
  ministerBrief: 'Heat is high in Saddar. Recommended first step: open cooling places.',
  actionPlan: [{ action: 'Open cooling places in Saddar', owner: 'District team' }],
  hotspots: [
    {
      id: 'h1',
      area: 'Saddar',
      city: 'Karachi',
      riskTier: 'high',
      tvi: 0.62,
      reportCount: 7,
      peakTemp: 41.2,
      heatIndexMean: 44,
    },
  ],
  dataQuality: { hotspotRunId: 'run-9' },
};

test('print report is a plain document with tables and numbered actions', () => {
  render(
    <PrintReport
      data={data}
      reportTitle="ThermaX Karachi Thermal Report"
      placeLabel="City: Karachi"
      windowDays={30}
      recommendations={[
        {
          key: 'a1',
          title: 'Set up water points',
          text: 'Put drinking water points near Saddar market.',
          leadAgency: 'District team',
          timeline: 'Immediate (0-48 hours)',
        },
      ]}
      findings={['Saddar is the hottest area this week.']}
      formatLocation={(h) => h.area}
      formatCode={() => 'SDR-01'}
    />
  );

  expect(
    screen.getByRole('heading', { name: 'ThermaX Karachi Thermal Report' })
  ).toBeTruthy();
  expect(screen.getByText('Key figures')).toBeTruthy();
  expect(screen.getByText('Confirmed reports')).toBeTruthy();
  expect(screen.getByText('42')).toBeTruthy();
  expect(screen.getByText('SDR-01')).toBeTruthy();
  expect(screen.getByText(/Set up water points/)).toBeTruthy();
  // Action plan is a report table, suggested only, no owner named.
  expect(screen.getByRole('heading', { name: 'Action plan' })).toBeTruthy();
  expect(screen.getByText('Suggested action')).toBeTruthy();
  expect(screen.getByText('Reason (evidence in this report)')).toBeTruthy();
  expect(screen.getByText('Suggested priority')).toBeTruthy();
  expect(screen.getByText('Suggested timeframe')).toBeTruthy();
  expect(screen.getByText(/Highest TVI in this report, 0\.62/)).toBeTruthy();
  expect(screen.queryByText(/District team/)).toBeNull();
  expect(screen.getByText('Notes on the data')).toBeTruthy();
  // The duplicated recommended-first-step sentence is not repeated.
  expect(screen.queryByText(/Recommended first step/)).toBeNull();
});

const chartData = {
  ...data,
  baseline: { cityAvgTemp: 35.4, areaAvgTempDelta: 0.7, cityReportCount: 120 },
  tempSeries: [
    { date: '2026-12-10', avgTemp: 34.0 },
    { date: '2026-12-11', avgTemp: 35.0 },
    { date: '2026-12-12', avgTemp: null },
    { date: '2026-12-13', avgTemp: 37.5 },
    { date: '2026-12-14', avgTemp: 38.0 },
    { date: '2026-12-15', avgTemp: 36.5 },
  ],
  volumeSeries: [
    { date: '2026-12-10', count: 2 },
    { date: '2026-12-11', count: 0 },
    { date: '2026-12-12', count: 5 },
    { date: '2026-12-13', count: 9 },
    { date: '2026-12-14', count: 4 },
    { date: '2026-12-15', count: 3 },
  ],
  severityDistribution: [
    { severity: 1, count: 2 },
    { severity: 2, count: 5 },
    { severity: 3, count: 10 },
    { severity: 4, count: 8 },
    { severity: 5, count: 5 },
  ],
  causeBreakdown: [
    { cause: 'No shade', count: 14, pct: 46.7 },
    { cause: 'Concrete and asphalt', count: 9, pct: 30.0 },
    { cause: 'No trees', count: 6, pct: 20.0 },
  ],
  hotspots: [
    {
      id: 'h1',
      area: 'Saddar',
      city: 'Karachi',
      riskTier: 'high',
      tvi: 0.62,
      reportCount: 7,
      peakTemp: 41.2,
      heatIndexMean: 44,
    },
    {
      id: 'h2',
      area: 'Latifabad',
      city: 'Karachi',
      riskTier: 'moderate',
      tvi: 0.41,
      reportCount: 5,
      peakTemp: 39.8,
      heatIndexMean: 42,
    },
  ],
};

test('print report charts the series with numbered figures and readings', () => {
  const { container } = render(
    <PrintReport
      data={chartData}
      reportTitle="ThermaX Karachi Thermal Report"
      placeLabel="City: Karachi"
      windowDays={30}
      recommendations={[]}
      formatLocation={(h) => h.area}
      formatCode={() => 'SDR-01'}
    />
  );

  expect(screen.getByText('Charts and analysis')).toBeTruthy();
  for (const n of [1, 2, 3, 4, 5]) {
    expect(screen.getByText(`Figure ${n}.`)).toBeTruthy();
  }
  expect(container.querySelectorAll('figure svg')).toHaveLength(5);
  // Peak day labelled, gap explained, trend from real halves.
  expect(screen.getByText(/Peak 38 °C, 14 Dec/)).toBeTruthy();
  expect(screen.getByText(/1 day had no temperature measurement/)).toBeTruthy();
  expect(screen.getByText(/second half of the period averaged/)).toBeTruthy();
  // Baseline comparison.
  expect(screen.getByText(/city average temperature.*35\.4 °C/)).toBeTruthy();
  expect(screen.getByText(/0\.7 °C above that/)).toBeTruthy();
  // Busiest day, severity share, top cause, top hotspot.
  expect(screen.getByText(/busiest day was 13 Dec 2026 with 9 reports/)).toBeTruthy();
  expect(screen.getByText(/13 of 30 reports \(43%\) were Level 4/)).toBeTruthy();
  expect(screen.getByText(/cause named most often was "No shade"/)).toBeTruthy();
  expect(screen.getByText(/highest TVI is 0\.62 for Saddar/)).toBeTruthy();
  // Severity labels use the shared vocabulary.
  expect(screen.getByText('Level 1 (Mild)')).toBeTruthy();
  expect(screen.getByText('Level 5 (Extreme)')).toBeTruthy();
});

test('print report shows honest notes instead of empty charts', () => {
  const { container } = render(
    <PrintReport
      data={{
        ...data,
        tempSeries: [{ date: '2026-12-10', avgTemp: null }],
        volumeSeries: [{ date: '2026-12-10', count: 0 }],
        severityDistribution: [1, 2, 3, 4, 5].map((severity) => ({
          severity,
          count: 0,
        })),
        causeBreakdown: [],
        hotspots: [],
      }}
      reportTitle="ThermaX Karachi Thermal Report"
      placeLabel="City: Karachi"
      windowDays={30}
      recommendations={[]}
    />
  );

  expect(container.querySelectorAll('figure')).toHaveLength(0);
  expect(screen.getByText(/Daily temperature is not charted/)).toBeTruthy();
  expect(screen.getByText(/Reports per day are not charted/)).toBeTruthy();
  expect(screen.getByText(/Severity is not charted/)).toBeTruthy();
  expect(
    screen.getByText(/Reported causes are not shown because too few reports/)
  ).toBeTruthy();
});

test('print report falls back to risk tiers when TVI is missing', () => {
  render(
    <PrintReport
      data={{
        ...chartData,
        hotspots: [
          { id: 'h1', area: 'Saddar', riskTier: 'high', tvi: null, reportCount: 7 },
          { id: 'h2', area: 'Latifabad', riskTier: 'high', tvi: null, reportCount: 5 },
          { id: 'h3', area: 'Gulshan', riskTier: 'low', tvi: null, reportCount: 3 },
        ],
      }}
      reportTitle="ThermaX Karachi Thermal Report"
      placeLabel="City: Karachi"
      windowDays={30}
      recommendations={[]}
      formatLocation={(h) => h.area}
    />
  );
  expect(screen.getByText(/No hotspot has a TVI score/)).toBeTruthy();
  expect(screen.getByText('High risk')).toBeTruthy();
});

test('print report says so plainly when there are no hotspots', () => {
  render(
    <PrintReport
      data={{ ...data, hotspots: [] }}
      reportTitle="ThermaX Karachi Thermal Report"
      placeLabel="City: Karachi"
      windowDays={30}
      recommendations={[]}
    />
  );
  expect(screen.getByText(/No hotspots were recorded/)).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Action plan' })).toBeTruthy();
});

test('title block is first and exempt from the print header suppression', () => {
  const { container } = render(
    <PrintReport
      data={data}
      reportTitle="ThermaX Punjab Thermal Report"
      placeLabel="Province: Punjab"
      windowDays={90}
      recommendations={[]}
    />
  );
  const doc = container.querySelector('.print-report-document');
  expect(doc.firstElementChild.className).toContain('print-report-head');
  expect(screen.getByText('ThermaX Punjab Thermal Report')).toBeTruthy();
  expect(screen.getAllByText('Area').length).toBeGreaterThan(0);
  expect(screen.getByText('Reference')).toBeTruthy();
  const css = readFileSync('src/index.css', 'utf8');
  expect(css).toContain('header:not(.print-report-header):not(.print-report-head)');
});
