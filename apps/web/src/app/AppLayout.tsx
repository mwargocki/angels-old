import { Outlet } from 'react-router';
import { AuthBar } from '../features/auth/AuthBar';
import { SiteTitle } from '../features/effects/SiteTitle';
import { StarryBackground } from '../features/effects/StarryBackground';

/** Wspólny szkielet stron: żywe tło, nagłówek z paskiem logowania i tytułem, stopka. */
export function AppLayout() {
  return (
    <>
      <StarryBackground />
      <header className="site-header">
        <AuthBar />
        <SiteTitle />
      </header>
      <Outlet />
      <footer className="site-footer" />
    </>
  );
}
