// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import SubmissionStatusPage from './SubmissionStatusPage.jsx';

vi.mock('../../services/api.js', () => ({
  formatTimestamp: () => '20 Dec 2026, 2:40 pm',
}));
vi.mock('react-hot-toast', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const renderPage = (state) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: '/submission-status', state }]}>
      <Routes>
        <Route path="/submission-status" element={<SubmissionStatusPage />} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(navigator, {
    clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
  });
});
afterEach(() => cleanup());

describe('SubmissionStatusPage civic redesign', () => {
  it('valid submission keeps heading, details and actions, copy works', async () => {
    renderPage({ id: 'TX-123', status: 'valid', timestamp: '2026-12-20T10:00:00Z' });
    expect(
      screen.getByRole('heading', { name: 'Report Submitted Successfully' })
    ).toBeTruthy();
    expect(screen.getByText(/received and queued for quality checks/)).toBeTruthy();
    expect(screen.getByText('Submission ID')).toBeTruthy();
    expect(screen.getByText('TX-123')).toBeTruthy();
    expect(screen.getByText('Received')).toBeTruthy();
    expect(screen.getByText('20 Dec 2026, 2:40 pm')).toBeTruthy();
    expect(screen.getByRole('button', { name: /View Map Dashboard/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /View My Reports/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Copy submission ID' }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Copied submission ID to clipboard')
    );
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('TX-123');
  });

  it('flagged submission keeps review wording and status label', () => {
    renderPage({ id: 'TX-9', status: 'flagged', timestamp: '2026-12-20T10:00:00Z' });
    expect(
      screen.getByRole('heading', { name: 'Report Flagged for Review' })
    ).toBeTruthy();
    expect(screen.getByText(/flagged for manual review/)).toBeTruthy();
  });

  it('missing id and timestamp are shown honestly, no copy button', () => {
    renderPage({ status: 'pending' });
    expect(screen.getByRole('heading', { name: 'Report Submitted' })).toBeTruthy();
    expect(screen.getAllByText('Not recorded').length).toBe(2);
    expect(screen.queryByRole('button', { name: 'Copy submission ID' })).toBeNull();
  });

  it('copy failure reports an error toast', async () => {
    navigator.clipboard.writeText.mockRejectedValue(new Error('denied'));
    renderPage({ id: 'TX-1', status: 'valid', timestamp: '2026-12-20T10:00:00Z' });
    fireEvent.click(screen.getByRole('button', { name: 'Copy submission ID' }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Could not copy the submission ID. Please copy it manually.'
      )
    );
  });

  it('direct visit with no state keeps honest empty state and actions', () => {
    renderPage(null);
    expect(screen.getByRole('heading', { name: 'No submission data' })).toBeTruthy();
    expect(screen.getByText(/nothing to display/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Submit a Report' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /My Reports/ })).toBeTruthy();
  });
});
