# Build from the repo root:  docker build -f apps/api/Dockerfile .
FROM node:24-alpine AS deps
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN npm ci --workspace @wedding/api --include-workspace-root

FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN npm run build --workspace @wedding/api

# tsup bundles what production needs into dist/, so the runtime image has no node_modules.
FROM node:24-alpine AS runtime
ENV NODE_ENV=production \
    MIGRATIONS_DIR=/app/migrations \
    DATA_DIR=/data
WORKDIR /app
COPY --from=build /repo/apps/api/dist ./dist
COPY supabase/migrations ./migrations
# Uploaded photos live here. Mount a volume.
RUN mkdir /data && chown node:node /data
VOLUME /data
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/api/health || exit 1
CMD ["node", "--enable-source-maps", "dist/index.cjs"]
