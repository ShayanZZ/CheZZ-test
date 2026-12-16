# syntax=docker/dockerfile:1
# Build context: the repository root.  docker build -f deploy/Dockerfile -t chezz-web .
FROM node:26-alpine AS build
WORKDIR /repo
# Corepack is no longer bundled with Node, so install the pinned pnpm directly.
RUN npm install --global pnpm@12.26.0
COPY pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm fetch
COPY . .
RUN pnpm install --offline --frozen-lockfile
RUN pnpm build

FROM nginx:stable-alpine AS runtime
COPY deploy/nginx/nginx.conf /etc/nginx/conf.d/default.conf
COPY deploy/nginx/headers.conf /etc/nginx/snippets/chezz-headers.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
