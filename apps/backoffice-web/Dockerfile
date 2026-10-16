# Built from the repository root after `npx nx build backoffice-web`
FROM nginxinc/nginx-unprivileged:stable-alpine

COPY apps/backoffice-web/nginx.conf /etc/nginx/conf.d/default.conf
COPY dist/apps/backoffice-web /usr/share/nginx/html

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -qO- http://localhost:8080/ > /dev/null || exit 1
