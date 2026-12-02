FROM node:22-bookworm-slim AS build

WORKDIR /app

ARG VITE_LEGACY_APP_URL=http://student-study-ai-agent.home.arpa
ENV VITE_LEGACY_APP_URL=${VITE_LEGACY_APP_URL}

RUN npm install --global pnpm@11.25.0

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm build

FROM nginxinc/nginx-unprivileged:stable-alpine

ARG DEPLOY_ENV=production
COPY deploy/nginx.${DEPLOY_ENV}.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/build/ /usr/share/nginx/html/

EXPOSE 8080
