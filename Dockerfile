FROM node:22-alpine AS deps
WORKDIR /app
COPY server/package.json server/package.json
RUN npm install --omit=dev --no-audit --no-fund --prefix server

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps /app/server/node_modules ./server/node_modules
COPY package.json ./
COPY server ./server
COPY migrations ./migrations
COPY public ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:${PORT:-3000}/api/health || exit 1
CMD ["node", "server/index.js"]
