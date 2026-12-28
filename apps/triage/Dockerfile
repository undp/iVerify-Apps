FROM node:24-alpine

ENV NODE_ENV=production
ENV PORT=3335

WORKDIR /app

RUN addgroup -g 1001 -S iverify && adduser -u 1001 -S iverify -G iverify

COPY ./dist/apps/triage/package*.json ./
RUN npm install --omit=dev \
  && npm install --omit=dev tslib@2.8.1 axios@1.20.0 \
  && npm cache clean --force

COPY ./dist/apps/triage ./

USER iverify

EXPOSE 3335

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- "http://localhost:${PORT}/api" > /dev/null || exit 1

CMD ["node", "main.js"]
