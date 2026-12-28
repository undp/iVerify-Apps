# Build the app first, then build the image from the repository root:
#   npx nx build backoffice --configuration=production
#   docker build -f apps/backoffice/Dockerfile -t backoffice .
#
# The built app comes with its own package.json and package-lock.json listing exactly the packages it
# needs, at the versions pinned in the repository lockfile. See apps/backoffice/package.json for the few
# that are loaded at run time and so have to be listed by hand.
FROM node:24-alpine

ENV NODE_ENV=production \
    PORT=3336

WORKDIR /app

RUN addgroup -g 1001 -S iverify && adduser -u 1001 -S iverify -G iverify

# Packages first, so rebuilding after a code change reuses this layer
COPY ./dist/apps/backoffice/package.json ./dist/apps/backoffice/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

COPY ./dist/apps/backoffice/main.js ./

# The app only reads its files, so it runs as a user that cannot change them
USER iverify

EXPOSE 3336

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD wget -qO- "http://localhost:${PORT}/health" > /dev/null || exit 1

# Not through a shell, so the app receives the stop signal and can shut down cleanly
CMD ["node", "main.js"]
