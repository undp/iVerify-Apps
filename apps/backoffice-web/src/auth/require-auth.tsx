import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from './auth-context';

/**
 * Everything inside needs a signed-in person. Anyone else is sent to the sign-in screen, which sends them back
 * to where they were going. A person whose password is temporary can only change it, so that is where they go.
 * With `permission`, someone who lacks it is sent to the start page.
 */
export function RequireAuth({ permission }: { permission?: string }) {
  const { status, user, can } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <div role="status" aria-busy="true" className="min-h-screen" />;
  }
  if (status === 'signedOut' || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  if (user.mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />;
  }
  if (permission && !can(permission)) {
    return <Navigate to="/" replace />;
  }
  return <Outlet />;
}
