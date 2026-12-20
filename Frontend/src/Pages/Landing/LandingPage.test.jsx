import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LandingPage from './LandingPage.jsx';

const authState = { isAuthenticated: false, logout: vi.fn() };
const navigateMock = vi.fn();

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => authState,
}));

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, useNavigate: () => navigateMock };
});

function renderLanding() {
  return render(
    <MemoryRouter>
      <LandingPage />
    </MemoryRouter>
  );
}

describe('LandingPage civic redesign, no element removed', () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    authState.isAuthenticated = false;
    authState.logout = vi.fn().mockResolvedValue(undefined);
    navigateMock.mockClear();
  });

  it('keeps every signed-out element', () => {
    renderLanding();
    expect(screen.getByRole('link', { name: 'ThermaX home' })).toHaveAttribute('href', '/');
    expect(screen.getAllByRole('link', { name: 'How it works' })).toHaveLength(2);
    expect(screen.getAllByRole('link', { name: 'Login' })).toHaveLength(2);
    expect(screen.getAllByRole('link', { name: 'Sign up' })).toHaveLength(2);
    expect(screen.getByText('Heat reports from across Pakistan')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: /Crowdsourced Urban Heat Mapping/ })
    ).toBeInTheDocument();
    expect(screen.getByText(/Citizens report the heat where they live/)).toBeInTheDocument();
    expect(
      screen.getByText(/Illustration: citizen reports grouped into hotspots/)
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Report Heat/ })).toBeInTheDocument();
    expect(
      screen.getByText(/An account is needed to submit a report/)
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'What ThermaX does' })
    ).toBeInTheDocument();
    expect(screen.getByText(/Citizen reports in\. Hotspots out\./)).toBeInTheDocument();
    for (const title of ['Collect reports', 'Group nearby reports', 'Plan the response']) {
      expect(screen.getByRole('heading', { level: 3, name: title })).toBeInTheDocument();
    }
    expect(screen.getByText(/severity from 1 to 5/)).toBeInTheDocument();
    expect(screen.getByText(/Thermal Vulnerability Index/)).toBeInTheDocument();
    expect(screen.getByText(/cooling shelters and water stations/)).toBeInTheDocument();
    expect(
      screen.getByText(new RegExp(`Heat mapping for Pakistani cities · ${new Date().getFullYear()}`))
    ).toBeInTheDocument();
  });

  it('signed-out Report Heat goes to login with the same state', () => {
    renderLanding();
    fireEvent.click(screen.getByRole('button', { name: /Report Heat/ }));
    expect(navigateMock).toHaveBeenCalledWith('/login', {
      state: {
        from: '/report',
        message: 'Please sign in to submit a heat report.',
      },
    });
  });

  it('keeps every signed-in element and behaviour', async () => {
    authState.isAuthenticated = true;
    renderLanding();
    expect(screen.getByRole('link', { name: 'Open app' })).toHaveAttribute('href', '/dashboard');
    expect(screen.queryByText(/An account is needed/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Report Heat/ }));
    expect(navigateMock).toHaveBeenCalledWith('/report');
    fireEvent.click(screen.getByRole('button', { name: 'Logout' }));
    expect(authState.logout).toHaveBeenCalled();
  });
});
