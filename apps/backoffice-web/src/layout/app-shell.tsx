import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router';
import { ErrorBoundary } from '../components/error-boundary';
import { Header } from './header';
import { Sidebar } from './sidebar';

/** The frame of every signed-in screen: the top bar, the side navigation and the page itself. */
export function AppShell() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:text-primary focus:shadow-float-sm"
      >
        {t('common.skipToContent')}
      </a>
      <Header />
      <div className="flex flex-1">
        <Sidebar />
        <main id="content" className="min-w-0 flex-1 p-10">
          <ErrorBoundary>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
