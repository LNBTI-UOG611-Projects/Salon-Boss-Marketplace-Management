FROM node:22-bookworm-slim AS build

WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate

# Prisma needs datasource values present while generating its client. These are
# inert build-only placeholders; the runtime stage receives real values from Render.
ENV DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build \
    DIRECT_URL=postgresql://build:build@127.0.0.1:5432/build

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/api/prisma/schema.prisma apps/api/prisma/schema.prisma
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --frozen-lockfile

COPY apps/api apps/api
COPY packages/shared packages/shared
RUN pnpm --filter @bossone/shared build \
    && pnpm --filter @bossone/api prisma:generate \
    && pnpm --filter @bossone/api build

FROM node:22-bookworm-slim AS runtime

WORKDIR /app
ENV NODE_ENV=production
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate \
    && useradd --system --uid 1001 --create-home appuser

COPY --from=build --chown=appuser:appuser /app/package.json ./package.json
COPY --from=build --chown=appuser:appuser /app/pnpm-lock.yaml ./pnpm-lock.yaml
COPY --from=build --chown=appuser:appuser /app/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=build --chown=appuser:appuser /app/node_modules ./node_modules
COPY --from=build --chown=appuser:appuser /app/apps/api/package.json ./apps/api/package.json
COPY --from=build --chown=appuser:appuser /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=build --chown=appuser:appuser /app/apps/api/dist ./apps/api/dist
COPY --from=build --chown=appuser:appuser /app/apps/api/prisma/schema.prisma ./apps/api/prisma/schema.prisma
COPY --from=build --chown=appuser:appuser /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=build --chown=appuser:appuser /app/packages/shared/dist ./packages/shared/dist

USER appuser
EXPOSE 3001
CMD ["pnpm", "--filter", "@bossone/api", "start:prod"]
