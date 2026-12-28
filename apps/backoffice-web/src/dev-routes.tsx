import type { RouteObject } from 'react-router';

/**
 * The kit's playground, which needs no sign-in. Only in development: in a production build this is an empty list and
 * the page is not bundled.
 */
export const devRoutes: RouteObject[] = import.meta.env.DEV
  ? [
      {
        path: '/dev/components',
        lazy: async () => ({
          Component: (await import('./pages/components-page')).default,
        }),
      },
    ]
  : [];
