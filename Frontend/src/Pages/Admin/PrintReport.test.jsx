// @vitest-environment jsdom
import { test, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import PrintReport from './PrintReport.jsx';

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
  expect(screen.getByText('Notes on the data')).toBeTruthy();
  // The duplicated recommended-first-step sentence is not repeated.
  expect(screen.queryByText(/Recommended first step/)).toBeNull();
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
  expect(screen.getByText(/No actions are recommended/)).toBeTruthy();
});
