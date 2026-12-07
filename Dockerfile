# Deployed by Dokploy on every push.
#
# Stage 1 builds the site (Vite) after lint and unit tests: if they fail, the
# image is not built and the running container stays up.
# Stage 2 is a small Node image that serves dist/ and the /api/contact endpoint.
#
# VITE_TURNSTILE_SITE_KEY (public) comes from .env.production, copied by
# "COPY . .". The build arg of the same name is an optional override; when it
# is empty or missing, .env.production wins. The build fails if dist/ does not
# contain the key (scripts/check-turnstile-key.mjs). The runtime variables
# (SMTP_*, MAIL_*, TURNSTILE_SECRET) go in Dokploy's "Environment Settings".
#
# The Pandas datasets (public/datasets, ~155 MB) are not in the image: they are
# served from DATASETS_DIR, a volume mounted by Dokploy at /app/datasets
# (Advanced -> Volumes). See README.

FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run lint && npm test
# Optional override. No ENV here: an empty variable would take precedence over
# .env.production in Vite and build the site without the key.
ARG VITE_TURNSTILE_SITE_KEY=""
# The PHP API and Apache files are not used by this image.
RUN if [ -z "$VITE_TURNSTILE_SITE_KEY" ]; then unset VITE_TURNSTILE_SITE_KEY; fi \
    && npm run build && rm -rf dist/api dist/.htaccess dist/404.shtml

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
