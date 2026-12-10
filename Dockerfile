# The bot's image. Both base images are pinned to a version and its digest, so two builds of one commit are the same
# image. The Bun version matches .bun-version.
#
# The SDK comes from GitHub Packages, which wants a token for every install. It is handed in as a build secret:
#   docker build --secret id=packages_token,env=GITHUB_PACKAGES_TOKEN -t joysticktv-bot-<slug> .
# The secret is only visible to the two install steps, and is not stored in any layer.

FROM oven/bun:1.4.5-slim@sha256:b780593f3e10918cbdaec3d5a08d52224b9198069a65eb47812085c2ec007643 AS base
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./

# Everything, to build the site.
FROM base AS build
RUN --mount=type=secret,id=packages_token \
    GITHUB_PACKAGES_TOKEN="$(cat /run/secrets/packages_token)" bun install --frozen-lockfile
COPY . .
RUN bunx astro build --root web
# An empty folder for the runtime image to take as /data (that image has no shell to make one).
RUN mkdir /data

# What the bot needs to run: no build tools.
FROM base AS prod-deps
RUN --mount=type=secret,id=packages_token \
    GITHUB_PACKAGES_TOKEN="$(cat /run/secrets/packages_token)" bun install --frozen-lockfile --production
# Elysia names TypeScript as an optional peer, so the install brings the compiler (a 25 MB native binary). Bun runs
# .ts files itself; nothing at runtime uses it.
RUN rm -rf node_modules/.bun/typescript@* node_modules/.bun/@typescript+* node_modules/typescript node_modules/@typescript

# The runtime image is Chainguard's glibc base: the C library and little else (no shell, no package manager). Fewer
# packages to patch, and nothing for an intruder to work with. It is rebuilt as fixes come out; the free tier only has
# the `latest` tag, so it is pinned by digest here and Dependabot proposes each new one.
# It runs as that image's unprivileged user (65532). /data is the only thing it may write (the SQLite file).
FROM cgr.dev/chainguard/glibc-dynamic:latest@sha256:4f076ea9e26eb05353ab8aa0af7c43f0f6086152a52dc30b212dbdd7147565c3
ARG GIT_COMMIT=unknown
LABEL org.opencontainers.image.revision=${GIT_COMMIT}
COPY --from=base /usr/local/bin/bun /usr/local/bin/bun
COPY --from=prod-deps /app/node_modules /app/node_modules
COPY package.json /app/
COPY src /app/src
COPY drizzle /app/drizzle
COPY --from=build /app/web/dist /app/web/dist
COPY --from=build --chown=65532:65532 /data /data
ENV NODE_ENV=production PORT=3000 DB_PATH=/data/bot.sqlite GIT_COMMIT=${GIT_COMMIT}
WORKDIR /app
USER 65532
VOLUME /data
EXPOSE 3000
# Lets Docker (and anything that reads its health status) see a bot that is running but not answering.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["bun", "-e", "fetch(`http://127.0.0.1:${process.env.PORT || 3000}${process.env.HEALTH_PATH || '/health'}`).then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["bun", "run", "src/index.ts"]
