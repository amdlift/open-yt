# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
# better-sqlite3 ships prebuilt binaries for linux x64/arm64, but npm still auto-runs
# `node-gyp rebuild` because the package contains a binding.gyp. Skipping scripts uses the
# prebuild instead, which keeps the image free of a Python/C++ toolchain.
RUN npm ci --ignore-scripts

COPY . .
RUN npm run build && npm prune --omit=dev --ignore-scripts

FROM node:22-bookworm-slim AS runtime
WORKDIR /app

# PROTOCOL_HEADER/HOST_HEADER let adapter-node derive the real origin behind a reverse proxy;
# both fall back to the plain Host header when the forwarded headers are absent, so no ORIGIN
# has to be configured for either deployment.
ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0 \
    PROTOCOL_HEADER=x-forwarded-proto \
    HOST_HEADER=x-forwarded-host \
    OPENYT_DATA_DIR=/data \
    OPENYT_MIGRATIONS_DIR=/app/drizzle \
    YTDLP_BIN=/usr/local/bin/yt-dlp

# ffmpeg merges the separate video and audio streams yt-dlp downloads.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl ffmpeg \
    && rm -rf /var/lib/apt/lists/*

# The standalone yt-dlp build needs no Python runtime, and updates independently of the image.
#
# Nightly, not stable, and that is not arbitrary: YouTube's adaptive (720p/1080p) formats return
# HTTP 403 on every stable build up to 2026.07.04, leaving only the muxed 360p stream. The nightly
# channel fetches them correctly. Pin an exact nightly tag via YTDLP_VERSION if a build regresses.
ARG YTDLP_REPO=yt-dlp/yt-dlp-nightly-builds
ARG YTDLP_VERSION=latest
ARG TARGETARCH
RUN set -eux; \
    case "${TARGETARCH}" in \
      amd64) asset=yt-dlp_linux ;; \
      arm64) asset=yt-dlp_linux_aarch64 ;; \
      *) echo "unsupported architecture: ${TARGETARCH}" >&2; exit 1 ;; \
    esac; \
    if [ "${YTDLP_VERSION}" = "latest" ]; then \
      url="https://github.com/${YTDLP_REPO}/releases/latest/download/${asset}"; \
    else \
      url="https://github.com/${YTDLP_REPO}/releases/download/${YTDLP_VERSION}/${asset}"; \
    fi; \
    curl -fsSL "$url" -o /usr/local/bin/yt-dlp; \
    chmod +x /usr/local/bin/yt-dlp; \
    /usr/local/bin/yt-dlp --version

COPY --from=build /app/build ./build
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/package.json ./package.json

COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh \
    && mkdir -p /data && chown -R node:node /data /app

# Stays root so the entrypoint can chown a freshly bind-mounted /data; it drops to
# PUID:PGID (1000:1000 by default) with setpriv before exec'ing the server.
VOLUME ["/data"]
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "build/index.js"]
