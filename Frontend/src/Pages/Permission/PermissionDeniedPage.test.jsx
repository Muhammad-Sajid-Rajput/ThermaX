// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render, within, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import PermissionDeniedPage from './PermissionDeniedPage.jsx';

// Queries are scoped to the render's own container, matching
// PermissionPage.test.jsx in this folder.
function renderDeniedRoute() {
  const view = render(
    <MemoryRouter initialEntries={['/permission/denied']}>
      <Routes>
        <Route path="/permission/denied" element={<PermissionDeniedPage />} />
        <Route path="/report" element={<div>report page</div>} />
        <Route path="/permission" element={<div>permission page</div>} />
        <Route path="/" element={<div>home page</div>} />
      </Routes>
    </MemoryRouter>
  );
  return within(view.container);
}

describe('PermissionDeniedPage', () => {
  it('keeps every element in the civic square panel with 44px focusable actions', () => {
    const q = renderDeniedRoute();
    const heading = q.getByRole('heading', { level: 1, name: 'Location Access Denied' });
    expect(heading.className).toContain('font-serif');
    expect(q.getByText(/cannot fill in your position/i)).toBeTruthy();
    expect(q.getByText(/entering coordinates manually/i)).toBeTruthy();
    expect(q.getByText(/browser's site settings/i)).toBeTruthy();
    const panel = heading.parentElement;
    expect(panel.className).toContain('border-t-green-800');
    expect(panel.className).not.toContain('rounded');
    for (const name of [/enter coordinates manually/i, /try again/i, /return home/i]) {
      const button = q.getByRole('button', { name });
      expect(button.className).toContain('min-h-11');
      expect(button.className).toContain('focus-visible:ring-2');
    }
  });

  it('manual entry goes to the report page', () => {
    const q = renderDeniedRoute();
    fireEvent.click(q.getByRole('button', { name: /enter coordinates manually/i }));
    expect(q.getByText('report page')).toBeTruthy();
  });

  it('try again goes back to the permission page', () => {
    const q = renderDeniedRoute();
    fireEvent.click(q.getByRole('button', { name: /try again/i }));
    expect(q.getByText('permission page')).toBeTruthy();
  });

  it('return home goes home', () => {
    const q = renderDeniedRoute();
    fireEvent.click(q.getByRole('button', { name: /return home/i }));
    expect(q.getByText('home page')).toBeTruthy();
  });
});
