# Build context: repository root (the lockfile belongs to the npm workspace root).
FROM node:22.21.1-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json .npmrc ./
COPY apps/web/package.json apps/web/
COPY packages packages
# The web client and the shared packages it is built from; not the mobile application.
RUN npm ci --ignore-scripts --workspace=apps/web --workspace=packages/client --workspace=packages/i18n --workspace=packages/config --workspace=packages/constants
COPY apps/web apps/web
COPY scripts/generate-apple-app-site-association.cjs scripts/
# Written into the pages when they are built. Empty VITE_API_URL: the API is under the same
# address as the site, which is how this image serves it.
ARG VITE_API_URL=
ARG VITE_SITE_URL=https://meditime-app.com
ARG VITE_CONTACT_EMAIL=contact@meditime-app.com
ARG VITE_APPLE_TEAM_ID=
ARG IOS_BUNDLE_ID=app.meditime.mobile
ENV VITE_API_URL=$VITE_API_URL VITE_SITE_URL=$VITE_SITE_URL VITE_CONTACT_EMAIL=$VITE_CONTACT_EMAIL VITE_APPLE_TEAM_ID=$VITE_APPLE_TEAM_ID IOS_BUNDLE_ID=$IOS_BUNDLE_ID
RUN npm run build --workspace=apps/web

FROM nginx:1.29.4-alpine
COPY apps/web/nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
# Only this variable is replaced in the template: nginx has its own `$variables`.
ENV API_UPSTREAM=http://api:3000 NGINX_ENVSUBST_FILTER=API_UPSTREAM
EXPOSE 80
