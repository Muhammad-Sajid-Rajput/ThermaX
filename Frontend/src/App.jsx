import { Suspense, lazy, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import AppLayout from './components/layout/AppLayout';
import AdminLayout from './components/admin/AdminLayout';
import ProtectedRoute from './components/auth/ProtectedRoute';
import { getRouteTitle } from './utils/routeTitles';

// Entry pages stay in the main bundle. Everything else, admin and the
// map-heavy pages included, loads on demand so landing visitors do not
// download admin, charts, and maps. ProtectedRoute renders its children
// only after its checks pass, so a lazy page chunk is not fetched for
// signed-out or non-admin visitors.
import LandingPage from './Pages/Landing/LandingPage';
import AuthPage from './Pages/Auth/AuthPage';

const SaaS = lazy(() => import('./Pages/Dashboard/SaaS'));
const HeatReportPage = lazy(() => import('./Pages/HeatReport/HeatReportPage'));
const MyReportsPage = lazy(() => import('./Pages/Reports/MyReportsPage'));
const ReportsPage = lazy(() => import('./Pages/Reports/ReportsPage'));
const ProfilePage = lazy(() => import('./Pages/Profile/ProfilePage'));
const PermissionDeniedPage = lazy(
  () => import('./Pages/Permission/PermissionDeniedPage')
);
const PermissionPage = lazy(() => import('./Pages/Permission/PermissionPage'));
const UnauthorizedPage = lazy(
  () => import('./Pages/Permission/UnauthorizedPage')
);
const SubmissionStatusPage = lazy(
  () => import('./Pages/HeatReport/SubmissionStatusPage')
);
const NotFoundPage = lazy(() => import('./Pages/NotFoundPage'));

// Admin Pages
const AdminDashboard = lazy(() => import('./Pages/Admin/AdminDashboard'));
const UserManagement = lazy(() => import('./Pages/Admin/UserManagement'));
const ReportManagement = lazy(() => import('./Pages/Admin/ReportManagement'));
const HeatmapControl = lazy(() => import('./Pages/Admin/HeatmapControl'));
const Analytics = lazy(() => import('./Pages/Admin/Analytics'));
const AreaInsights = lazy(() => import('./Pages/Admin/AreaInsights'));

// Honest loading state while a route chunk downloads.
function RouteLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[50vh] flex-col items-center justify-center gap-3"
    >
      <div
        aria-hidden="true"
        className="h-10 w-10 animate-spin rounded-full border-b-2 border-green-700"
      />
      <p className="text-sm text-slate-600">Loading page...</p>
    </div>
  );
}

const lazyRoute = (element) => (
  <Suspense fallback={<RouteLoading />}>{element}</Suspense>
);

// Admin Routes Wrapper - Uses AdminLayout
function AdminRoutes() {
  return (
    <ProtectedRoute adminOnly={true}>
      <AdminLayout>
        <Routes>
          <Route index element={lazyRoute(<AdminDashboard />)} />
          <Route path="users" element={lazyRoute(<UserManagement />)} />
          <Route path="reports" element={lazyRoute(<ReportManagement />)} />
          <Route path="heatmap" element={lazyRoute(<HeatmapControl />)} />
          <Route path="analytics" element={lazyRoute(<Analytics />)} />
          <Route path="insights" element={lazyRoute(<AreaInsights />)} />
          <Route path="*" element={lazyRoute(<NotFoundPage />)} />
        </Routes>
      </AdminLayout>
    </ProtectedRoute>
  );
}

// Per-route document title, and window scroll back to the top on route
// change. Layouts with their own scroll container reset that separately.
// AreaInsights swaps document.title only while printing and restores the
// title it found, so the print file name behaviour is preserved.
function RouteEffects() {
  const location = useLocation();
  useEffect(() => {
    document.title = getRouteTitle(location.pathname);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [location.pathname]);
  return null;
}

function App() {
  return (
    <AuthProvider>
      <RouteEffects />
      <Routes>
        {/* Admin Routes - Use AdminLayout */}
        <Route path="/admin/*" element={<AdminRoutes />} />

        {/* All Other Routes - Use AppLayout */}
        <Route
          path="/*"
          element={
            <AppLayout>
              <Routes>
                {/* Public Routes */}
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<AuthPage />} />
                <Route path="/signup" element={<AuthPage />} />

                {/* Protected Routes - Authentication Required */}
                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute>{lazyRoute(<SaaS />)}</ProtectedRoute>
                  }
                />
                <Route
                  path="/insight"
                  element={
                    <ProtectedRoute>
                      <Navigate to="/dashboard" replace />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/reports"
                  element={
                    <ProtectedRoute>
                      {lazyRoute(<ReportsPage />)}
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/report"
                  element={
                    <ProtectedRoute>
                      {lazyRoute(<HeatReportPage />)}
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/my-reports"
                  element={
                    <ProtectedRoute>
                      {lazyRoute(<MyReportsPage />)}
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/report/status"
                  element={
                    <ProtectedRoute>
                      {lazyRoute(<SubmissionStatusPage />)}
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/profile"
                  element={
                    <ProtectedRoute>
                      {lazyRoute(<ProfilePage />)}
                    </ProtectedRoute>
                  }
                />

                {/* Unauthorized/Permission Pages */}
                <Route
                  path="/unauthorized"
                  element={lazyRoute(<UnauthorizedPage />)}
                />
                <Route
                  path="/permission"
                  element={lazyRoute(<PermissionPage />)}
                />
                <Route
                  path="/permission/denied"
                  element={lazyRoute(<PermissionDeniedPage />)}
                />

                {/* Unknown URLs get an honest 404, not a silent redirect */}
                <Route path="*" element={lazyRoute(<NotFoundPage />)} />
              </Routes>
            </AppLayout>
          }
        />
      </Routes>
    </AuthProvider>
  );
}

export default App;
