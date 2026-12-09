FROM node:24.11.1-bookworm-slim
ENV NODE_ENV=development
WORKDIR /app
COPY --chown=node:node package*.json ./
RUN npm ci && chown -R node:node /app
COPY --chown=node:node . .
USER node
EXPOSE 5000
CMD ["sh", "-c", "npm ci --no-audit --no-fund && npm run migrate && exec npm run dev"]
