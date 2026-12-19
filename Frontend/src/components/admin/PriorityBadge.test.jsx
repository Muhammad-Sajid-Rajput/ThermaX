// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import PriorityBadge from './PriorityBadge.jsx';

afterEach(cleanup);

describe('PriorityBadge', () => {
  it('labels critical and high case-insensitively', () => {
    render(<PriorityBadge priority="critical" />);
    expect(screen.getByText('Critical')).toHaveClass('text-red-700');
    cleanup();
    render(<PriorityBadge priority="High" />);
    expect(screen.getByText('High')).toHaveClass('text-orange-700');
  });

  it('says priority not recorded instead of inventing a level', () => {
    render(<PriorityBadge priority={undefined} />);
    expect(screen.getByText('Priority not recorded')).toHaveClass(
      'text-slate-600'
    );
  });
});
