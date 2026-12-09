FROM node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS development
RUN apt-get update && apt-get upgrade -y --no-install-recommends && rm -rf /var/lib/apt/lists/*
ENV LANG=C.UTF-8 LC_ALL=C.UTF-8 LANGUAGE=C
WORKDIR /app
COPY --chown=node:node package*.json ./
RUN npm ci && sha256sum package-lock.json > node_modules/.sweety-lock.sha256 && chown -R node:node /app
COPY --chown=node:node . .
USER node
EXPOSE 5173
ENTRYPOINT ["sh", "/app/docker-entrypoint.sh"]
CMD ["npm", "run", "dev"]

FROM development AS production-build
RUN npm run build
