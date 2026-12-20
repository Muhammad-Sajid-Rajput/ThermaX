// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  submitHeatReport: vi.fn(async () => ({ ok: true })),
  detectAreaName: vi.fn(async () => 'Saddar'),
  weather: { data: null, isLoading: false, isError: false },
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));
vi.mock('react-hot-toast', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: true, requireAuth: vi.fn() }),
}));
vi.mock('./MiniMap', () => ({
  default: (props) => (
    <div>
      <div data-testid="minimap" data-zoom={props.zoom} />
      <button
        type="button"
        onClick={() => props.onPinClick?.({ lat: 51.5074, lng: -0.1278 })}
      >
        mock pin outside Pakistan
      </button>
    </div>
  ),
}));
vi.mock('../../services/api', () => ({
  detectAreaName: mocks.detectAreaName,
  submitHeatReport: mocks.submitHeatReport,
  buildReportFormData: (payload) => payload,
  getSubmissionErrorMessage: () => 'Submission failed. Please try again.',
  formatTimestamp: (value) =>
    new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)),
}));
vi.mock('../../services/weatherService', () => ({
  fetchCurrentWeather: vi.fn(async () => ({ temperature: 35, heatIndex: 40 })),
}));
vi.mock('../../hooks/data/useWeather', () => ({
  default: () => mocks.weather,
}));
vi.mock('../../stores/userLocationStore', () => {
  const state = {
    lat: null,
    lng: null,
    status: 'idle',
    error: null,
    requestLocation: vi.fn(async () => null),
  };
  const useStore = (selector) => selector(state);
  useStore.getState = () => state;
  return { default: useStore };
});

import HeatReport from './HeatReportPage.jsx';
import { toast } from 'react-hot-toast';

function fillValidLocation() {
  fireEvent.change(screen.getByLabelText(/Latitude/), {
    target: { value: '24.8607' },
  });
  fireEvent.change(screen.getByLabelText(/Longitude/), {
    target: { value: '67.0011' },
  });
}

async function goToReview() {
  fillValidLocation();
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  fireEvent.click(screen.getByRole('radio', { name: 'Level 3, High' }));
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(screen.getByText('Review & Submit')).toBeTruthy();
}

afterEach(() => cleanup());

beforeEach(() => {
  vi.clearAllMocks();
  mocks.submitHeatReport.mockResolvedValue({ ok: true });
  mocks.detectAreaName.mockResolvedValue('Saddar');
  mocks.weather = { data: null, isLoading: false, isError: false };
});

describe('HeatReport form validation', () => {
  it('shows a focused error summary and inline errors, clearing as fields are fixed', () => {
    render(<HeatReport />);
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(toast.error).toHaveBeenCalledWith('Enter a latitude.');
    const summary = screen.getByRole('alert');
    expect(summary.textContent).toContain('Enter a latitude.');
    expect(summary.textContent).not.toContain('• Enter');
    expect(document.activeElement).toBe(summary);

    const latitude = screen.getByLabelText(/Latitude/);
    expect(latitude).toHaveAttribute('aria-invalid', 'true');
    expect(latitude.getAttribute('aria-describedby')).toBe(
      'report-latitude-error'
    );

    fireEvent.change(latitude, { target: { value: '24.8607' } });
    expect(screen.queryByText('Enter a latitude.')).toBeNull();
    expect(latitude).toHaveAttribute('aria-invalid', 'false');
  });

  it('blocks Continue for coordinates outside Pakistan', () => {
    render(<HeatReport />);
    fireEvent.change(screen.getByLabelText(/Latitude/), {
      target: { value: '51.5074' },
    });
    fireEvent.change(screen.getByLabelText(/Longitude/), {
      target: { value: '-0.1278' },
    });
    expect(screen.getByText('Coordinates are outside Pakistan')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByRole('alert').textContent).toContain(
      'Report location must be within Pakistan.'
    );
    expect(screen.getByText('Location Information')).toBeTruthy();
  });

  it('labels weather by entered coordinates, not as the user location', () => {
    mocks.weather = {
      data: { temperature: 35, heatIndex: null, humidity: 40, condition: 'Sunny', uv: null },
      isLoading: false,
      isError: false,
    };
    render(<HeatReport />);
    fillValidLocation();
    expect(
      screen.getByText('Current weather at the entered coordinates')
    ).toBeTruthy();
    expect(screen.queryByText(/at your location/)).toBeNull();
  });
});

describe('HeatReport civic layout', () => {
  it('keeps heading, step indicator and all step labels', () => {
    render(<HeatReport />);
    expect(screen.getByRole('heading', { name: 'Submit Heat Report' })).toBeTruthy();
    expect(screen.getByText('Step 1 of 4')).toBeTruthy();
    for (const [n, label] of ['Location', 'Severity', 'Evidence', 'Review'].entries()) {
      expect(screen.getByRole('button', { name: `Step ${n + 1}: ${label}` })).toBeTruthy();
    }
    expect(screen.getByRole('button', { name: /Use My Location/ })).toBeTruthy();
    expect(screen.getByLabelText(/Observation Time/)).toBeTruthy();
  });
});

describe('HeatReport review and submit', () => {
  it('shows severity vocabulary, category, observed time and Edit buttons', async () => {
    mocks.weather = {
      data: { temperature: 35, heatIndex: null, humidity: null, condition: null, uv: null },
      isLoading: false,
      isError: false,
    };
    render(<HeatReport />);
    await goToReview();

    expect(screen.getByText('Level 3 (High)')).toBeTruthy();
    expect(screen.getByText(/Category: Urban heat island/)).toBeTruthy();
    expect(screen.getByText(/Observed:/)).toBeTruthy();
    // Null heat index and UV are omitted, never rendered blank.
    expect(screen.queryByText(/Heat index/)).toBeNull();
    expect(screen.queryByText(/UV/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Edit severity' }));
    expect(screen.getByText('Heat Severity Level')).toBeTruthy();
    expect(
      screen.getByRole('radio', { name: 'Level 3, High' })
    ).toHaveAttribute('aria-checked', 'true');
  });

  it('disables Submit Report when the pin moves outside Pakistan at Review', async () => {
    render(<HeatReport />);
    await goToReview();
    fireEvent.click(
      screen.getByRole('button', { name: 'mock pin outside Pakistan' })
    );
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Submit Report/ })).toBeDisabled();
    });
    expect(screen.getByText(/cannot be submitted because the location is/)).toBeTruthy();
    expect(mocks.submitHeatReport).not.toHaveBeenCalled();
  });

  it('submits and offers go now or stay instead of forcing a redirect', async () => {
    render(<HeatReport />);
    await goToReview();
    fireEvent.click(screen.getByRole('button', { name: /Submit Report/ }));

    await waitFor(() => expect(mocks.submitHeatReport).toHaveBeenCalled());
    const payload = mocks.submitHeatReport.mock.calls[0][0];
    expect(payload).toMatchObject({
      latitude: 24.8607,
      longitude: 67.0011,
      severity: '3',
      causes: [],
      description: '',
      temperature: 40,
    });
    expect(typeof payload.observedAt).toBe('string');
    const stay = await screen.findByRole('button', { name: 'Stay Here' });
    expect(screen.getByRole('button', { name: 'Go to My Reports' })).toBeTruthy();
    expect(mocks.navigate).not.toHaveBeenCalled();

    fireEvent.click(stay);
    expect(screen.queryByText('Report Submitted!')).toBeNull();
    expect(screen.getByText('Location Information')).toBeTruthy();
  });

  it('states plainly that photo upload is not available on the Evidence step', async () => {
    render(<HeatReport />);
    fillValidLocation();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Level 2, Moderate' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText(/Photo upload is not available yet/)).toBeTruthy();
    expect(screen.getByLabelText(/Field notes/)).toHaveAttribute(
      'maxlength',
      '500'
    );
  });
});
