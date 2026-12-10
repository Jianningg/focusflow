FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY frontend/focus-flow/package.json frontend/focus-flow/package.json
RUN npm ci --include=dev --no-audit --no-fund
COPY frontend/focus-flow frontend/focus-flow
RUN npm run build && npm prune --omit=dev --ignore-scripts --no-audit --no-fund

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production PORT=10000 UPLOAD_DIR=/tmp/focusflow/uploads WHISPER_ENABLED=0
WORKDIR /app
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node backend/package.json backend/package.json
COPY --chown=node:node backend/src backend/src
COPY --from=build --chown=node:node /app/frontend/focus-flow/dist frontend/focus-flow/dist
USER node
EXPOSE 10000
CMD ["node", "backend/src/server.js"]
