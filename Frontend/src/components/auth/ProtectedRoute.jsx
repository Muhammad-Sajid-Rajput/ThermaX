import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { safeRedirectPath } from '../../utils/safeRedirect';

function ProtectedRoute({
  children,
  adminOnly = false,
  allowedRoles = null,
  redirectTo = '/login',
  unauthorizedTo = '/unauthorized',
}) {
  const { isAuthenticated, user, isLoading } = useAuth();
  const location = useLocation();
  // Show spinner while checking authentication state
  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-700"></div>
      </div>
    );
  }
  // Not authenticated: redirect to login with the return URL and a plain
  // notice, so the sign-in page can say why the user landed there.
  if (!isAuthenticated) {
    return (
      <Navigate
        to={safeRedirectPath(redirectTo, '/login')}
        state={{
          from: location.pathname,
          message: 'Please sign in to continue to that page.',
        }}
        replace
      />
    );
  }
  // Determine the effective allowed-role list:
  // - allowedRoles array takes precedence if provided
  // - fall back to adminOnly flag (treats ADMIN as sole allowed role)
  const effectiveRoles = allowedRoles ?? (adminOnly ? ['ADMIN'] : null);
  const currentRole = String(user?.role || '').toUpperCase();
  // If a role restriction exists, enforce it (case-insensitive)
  if (
    effectiveRoles &&
    !effectiveRoles.map((r) => String(r).toUpperCase()).includes(currentRole)
  ) {
    return <Navigate to={safeRedirectPath(unauthorizedTo, '/unauthorized')} replace />;
  }
  // All checks passed, render the protected content
  return children;
}
export default ProtectedRoute;
