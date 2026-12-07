# Deployed by Dokploy on every push.
#
# Stage 1 builds the site (Vite) after lint and unit tests: if they fail, the
# image is not built and the running container stays up.
# Stage 2 is a small Node image that serves dist/ and the /api/contact endpoint.
#
# VITE_TURNSTILE_SITE_KEY is read by Vite at build time, so it must be a build
# argument. In Dokploy: Application -> Environment -> "Build-time Arguments"
# (Build Args), add VITE_TURNSTILE_SITE_KEY=<site key>. The runtime variables
# (SMTP_*, MAIL_*, TURNSTILE_SECRET) go in "Environment Settings".
#
# The Pandas datasets (public/datasets, ~155 MB) are not in the image: they are
# served from DATASETS_DIR, a volume mounted by Dokploy at /app/datasets
# (Advanced -> Volumes). See README.

FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ARG VITE_TURNSTILE_SITE_KEY=""
ENV VITE_TURNSTILE_SITE_KEY=$VITE_TURNSTILE_SITE_KEY
RUN npm run lint && npm test
# The PHP API and Apache files are not used by this image.
RUN npm run build && rm -rf dist/api dist/.htaccess dist/404.shtml

FROM node:22-alpine AS runtime
ENV NODE_ENV=production \
    PORT=3000 \
    DATASETS_DIR=/app/datasets
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server ./server
COPY shared ./shared
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/healthz || exit 1
CMD ["node", "server/index.js"]
