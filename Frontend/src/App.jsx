import { useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import AppLayout from './components/layout/AppLayout';
import AdminLayout from './components/admin/AdminLayout';
import ProtectedRoute from './components/auth/ProtectedRoute';
import { getRouteTitle } from './utils/routeTitles';

// Pages
import LandingPage from './Pages/Landing/LandingPage';
import AuthPage from './Pages/Auth/AuthPage';
import SaaS from './Pages/Dashboard/SaaS';
import HeatReportPage from './Pages/HeatReport/HeatReportPage';
import MyReportsPage from './Pages/Reports/MyReportsPage';
import ReportsPage from './Pages/Reports/ReportsPage';
import ProfilePage from './Pages/Profile/ProfilePage';
import PermissionDeniedPage from './Pages/Permission/PermissionDeniedPage';
import PermissionPage from './Pages/Permission/PermissionPage';
import UnauthorizedPage from './Pages/Permission/UnauthorizedPage';
import SubmissionStatusPage from './Pages/HeatReport/SubmissionStatusPage';
import NotFoundPage from './Pages/NotFoundPage';

// Admin Pages
import AdminDashboard from './Pages/Admin/AdminDashboard';
import UserManagement from './Pages/Admin/UserManagement';
import ReportManagement from './Pages/Admin/ReportManagement';
import HeatmapControl from './Pages/Admin/HeatmapControl';
import Analytics from './Pages/Admin/Analytics';
import AreaInsights from './Pages/Admin/AreaInsights';

// Admin Routes Wrapper - Uses AdminLayout
function AdminRoutes() {
  return (
    <ProtectedRoute adminOnly={true}>
      <AdminLayout>
        <Routes>
          <Route index element={<AdminDashboard />} />
          <Route path="users" element={<UserManagement />} />
          <Route path="reports" element={<ReportManagement />} />
          <Route path="heatmap" element={<HeatmapControl />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="insights" element={<AreaInsights />} />
          <Route path="*" element={<NotFoundPage />} />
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
                    <ProtectedRoute>
                      <SaaS />
                    </ProtectedRoute>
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
                      <ReportsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/report"
                  element={
                    <ProtectedRoute>
                      <HeatReportPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/my-reports"
                  element={
                    <ProtectedRoute>
                      <MyReportsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/report/status"
                  element={
                    <ProtectedRoute>
                      <SubmissionStatusPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/profile"
                  element={
                    <ProtectedRoute>
                      <ProfilePage />
                    </ProtectedRoute>
                  }
                />

                {/* Unauthorized/Permission Pages */}
                <Route path="/unauthorized" element={<UnauthorizedPage />} />
                <Route path="/permission" element={<PermissionPage />} />
                <Route
                  path="/permission/denied"
                  element={<PermissionDeniedPage />}
                />

                {/* Unknown URLs get an honest 404, not a silent redirect */}
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </AppLayout>
          }
        />
      </Routes>
    </AuthProvider>
  );
}

export default App;
