// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, within, fireEvent } from '@testing-library/react';
import { PanelError, SkeletonCards, AllClear } from './AdminState.jsx';

describe('AdminState', () => {
  it('shows a load failure as an alert with retry, not as zero or empty', () => {
    const onRetry = vi.fn();
    const view = render(<PanelError title="Hotspots could not load" onRetry={onRetry} />);
    const alert = within(view.container).getByRole('alert');
    expect(alert.textContent).toContain('Hotspots could not load');
    fireEvent.click(within(view.container).getByRole('button', { name: /retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('skeleton cards announce loading without inventing values', () => {
    const view = render(<SkeletonCards count={2} label="Loading totals" />);
    expect(within(view.container).getByRole('status', { name: 'Loading totals' })).toBeTruthy();
    expect(view.container.textContent).not.toContain('0');
  });

  it('all-clear states say the section loaded and is empty', () => {
    const view = render(<AllClear title="No reports need human review" message="Flagged outliers will appear here." />);
    expect(within(view.container).getByText('No reports need human review')).toBeTruthy();
  });
});
