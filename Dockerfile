# Builds the interface, then ships only what the server needs at runtime (it has no npm dependencies).
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3333 \
    TZ=America/Sao_Paulo \
    DB_FILE=/app/data/vt-task.db
COPY package.json ./
COPY server server
COPY shared shared
COPY scripts/backup.js scripts/backup.js
COPY --from=build /app/web/dist web/dist
RUN mkdir data && chown node:node data
USER node
VOLUME /app/data
EXPOSE 3333
CMD ["node", "--disable-warning=ExperimentalWarning", "server/index.js"]
