FROM node:24-alpine
WORKDIR /app
COPY ./dist/apps/triage .
COPY ./ssl .
ENV PORT=3335
EXPOSE 3335
RUN npm install --omit=dev
# Only what the build does not list. The NestJS packages are already there at the versions the app was built with:
# installing them again could move one of them ahead of the others, and the app then fails to start.
RUN npm install tslib@^2.8.1 axios@^1.20.0
CMD node ./main.js
