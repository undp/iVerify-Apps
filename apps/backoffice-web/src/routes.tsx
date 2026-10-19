import type { RouteObject } from 'react-router';
import { RequireAuth } from './auth/require-auth';
import { devRoutes } from './dev-routes';
import { AppShell } from './layout/app-shell';
import { LoginPage } from './pages/login-page';
import { PlaceholderPage } from './pages/placeholder-page';

/** A screen that is designed and not built yet. */
const soon = (path: string, title: string): RouteObject => ({
  path,
  element: <PlaceholderPage title={title} />,
});

/** Screens only for people who hold a permission; anyone else is sent to the start page. */
const only = (permission: string, children: RouteObject[]): RouteObject => ({
  element: <RequireAuth permission={permission} />,
  children,
});

export const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  ...devRoutes,
  {
    element: <RequireAuth />,
    children: [
      // A temporary password has to be replaced before anything else; no navigation is shown meanwhile
      soon('/change-password', 'pages.changePassword'),
      {
        element: <AppShell />,
        children: [
          soon('/', 'nav.dashboard'),
          soon('/profile', 'pages.profile'),
          only('intake.view', [
            soon('/intake', 'nav.intake'),
            soon('/trash/intakes', 'nav.rejectedIntakes'),
          ]),
          only('story.view', [
            soon('/stories', 'nav.stories'),
            soon('/trash/stories', 'nav.archivedStories'),
          ]),
          only('user.manage', [soon('/settings/users', 'nav.users')]),
          only('role.manage', [
            soon('/settings/roles', 'nav.roles'),
            soon('/settings/permissions', 'nav.permissions'),
          ]),
          only('config.manage', [
            soon('/settings/configurations', 'nav.configurations'),
          ]),
          soon('*', 'pages.notFound'),
        ],
      },
    ],
  },
];
