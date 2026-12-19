import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import AnalyticsSection from './AnalyticsSection.jsx';

describe('AnalyticsSection', () => {
  it('shows honest empty states for all-zero data instead of a flat chart', () => {
    render(
      <AnalyticsSection
        charts={{
          trend: [
            { date: 'Mon', reports: 0 },
            { date: 'Tue', reports: 0 },
          ],
          severity: [{ severity: 1, value: 0 }],
        }}
        days={30}
      />
    );
    expect(screen.getByText('No reports recorded in this period yet.')).toBeTruthy();
    expect(screen.getByText('No severity data in this period yet.')).toBeTruthy();
    expect(screen.getByText('Past 30 days')).toBeTruthy();
  });

  it('shows a loading state and never invents a window label', () => {
    render(<AnalyticsSection charts={{}} loading />);
    expect(screen.getByText('Loading report trend…')).toBeTruthy();
    expect(screen.getByText('Loading severity breakdown…')).toBeTruthy();
    expect(screen.queryByText(/7 Days/)).toBeNull();
  });

  it('labels severity with plain Level wording and visible values', () => {
    render(
      <AnalyticsSection
        charts={{
          trend: [{ date: 'Mon', reports: 3 }],
          severity: [
            { severity: 'S1', value: 2 },
            { severity: 5, value: 4 },
          ],
        }}
      />
    );
    expect(screen.getByText(/Level 1 \(Mild\):/)).toBeTruthy();
    expect(screen.getByText(/Level 5 \(Extreme\):/)).toBeTruthy();
    expect(screen.getByText(/3 reports in total/)).toBeTruthy();
    // Window label derived from the data, not invented.
    expect(screen.getByText('1 day shown')).toBeTruthy();
  });
});
