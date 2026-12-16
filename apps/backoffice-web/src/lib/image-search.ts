/**
 * The tools that look for where else an image is. An image on the web is given to them by its address; a private one the
 * person downloads and uploads on the tool's own page, so nothing private is sent anywhere by this app.
 */
export const SEARCH_TOOLS = [
  {
    name: 'Google Lens',
    byAddress: 'https://lens.google.com/uploadbyurl?url=',
    upload: 'https://lens.google.com/',
  },
  {
    name: 'TinEye',
    byAddress: 'https://tineye.com/search?url=',
    upload: 'https://tineye.com/',
  },
] as const;

export type SearchTool = (typeof SEARCH_TOOLS)[number];
