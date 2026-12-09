FROM node:24.11.1-bookworm-slim AS development
WORKDIR /app
COPY --chown=node:node package*.json ./
RUN npm ci && chown -R node:node /app
COPY --chown=node:node . .
USER node
EXPOSE 5173
CMD ["sh", "-c", "npm ci --no-audit --no-fund && exec npm run dev"]

FROM development AS production-build
RUN npm run build
