# syntax=docker/dockerfile:1
#
# Jeden kontener: Fastify serwuje API i zbudowany frontend (jeden origin, jak lokalnie).
# Dane (baza SQLite i zdjęcia) leżą w wolumenie /data.

ARG NODE_VERSION=24

# ---- budowanie ----
FROM node:${NODE_VERSION}-bookworm-slim AS build
WORKDIR /app
RUN npm install --global pnpm@10.28.1

# Najpierw same manifesty: warstwa z zależnościami jest cache'owana, dopóki się nie zmienią.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile

COPY tsconfig.base.json ./
COPY packages packages
COPY apps apps
RUN pnpm build

# Tylko zależności produkcyjne API (z natywnym better-sqlite3 zbudowanym w tym samym środowisku).
RUN pnpm --filter @angels/api deploy --legacy --prod /out/api

# ---- uruchomienie ----
FROM node:${NODE_VERSION}-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    DATA_DIR=/data \
    WEB_DIST_DIR=/app/web \
    MIGRATIONS_DIR=/app/drizzle

COPY --from=build /out/api/node_modules ./node_modules
COPY --from=build /app/apps/api/dist ./dist
COPY --from=build /app/apps/api/drizzle ./drizzle
COPY --from=build /app/apps/web/dist ./web

RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/session').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/server.js"]
