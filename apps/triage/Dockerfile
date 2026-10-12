FROM node:24-alpine
WORKDIR /app
COPY ./dist/apps/triage .
COPY ./ssl .
ENV PORT=3335
EXPOSE 3335
RUN npm install --omit=dev
RUN npm install tslib@^2.8.1 axios@^1.20.0 reflect-metadata@^0.2.2 rxjs@^7.8.2 @nestjs/platform-express@^12.1.2
CMD node ./main.js
