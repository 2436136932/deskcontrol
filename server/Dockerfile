# DeskControl server image. Build context is the server/ directory.
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json pnpm-lock.yaml .npmrc ./
RUN npm install -g pnpm@9.15.6 \
    && pnpm install --frozen-lockfile --ignore-scripts
COPY tsconfig.json tsconfig.prod.json ./
COPY src ./src
COPY src/secret/secret.deploy.ts ./src/secret/secret.ts
RUN pnpm exec tsc -P ./tsconfig.prod.json >/tmp/tsc.log 2>&1 || true \
    && test -f dist/index.js \
    && pnpm prune --prod --ignore-scripts

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NODE_APP_RELEASE_PROJECT_NAME=deskcontrol-server \
    NODE_APP_RELEASE_PROJECT_ENV=prod \
    NODE_APP_RELEASE_PROJECT_PORT=4300 \
    DC_BIND_HOST=0.0.0.0
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY reset-admin.js ./reset-admin.js
EXPOSE 4300
CMD ["node", "./dist/index.js"]
