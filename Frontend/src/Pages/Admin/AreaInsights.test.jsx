// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import AreaInsights from './AreaInsights.jsx';
import { toast } from 'react-hot-toast';

const api = vi.hoisted(() => ({
  fetchInsights: vi.fn(),
  searchNominatimLocations: vi.fn(),
}));
vi.mock('../../services/api', () => api);
vi.mock('react-hot-toast', () => {
  const toast = vi.fn();
  toast.success = vi.fn();
  toast.error = vi.fn();
  return { toast };
});

const briefing = {
  scope: {
    city: 'Karachi',
    province: 'Sindh',
    days: 30,
    from: '2026-11-21',
    to: '2026-12-20',
    briefRef: 'TX-KHI-1',
    population: { count: 1000000 },
  },
  summary: {
    totalReports: 33,
    avgTemp: 36.1,
    peakTemp: 41.2,
    activeHotspots: 1,
    criticalHotspots: 0,
  },
  actionPlan: [
    {
      directiveId: 'dense-pop-priority',
      action: 'Open cooling places in Saddar',
      owner: 'District team',
      phaseNumber: 1,
      rank: 1,
    },
  ],
  topDirectives: [
    { id: 'dense-pop-priority', text: 'Set up drinking water points in Saddar.' },
  ],
  ministerBrief:
    'Heat is high in Saddar. Recommended first step: open cooling places.',
  dangerWindow: { window: '12:00 to 14:00', peakMeanTemp: 40.5, peakHour: 13 },
  escalation: {
    status: 'WATCH',
    last48hCount: 12,
    outlierNotifications: { extreme_contradiction: 0, enrichment_failed: 0 },
  },
  comparative: { areaRank: 2, areasRanked: 9, cityAvgTemp: 35.4, areaDeltaC: 0.7 },
  takeaways: [
    'Highest-risk zone: Saddar, ranked #1 by heat risk.',
    'Extreme heat concentrates in the early afternoon danger window.',
    'One hotspot is overlapping schools and clinics.',
    'Report volume up compared with the previous window.',
    'Shade cover is thin near the main market.',
  ],
  volumeSeries: [
    { date: '2026-12-19', count: 4 },
    { date: '2026-12-20', count: 6 },
  ],
  severityDistribution: [
    { severity: 3, count: 5 },
    { severity: 5, count: 2 },
  ],
  tempSeries: [
    { date: '2026-12-19', avgTemp: 35.5 },
    { date: '2026-12-20', avgTemp: 36.5 },
  ],
  dataQuality: {
    trendEligible: true,
    verifiedCount: 33,
    reportCount: 40,
    flaggedCount: 7,
    minReportsForTrend: 10,
    hotspotRunId: 'run-9',
  },
  causeBreakdown: [{ cause: 'no_shade', count: 10, pct: 50 }],
  receptorFlags: [{ hotspotId: 'h1', area: 'Saddar', riskTier: 'high', receptors: ['school'] }],
  baseline: { cityReportCount: 120 },
  hotspots: [
    {
      id: 'h1',
      clusterId: 'cluster-1',
      area: 'Saddar',
      city: 'Karachi',
      riskTier: 'high',
      tvi: 0.62,
      tviComponents: { heat: 0.7, reports: 0.6, population: 0.5 },
      reportCount: 7,
      peakTemp: 41.2,
      heatIndexMean: 44,
      directives: [{ id: 'dense-pop-priority', text: 'Set up drinking water points in Saddar.' }],
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchInsights.mockResolvedValue(briefing);
  api.searchNominatimLocations.mockResolvedValue([]);
});
afterEach(() => cleanup());

describe('AreaInsights civic redesign', () => {
  it('keeps heading, filters, summary, KPIs, findings, charts, table, dossiers, plan and notes', async () => {
    const { container } = render(<AreaInsights />);
    expect(screen.getByRole('heading', { name: 'Area Insights' })).toBeTruthy();
    expect(screen.getByText('Administration')).toBeTruthy();
    expect(
      screen.getByText('Heat risk briefing and action plan for the selected area')
    ).toBeTruthy();
    const exportButton = screen.getByRole('button', { name: /Export Report \(PDF\)/ });
    expect(exportButton.className).toContain('min-h-11');

    expect(screen.getByRole('button', { name: 'City Search' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Province Scope' })).toBeTruthy();
    expect(screen.getByLabelText('Search City or Town in Pakistan')).toBeTruthy();
    expect(screen.getByText('Live Location Search')).toBeTruthy();
    for (const d of [7, 30, 90]) {
      expect(screen.getByRole('button', { name: `Past ${d} days` })).toBeTruthy();
    }
    expect(screen.getByRole('button', { name: 'Refresh city briefing' })).toBeTruthy();

    const main = await screen.findByRole('main', {}, { timeout: 10000 });
    const inMain = within(main);
    expect(inMain.getByText('Summary')).toBeTruthy();
    expect(inMain.getAllByText('TX-KHI-1')).toHaveLength(2);
    expect(inMain.getByText('Top Recommended Action')).toBeTruthy();
    expect(inMain.getByRole('heading', { name: /Open cooling places in Saddar/ })).toBeTruthy();
    expect(inMain.getByText(/Heat is high in Saddar\./)).toBeTruthy();
    expect(inMain.getByText(/Suggested lead:/)).toBeTruthy();
    expect(inMain.getByText(/Peak Danger Hours:/)).toBeTruthy();
    expect(inMain.getByText(/Population:/)).toBeTruthy();
    expect(inMain.getByText('Recent Activity (Past 48 Hours)')).toBeTruthy();
    expect(inMain.getByText(/Watch Status Active:/)).toBeTruthy();
    expect(inMain.getByText(/Area Comparison:/)).toBeTruthy();

    for (const label of [
      'Confirmed Reports',
      'Average Temperature',
      'Highest Temperature',
      'Active Hotspots',
      'Critical Hotspots',
    ]) {
      expect(inMain.getAllByText(label).length).toBeGreaterThanOrEqual(1);
    }
    expect(inMain.getByText('33')).toBeTruthy();
    expect(inMain.getByText('36.1°C')).toBeTruthy();

    expect(inMain.getByRole('heading', { name: 'Priority Action Areas' })).toBeTruthy();
    expect(inMain.getByText('Hottest Area')).toBeTruthy();
    expect(inMain.getByText('Peak Heat Hours')).toBeTruthy();
    for (const group of [
      'Highest-risk areas',
      'Peak heat hours',
      'Places needing protection',
      'Recent changes',
      'Additional findings',
    ]) {
      expect(inMain.getByRole('heading', { name: group })).toBeTruthy();
    }

    expect(inMain.getByText('Reports per Day')).toBeTruthy();
    expect(inMain.getByText('Severity Breakdown')).toBeTruthy();
    expect(
      inMain.getByRole('heading', { name: /Daily Average Temperature \(Past 30 Days\)/ })
    ).toBeTruthy();
    expect(
      inMain.getByRole('heading', { name: 'Why Is This Area Hot? (Reported by Citizens)' })
    ).toBeTruthy();
    expect(inMain.getByRole('progressbar', { name: /10 reports, 50 percent/ })).toBeTruthy();

    expect(inMain.getByRole('heading', { name: 'Ranked Heat Hotspots' })).toBeTruthy();
    const table = inMain.getByRole('table');
    for (const col of [
      'Zone Code',
      'Area & City',
      'Thermal Vulnerability Index (TVI), 0 to 1',
      'Risk Level',
      'Nearby Places',
      'Confirmed Reports',
      'Highest Temp',
      'Heat Index',
    ]) {
      expect(within(table).getByRole('columnheader', { name: col })).toBeTruthy();
    }
    expect(within(table).getByText('SDR-01')).toBeTruthy();
    expect(within(table).getByText('0.62')).toBeTruthy();
    expect(
      inMain.getByText('Nearby places are identified from descriptions in citizen reports.')
    ).toBeTruthy();

    expect(
      inMain.getByRole('heading', { name: /Detailed Area Summaries & Safety Instructions/ })
    ).toBeTruthy();
    expect(inMain.getByRole('heading', { name: /City Heat Action Plan/ })).toBeTruthy();
    expect(
      inMain.getByText('Set up shaded cooling places and drinking water points')
    ).toBeTruthy();
    expect(inMain.getByText(/Target Areas \(1\):/)).toBeTruthy();

    expect(
      inMain.getByRole('heading', { name: /Data Summary & Verification Notes/ })
    ).toBeTruthy();
    for (const tile of ['Report ID', 'Total Reports', 'Time Period', 'Data Quality', 'Hotspot Analysis Run']) {
      expect(inMain.getByText(tile)).toBeTruthy();
    }
    expect(inMain.getByRole('button', { name: 'Copy full Report ID' })).toBeTruthy();
    expect(inMain.getByRole('button', { name: 'Copy full Run ID' })).toBeTruthy();

    // Print document still rendered for print, screen main stays separate.
    expect(container.querySelector('.print-report-document')).toBeTruthy();
    expect(container.querySelector('.area-insights-page')).toBeTruthy();
    expect(api.fetchInsights).toHaveBeenCalledWith({ days: 30, city: 'Karachi' });
  }, 20000);

  it('province scope and time window refetch with the same API params', async () => {
    render(<AreaInsights />);
    await screen.findByRole('main', {}, { timeout: 10000 });
    fireEvent.click(screen.getByRole('button', { name: 'Province Scope' }));
    expect(await screen.findByLabelText('Select Province')).toBeTruthy();
    expect(api.fetchInsights).toHaveBeenCalledWith({
      days: 30,
      province: 'Punjab',
      city: 'Lahore',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Past 7 days' }));
    expect(api.fetchInsights).toHaveBeenCalledWith({
      days: 7,
      province: 'Punjab',
      city: 'Lahore',
    });
  });

  it('load failure shows the alert, disables export and pops the error top-right', async () => {
    api.fetchInsights.mockRejectedValue(new Error('down'));
    render(<AreaInsights />);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('The area report could not be prepared')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Retry loading briefing' })
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: /Export Report \(PDF\)/ }).disabled).toBe(true);
    expect(toast.error).toHaveBeenCalledWith(
      'The area report could not be prepared.',
      { position: 'top-right' }
    );
  });
});
