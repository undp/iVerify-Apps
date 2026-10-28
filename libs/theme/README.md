# theme

The iVerify Backoffice theme (`src/theme.css`), taken from the Figma design: the colours of the Branding frame, type sizes,
status colours and shadows, as Tailwind theme variables.

One file, two readers, so nothing is declared twice:

- the web app imports it in `apps/backoffice-web/src/index.css`;
- the back office reads it as text (`@iverify/theme/theme.css`) to colour its emails (`email-theme.ts`).

Change a colour here and the screens and the emails both follow.
