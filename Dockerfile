FROM node:22-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm install -g pnpm@12.31.0

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY . .
RUN pnpm build

# Migratsiya, namuna ma'lumot va fon ishlari uchun (töliq bog'liqliklar bilan)
FROM deps AS tools
COPY . .
USER node

FROM node:22-alpine AS web
WORKDIR /app
ENV NODE_ENV=production PORT=3100 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
RUN mkdir -p /data/storage && chown node:node /data/storage
USER node
EXPOSE 3100
CMD ["node", "server.js"]
