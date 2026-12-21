import { useState } from 'react';
import { Button } from '../components/Button';
import { Logo } from '../components/Logo';
import { useAuth } from '../features/auth/useAuth';

export function HomePage() {
  const { user, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    await signOut().catch(() => undefined);
  };

  const initials = (user?.name ?? '?')
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-dvh">
      <title>Home · Authly</title>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5">
          <Logo />
          <div className="flex items-center gap-4">
            <div className="hidden items-center gap-2.5 sm:flex">
              <span
                aria-hidden="true"
                className="grid size-8 place-items-center rounded-full bg-brand-100 text-xs font-semibold text-brand-800"
              >
                {initials}
              </span>
              <span className="text-sm font-medium text-slate-700">{user?.name}</span>
            </div>
            <Button
              variant="secondary"
              onClick={handleSignOut}
              loading={signingOut}
              className="h-9"
            >
              Log out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-16 sm:py-24">
        <p className="text-sm font-semibold text-brand-700">Hi {user?.name} 👋</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight text-balance text-slate-900 sm:text-5xl">
          Welcome to the application.
        </h1>
        <p className="mt-4 max-w-xl text-slate-600">
          You are signed in as <span className="font-medium text-slate-900">{user?.email}</span>.
          Your session is kept in secure, httpOnly cookies and refreshed automatically.
        </p>
      </main>
    </div>
  );
}
