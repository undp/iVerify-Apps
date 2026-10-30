import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router';
import { ErrorBoundary } from '../components/error-boundary';
import { useMediaQuery } from '../hooks/use-media-query';
import { Header } from './header';
import { NavDrawer } from './nav-drawer';
import { SidebarRail } from './nav-rail';
import { Sidebar } from './sidebar';

const STORED = 'iverify.navigation';

/** What the person chose last time: the navigation folded to icons (true) or open (false); nothing if they never did. */
const remembered = (): boolean | undefined => {
  try {
    const value = localStorage.getItem(STORED);
    return value === 'rail' ? true : value === 'full' ? false : undefined;
  } catch {
    return undefined;
  }
};

/** The frame of every signed-in screen: the top bar, the side navigation and the page itself. */
export function AppShell() {
  const { t } = useTranslation();
  // Phones get a drawer behind a handle. From a tablet up the sidebar is open, or folded to icons: by itself on a narrow
  // window, and as the person chose after that.
  const phone = useMediaQuery('(max-width: 767px)');
  const wide = useMediaQuery('(min-width: 1024px)', true);
  const [chosen, setChosen] = useState(remembered);
  const rail = chosen ?? !wide;
  const fold = (folded: boolean) => {
    setChosen(folded);
    try {
      localStorage.setItem(STORED, folded ? 'rail' : 'full');
    } catch {
      /* not remembered, but still folded */
    }
  };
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
        {phone ? (
          <NavDrawer />
        ) : rail ? (
          <SidebarRail onExpand={() => fold(false)} />
        ) : (
          <Sidebar onCollapse={() => fold(true)} />
        )}
        <main id="content" className="min-w-0 flex-1 p-4 sm:p-6 lg:p-10">
          <ErrorBoundary>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
