import { Navigate, type RouteObject } from 'react-router';
import { HomePage } from '../pages/HomePage';
import { SignInPage } from '../pages/SignInPage';
import { SignUpPage } from '../pages/SignUpPage';
import { ProtectedRoute, PublicOnlyRoute } from './guards';

export const routes: RouteObject[] = [
  {
    element: <ProtectedRoute />,
    children: [{ path: '/', element: <HomePage /> }],
  },
  {
    element: <PublicOnlyRoute />,
    children: [
      { path: '/signin', element: <SignInPage /> },
      { path: '/signup', element: <SignUpPage /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
];
