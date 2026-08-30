FROM node:20-slim AS build

WORKDIR /app
COPY package.json ./
RUN npm install
COPY . .
RUN npm run build

# Minimal static file server for the built assets. Real deployment
# specifics (nginx config, etc.) are Agent 4's job in Phase 1 — this is a
# placeholder that builds and serves successfully today.
FROM node:20-slim
WORKDIR /app
RUN npm install -g serve@14
COPY --from=build /app/dist ./dist
EXPOSE 5173
CMD ["serve", "-s", "dist", "-l", "5173"]
