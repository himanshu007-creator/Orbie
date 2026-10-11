# syntax=docker/dockerfile:1.7
# Small and fast: dependencies are cached by lockfile, only production files reach the final image, nothing runs as root.

# 1. All dependencies, cached until a package.json or the lockfile changes.
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY packages/server/package.json packages/server/
COPY packages/web/package.json packages/web/
COPY packages/bench/package.json packages/bench/
RUN --mount=type=cache,target=/root/.npm npm ci --ignore-scripts

# 2. Build the web app, the MCP views and the server.
FROM deps AS build
COPY tsconfig.base.json tsconfig.json ./
COPY packages packages
RUN npx tsc -b \
 && npm run build:views -w @receipts/web \
 && npm exec -w @receipts/web -- vite build

# 3. Production dependencies only (no tests, linters, bundlers or browsers).
FROM node:22-alpine AS prod
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY packages/server/package.json packages/server/
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --ignore-scripts --workspace @receipts/server --include-workspace-root=false

# 4. The image that ships: bare Alpine plus the node binary only (no npm, no yarn, no build tools).
FROM alpine:3.21
RUN apk add --no-cache libstdc++ \
 && addgroup -S app && adduser -S -G app app \
 && mkdir /data && chown app /data
COPY --from=prod /usr/local/bin/node /usr/local/bin/node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3001 SERVE_WEB=1 DEMO=1 \
    RECEIPTS_FILE=/data/ledger.jsonl HOME_FILE=/data/home.json
WORKDIR /app
COPY --from=prod /app/node_modules node_modules
COPY --from=build /app/packages/core/package.json packages/core/package.json
COPY --from=build /app/packages/core/dist packages/core/dist
COPY --from=build /app/packages/server/package.json packages/server/package.json
COPY --from=build /app/packages/server/dist packages/server/dist
COPY --from=build /app/packages/web/dist packages/web/dist
USER app
VOLUME /data
EXPOSE 3001
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:3001/api/status').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "packages/server/dist/main.js"]
