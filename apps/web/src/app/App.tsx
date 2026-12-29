import type { QueryClient } from '@tanstack/react-query';
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AuthProvider } from '../features/auth/AuthProvider';
import { GalleryPage } from '../features/gallery/GalleryPage';
import { ConfirmProvider } from '../shared/ui/Confirm';
import { ToastProvider } from '../shared/ui/Toast';
import { AppLayout } from './AppLayout';

/**
 * Korzeń aplikacji: dostawcy kontekstu (dane, komunikaty, potwierdzenia, logowanie) i trasy.
 * Strona jest dostępna pod `/` i `/angels`, bo tak serwuje ją backend.
 */
export function App({ client }: { client: QueryClient }) {
  return (
    <QueryClientProvider client={client}>
      <ToastProvider>
        <ConfirmProvider>
          <AuthProvider>
            <BrowserRouter>
              <Routes>
                <Route element={<AppLayout />}>
                  <Route index element={<GalleryPage />} />
                  <Route path="angels" element={<GalleryPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </ConfirmProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
