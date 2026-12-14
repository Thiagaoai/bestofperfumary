ARG NODE_IMAGE=node:22-bookworm-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070
FROM ${NODE_IMAGE} AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

FROM dependencies AS checks
COPY server.mjs admin.mjs stripe-checkout.mjs ./
COPY data/ ./data/
COPY public/ ./public/
COPY test/ ./test/
COPY scripts/admin-user.mjs scripts/backup-store.mjs ./scripts/
RUN npm test

FROM ${NODE_IMAGE} AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    BOP_DEPLOYMENT=1 \
    BOP_PREVIEW=1 \
    BOP_STRIPE_MODE=off \
    PORT=4173
ENV BOP_STORE_DB_FILE=/data/store.sqlite BOP_UPLOAD_DIR=/data/uploads
COPY --from=checks /app/server.mjs /app/admin.mjs /app/stripe-checkout.mjs ./
COPY --from=checks /app/node_modules ./node_modules
COPY --from=checks /app/data ./data
COPY --from=checks /app/public ./public
COPY scripts/healthcheck.mjs scripts/admin-user.mjs scripts/backup-store.mjs ./scripts/
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 4173
HEALTHCHECK --interval=15s --timeout=4s --start-period=5s --retries=3 CMD ["node", "scripts/healthcheck.mjs"]
CMD ["node", "--disable-warning=ExperimentalWarning", "server.mjs"]
