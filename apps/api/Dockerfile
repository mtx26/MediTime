# Build context: repository root (the lockfile belongs to the npm workspace root).
FROM node:22.21.1-alpine
WORKDIR /repo
COPY package.json package-lock.json .npmrc ./
COPY apps/api/package.json apps/api/
RUN npm ci --workspace=apps/api --omit=dev --ignore-scripts
COPY apps/api apps/api
# Texts of the e-mails and of the agenda feed.
COPY packages/i18n packages/i18n
WORKDIR /repo/apps/api
# A volume mounted here inherits this ownership, so the unprivileged user can write to it.
RUN mkdir -p /data/uploads && chown node:node /data/uploads
USER node
EXPOSE 3000
# Migrations run before the server accepts traffic, so code never meets an older schema.
CMD ["sh", "-c", "npm run migrate && npm start"]
