// One name per destination, shared by the document title, the admin
// sidebar, and each admin page heading. The admin names are the short
// sidebar names; page subtitles carry the longer description.
export const ADMIN_DESTINATIONS = [
  { path: '/admin', name: 'Dashboard' },
  { path: '/admin/reports', name: 'Reports' },
  { path: '/admin/users', name: 'Users' },
  { path: '/admin/heatmap', name: 'Heatmap & Hotspots' },
  { path: '/admin/analytics', name: 'Analytics' },
  { path: '/admin/insights', name: 'Area Insights' },
];

const ROUTE_TITLES = {
  '/': 'ThermaX | Urban Heat Mapping',
  '/login': 'Sign In | ThermaX',
  '/signup': 'Create Account | ThermaX',
  '/dashboard': 'Dashboard | ThermaX',
  '/insight': 'Dashboard | ThermaX',
  '/reports': 'Reports | ThermaX',
  '/report': 'Submit Report | ThermaX',
  '/my-reports': 'My Reports | ThermaX',
  '/report/status': 'Submission Status | ThermaX',
  '/profile': 'My Profile | ThermaX',
  '/unauthorized': 'Access Denied | ThermaX',
  '/permission': 'Location Permission | ThermaX',
  '/permission/denied': 'Location Access Denied | ThermaX',
  // Admin titles carry the Admin qualifier so a tab is distinguishable
  // from the public page of the same name.
  '/admin': 'Admin Dashboard | ThermaX',
  '/admin/reports': 'Admin Reports | ThermaX',
  '/admin/users': 'Admin Users | ThermaX',
  '/admin/heatmap': 'Heatmap & Hotspots | ThermaX',
  '/admin/analytics': 'Admin Analytics | ThermaX',
  '/admin/insights': 'Area Insights | ThermaX',
};

export function getRouteTitle(pathname) {
  const path = String(pathname || '/').replace(/\/+$/, '') || '/';
  return ROUTE_TITLES[path] || 'Page Not Found | ThermaX';
}

// Single active-state rule for desktop and mobile navigation. A link is
// active on its own route and on nested routes below it, matched on a
// path-segment boundary so /report never lights up Reports and
// /my-reports lights up only My Reports.
export function isNavItemActive(pathname, href) {
  if (!pathname || !href) return false;
  if (pathname === href) return true;
  // Section roots match exactly only, otherwise /admin would also
  // light up on /admin/insights next to Area Insights.
  if (href === '/' || href === '/admin') return false;
  return pathname.startsWith(`${href}/`);
}
