# syntax=docker/dockerfile:1

ARG DEEMIX_REPO=https://github.com/bambanah/deemix.git
ARG DEEMIX_REF=main

FROM node:lts-alpine AS builder

ARG DEEMIX_REPO
ARG DEEMIX_REF

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME/bin:$PATH"

RUN apk upgrade --no-cache \
	&& apk add --no-cache git python3 make g++ \
	&& npm install -g pnpm

WORKDIR /src

RUN git clone --depth 1 --branch "${DEEMIX_REF}" "${DEEMIX_REPO}" . \
	&& rm -rf packages/gui

COPY patch-deps.mjs /tmp/patch-deps.mjs
RUN node /tmp/patch-deps.mjs /src

# Install with patched overrides (no frozen lockfile since overrides update transitive versions)
RUN pnpm install --no-frozen-lockfile --filter=deemix-webui... --filter=deemix-cli...

# Build webui and cli packages
RUN pnpm turbo build --filter=deemix-webui... --filter=deemix-cli...

# Deploy production-only webui with minimal runtime node_modules
RUN pnpm --filter=deemix-webui --prod deploy --legacy /prod/webui \
	&& test -f /prod/webui/dist/main.js \
	&& test -f /prod/webui/dist/public/index.html \
	&& test -f /src/packages/cli/dist/main.cjs

# Audit production dependencies (informational log; CI enforces Trivy gate)
RUN cd /prod/webui && pnpm audit --prod --audit-level=high || true

FROM node:lts-alpine AS runner

LABEL org.opencontainers.image.source="https://github.com/RazorDarkAMG/deemix" \
      org.opencontainers.image.description="Hardened, non-root Docker image for bambanah/deemix" \
      org.opencontainers.image.licenses="GPL-3.0-only"

# Upgrade Alpine base packages and strip package managers (npm/corepack/yarn)
# that are not needed at runtime and frequently introduce scanner CVEs
RUN apk upgrade --no-cache \
	&& rm -rf \
		/usr/local/lib/node_modules/npm \
		/usr/local/lib/node_modules/corepack \
		/opt/yarn* \
		/usr/local/bin/npm \
		/usr/local/bin/npx \
		/usr/local/bin/corepack \
		/usr/local/bin/yarn \
		/usr/local/bin/yarnpkg \
	&& mkdir -p /app/webui /app/cli /config /downloads \
	&& chown -R 1000:100 /app /config /downloads

WORKDIR /app/webui

COPY --from=builder --chown=1000:100 /prod/webui /app/webui
COPY --from=builder --chown=1000:100 /src/packages/cli/dist/main.cjs /app/cli/main.cjs

RUN printf '#!/bin/sh\nexec node /app/cli/main.cjs "$@"\n' > /usr/local/bin/deemix \
	&& chmod 0755 /usr/local/bin/deemix

ENV DEEMIX_DATA_DIR=/config/ \
    DEEMIX_MUSIC_DIR=/downloads/ \
    DEEMIX_SERVER_PORT=6595 \
    DEEMIX_SINGLE_USER=true \
    DEEMIX_HOST=0.0.0.0 \
    NODE_ENV=production

EXPOSE 6595
VOLUME ["/config", "/downloads"]

USER 1000:100

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
	CMD node -e "fetch('http://127.0.0.1:' + (process.env.DEEMIX_SERVER_PORT || 6595) + '/').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "/app/webui/dist/main.js"]
