# ---- Starbright Lighting & Sound — static site ----
FROM nginx:1.27-alpine

# site files
COPY index.html  /usr/share/nginx/html/index.html
COPY favicon.ico /usr/share/nginx/html/favicon.ico
COPY assets/     /usr/share/nginx/html/assets/

# tuned nginx site config
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null 2>&1 || exit 1
