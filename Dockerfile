# syntax=docker/dockerfile:1

# ---- build ----
FROM node:24-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
COPY packages/engine/package.json packages/engine/
COPY apps/web/package.json apps/web/
RUN npm ci
COPY . .
RUN npm run build

# ---- runtime ----
# adapter-node bundles every dependency into build/, so no node_modules are needed here.
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    BODY_SIZE_LIMIT=4M
COPY --from=build /src/apps/web/build ./build
COPY docker/server.js docker/reset-password.js ./
RUN echo '{"type":"module"}' > package.json
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null || exit 1
# server.js wraps the SvelteKit handler with cache headers, so installed apps pick up updates.
CMD ["node", "server.js"]
