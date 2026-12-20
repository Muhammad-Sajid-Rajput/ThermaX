// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render, within } from '@testing-library/react';
import KpiCards from './KpiCards.jsx';

describe('KpiCards honest states', () => {
  it('shows an empty state, not Loading, when there are no KPIs', () => {
    const view = render(<KpiCards kpis={[]} />);
    expect(within(view.container).getByText(/No summary figures/)).toBeTruthy();
    expect(view.container.textContent).not.toContain('Loading');
  });

  it('renders real values and keeps a zero pending count neutral', () => {
    const view = render(
      <KpiCards
        kpis={[
          { label: 'Pending Review', value: 0, change: 'Nothing waiting', tone: 'hot' },
          { label: 'Total Reports', value: 179, change: 'All time', tone: 'neutral' },
        ]}
      />
    );
    const pendingCard = within(view.container).getByText('Pending Review').closest('div.rounded-md');
    expect(pendingCard.className).not.toContain('bg-red-50');
    expect(within(view.container).getByText('179')).toBeTruthy();
  });

  it('shows Not recorded instead of inventing a missing value', () => {
    const view = render(<KpiCards kpis={[{ label: 'Avg Severity', tone: 'warm' }]} />);
    expect(within(view.container).getByText('Not recorded')).toBeTruthy();
  });
});
