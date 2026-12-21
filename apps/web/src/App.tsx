import { createBrowserRouter, RouterProvider } from 'react-router';
import { AuthProvider } from './features/auth/AuthProvider';
import { routes } from './routes/routes';

const router = createBrowserRouter(routes);

export function App() {
  return (
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  );
}
