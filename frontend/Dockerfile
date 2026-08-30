FROM node:20-slim AS build

WORKDIR /app
# .npmrc (legacy-peer-deps=true) MUST be present before `npm install` runs:
# openapi-typescript@7.13.0's peer dep (typescript@^5.x) conflicts with the
# pinned typescript@~6.0.2, and npm's default strict peer-dep resolution
# hard-fails the install otherwise (confirmed reproducing in a clean
# node:20-slim container during Phase 2 integration verification). Copying
# .npmrc alongside package.json here -- not later with the rest of the
# source via `COPY . .` -- is what makes the fix actually take effect in
# this real build path.
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
RUN npm run build

# nginx reverse-proxy + static server (Phase 2 integration fix — see
# nginx.conf's own comment for why `serve` wasn't sufficient: it had no
# way to route /api/* to the real API container, and its SPA fallback
# silently 200'd every /api/* request with index.html instead of JSON).
FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 5173
