import type { ComponentType } from 'react';
import { Spinner } from './components/spinner';
import { Navigate, type RouteObject } from 'react-router';
import { RequireAuth } from './auth/require-auth';
import { devRoutes } from './dev-routes';
import { AppShell } from './layout/app-shell';
import { ChangePasswordPage } from './pages/change-password-page';
import { InvitePage } from './pages/invite-page';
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

const step = (
  path: string,
  name: string,
  load: () => Promise<Record<string, unknown>>,
) => ({
  path,
  ...screen(load, name),
});

export const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  // The one-time link in the email that invites a new user, or after a password reset: open to anyone who has it
  { path: '/invite/:token', element: <InvitePage /> },
  ...devRoutes,
  {
    // Shown while the first screen of a page load is being fetched, instead of the router's console warning
    HydrateFallback: () => <Spinner className="m-8 size-8" />,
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
            {
              path: '/stories/:storyId',
              ...screen(
                () => import('./features/story-workspace/story-layout'),
                'StoryLayout',
              ),
              children: [
                {
                  index: true,
                  ...screen(
                    () => import('./features/story-workspace/story-home'),
                    'StoryHome',
                  ),
                },
                step(
                  'research',
                  'ResearchStep',
                  () => import('./features/story-workspace/research-step'),
                ),
                step(
                  'writing',
                  'WritingStep',
                  () => import('./features/story-workspace/writing-step'),
                ),
                step(
                  'review',
                  'ReviewStep',
                  () => import('./features/story-workspace/review-step'),
                ),
                // The page after publishing used to have an address of its own
                {
                  path: 'published',
                  element: <Navigate to="../approval" replace />,
                },
                step(
                  'approval',
                  'ApprovalStep',
                  () => import('./features/story-workspace/approval-step'),
                ),
              ],
            },
          ]),
          only('user.manage', [
            {
              path: '/settings/users',
              ...screen(
                () => import('./features/users/users-page'),
                'UsersPage',
              ),
            },
          ]),
          only('role.manage', [
            {
              path: '/settings/roles',
              ...screen(
                () => import('./features/users/roles-page'),
                'RolesPage',
              ),
            },
            {
              path: '/settings/permissions',
              ...screen(
                () => import('./features/users/permissions-page'),
                'PermissionsPage',
              ),
            },
          ]),
          only('config.manage', [
            {
              path: '/settings/configurations',
              ...screen(
                () => import('./features/configurations/configurations-page'),
                'ConfigurationsPage',
              ),
            },
          ]),
          { path: '*', element: <PlaceholderPage title="pages.notFound" /> },
        ],
      },
    ],
  },
];
