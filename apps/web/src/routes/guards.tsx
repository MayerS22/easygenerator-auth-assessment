import { Navigate, Outlet, useLocation, type Location } from 'react-router';
import { FullPageSpinner } from '../components/Spinner';
import { useAuth } from '../features/auth/useAuth';

/** Renders child routes only for signed-in users; otherwise redirects to /signin. */
export function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <FullPageSpinner />;
  if (status === 'anonymous') {
    return <Navigate to="/signin" replace state={{ from: location }} />;
  }
  return <Outlet />;
}

/** Sign-in/up pages: signed-in users are sent back to where they came from (or home). */
export function PublicOnlyRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <FullPageSpinner />;
  if (status === 'authenticated') {
    const from = (location.state as { from?: Location } | null)?.from?.pathname ?? '/';
    return <Navigate to={from} replace />;
  }
  return <Outlet />;
}
