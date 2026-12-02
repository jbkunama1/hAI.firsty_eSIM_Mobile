# syntax=docker/dockerfile:1.7

# --- Stage 1: Build Frontend SPA ---
FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then \
      npm ci --legacy-peer-deps --no-audit --no-fund || npm install --legacy-peer-deps --no-audit --no-fund; \
    else \
      npm install --legacy-peer-deps --no-audit --no-fund; \
    fi

COPY index.html metadata.json tsconfig.json vite.config.ts server.ts ./
COPY src ./src

RUN npm run build

# --- Stage 2: Production All-in-One Container (Frontend + Express + Firsty + Telegram + MCP) ---
FROM node:22-alpine AS runtime

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8111
ENV SHOP_PORT=8112
ENV SQLITE_DB_PATH=/app/data/highfish.sqlite

COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then \
      npm ci --omit=dev --legacy-peer-deps --no-audit --no-fund || npm install --omit=dev --legacy-peer-deps --no-audit --no-fund; \
    else \
      npm install --omit=dev --legacy-peer-deps --no-audit --no-fund; \
    fi

COPY --from=builder /app/dist ./dist
COPY server.ts ./server.ts
COPY src/server ./src/server
COPY src/types ./src/types
COPY src/assets/images ./src/assets/images

RUN mkdir -p /app/data && chown -R node:node /app
USER node

VOLUME ["/app/data"]
EXPOSE 8111 8112

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8111) + '/healthz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.ts"]
