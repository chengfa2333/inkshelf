FROM node:22-alpine

ARG APP_VERSION=2.18.2
ARG APP_REVISION=local

ENV NODE_ENV=production \
    PORT=14777 \
    COMICS_DIR=/comics \
    DATA_DIR=/data \
    HOME=/tmp \
    APP_VERSION=${APP_VERSION} \
    APP_REVISION=${APP_REVISION}

LABEL org.opencontainers.image.title="InkShelf" \
      org.opencontainers.image.source="https://github.com/chengfa2333/inkshelf" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${APP_REVISION}"

WORKDIR /app

COPY --chown=node:node package.json server.js ./
COPY --chown=node:node src ./src
COPY --chown=node:node public ./public

RUN mkdir -p /comics /data && chown -R node:node /app /data

USER node
EXPOSE 14777

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:14777/api/health || exit 1

CMD ["node", "server.js"]
