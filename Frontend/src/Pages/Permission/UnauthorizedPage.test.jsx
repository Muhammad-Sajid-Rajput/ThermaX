// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, within, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';

const { auth } = vi.hoisted(() => ({ auth: { user: null } }));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: auth.user }),
}));

import UnauthorizedPage from './UnauthorizedPage.jsx';

function LoginProbe() {
  const location = useLocation();
  return <div>login page from {location.state?.from || 'none'}</div>;
}

// Queries are scoped to the render's own container, matching
// PermissionPage.test.jsx in this folder.
function renderUnauthorizedRoute(initialEntries = ['/unauthorized']) {
  const view = render(
    <MemoryRouter initialEntries={initialEntries}>
      <Routes>
        <Route path="/unauthorized" element={<UnauthorizedPage />} />
        <Route path="/dashboard" element={<div>dashboard page</div>} />
        <Route path="/login" element={<LoginProbe />} />
      </Routes>
    </MemoryRouter>
  );
  return within(view.container);
}

beforeEach(() => {
  auth.user = null;
});

describe('UnauthorizedPage', () => {
  it('keeps every element in the civic square panel with 44px focusable actions', () => {
    const q = renderUnauthorizedRoute();
    const heading = q.getByRole('heading', { level: 1, name: 'Access Denied: Admin Only' });
    expect(heading.className).toContain('font-serif');
    expect(q.getByText('This area requires administrator privileges')).toBeTruthy();
    expect(q.getByText(/contact your system administrator/i)).toBeTruthy();
    expect(q.getByText('You may need to log in with an admin account')).toBeTruthy();
    const panel = heading.parentElement;
    expect(panel.className).toContain('border-t-green-800');
    expect(panel.className).not.toContain('rounded');
    for (const name of [/go to dashboard/i, /go back/i, /log in/i]) {
      const button = q.getByRole('button', { name });
      expect(button.className).toContain('min-h-11');
      expect(button.className).toContain('focus-visible:ring-2');
    }
  });

  it('shows the signed-in user and citizen role, and hides the login prompt', () => {
    auth.user = { name: 'Test Citizen', role: 'USER' };
    const q = renderUnauthorizedRoute();
    expect(q.getByText(/logged in as:/i)).toBeTruthy();
    expect(q.getByText(/Test Citizen/)).toBeTruthy();
    expect(q.getByText('Citizen User')).toBeTruthy();
    expect(q.queryByRole('button', { name: /log in/i })).toBeNull();
  });

  it('labels an admin account as Administrator', () => {
    auth.user = { name: 'Test Admin', role: 'ADMIN' };
    const q = renderUnauthorizedRoute();
    expect(q.getByText('Administrator')).toBeTruthy();
  });

  it('dashboard button goes to the dashboard', () => {
    const q = renderUnauthorizedRoute();
    fireEvent.click(q.getByRole('button', { name: /go to dashboard/i }));
    expect(q.getByText('dashboard page')).toBeTruthy();
  });

  it('go back falls back to the dashboard with no history entry', () => {
    const q = renderUnauthorizedRoute();
    fireEvent.click(q.getByRole('button', { name: /go back/i }));
    expect(q.getByText('dashboard page')).toBeTruthy();
  });

  it('login carries the attempted URL, defaulting to /admin', () => {
    const q = renderUnauthorizedRoute();
    fireEvent.click(q.getByRole('button', { name: /log in/i }));
    expect(q.getByText('login page from /admin')).toBeTruthy();
  });

  it('login carries the attempted URL from location state', () => {
    const q = renderUnauthorizedRoute([
      { pathname: '/unauthorized', state: { from: '/admin/users' } },
    ]);
    fireEvent.click(q.getByRole('button', { name: /log in/i }));
    expect(q.getByText('login page from /admin/users')).toBeTruthy();
  });
});
