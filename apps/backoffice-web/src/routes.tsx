import type { ComponentType } from 'react';
import type { RouteObject } from 'react-router';
import { RequireAuth } from './auth/require-auth';
import { devRoutes } from './dev-routes';
import { AppShell } from './layout/app-shell';
import { ChangePasswordPage } from './pages/change-password-page';
import { LoginPage } from './pages/login-page';
import { PlaceholderPage } from './pages/placeholder-page';
import { ProfilePage } from './pages/profile-page';

/**
 * A screen loaded only when it is first visited, so the first load stays small. `load` imports the module and `name`
 * is the screen it exports.
 */
const screen = (
  load: () => Promise<Record<string, unknown>>,
  name: string,
): Pick<RouteObject, 'lazy'> => ({
  lazy: async () => ({ Component: (await load())[name] as ComponentType }),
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
      { path: '/change-password', element: <ChangePasswordPage /> },
      {
        element: <AppShell />,
        children: [
          {
            path: '/',
            ...screen(
              () => import('./features/dashboard/dashboard-page'),
              'DashboardPage',
            ),
          },
          { path: '/profile', element: <ProfilePage /> },
          only('intake.view', [
            {
              path: '/intake',
              ...screen(
                () => import('./features/intake/intake-page'),
                'IntakePage',
              ),
            },
            {
              path: '/trash/intakes',
              ...screen(
                () => import('./features/intake/rejected-intakes-page'),
                'RejectedIntakesPage',
              ),
            },
          ]),
          only('story.view', [
            {
              path: '/stories',
              ...screen(
                () => import('./features/stories/stories-page'),
                'StoriesPage',
              ),
            },
            {
              path: '/trash/stories',
              ...screen(
                () => import('./features/stories/archived-stories-page'),
                'ArchivedStoriesPage',
              ),
            },
          ]),
          only('user.manage', [
            {
              path: '/settings/users',
              element: <PlaceholderPage title="nav.users" />,
            },
          ]),
          only('role.manage', [
            {
              path: '/settings/roles',
              element: <PlaceholderPage title="nav.roles" />,
            },
            {
              path: '/settings/permissions',
              element: <PlaceholderPage title="nav.permissions" />,
            },
          ]),
          only('config.manage', [
            {
              path: '/settings/configurations',
              element: <PlaceholderPage title="nav.configurations" />,
            },
          ]),
          { path: '*', element: <PlaceholderPage title="pages.notFound" /> },
        ],
      },
    ],
  },
];
