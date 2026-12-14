# Sakina family dashboard: one image serves the API and the built web app.
#
#   docker build -t sakina .
#   docker run -p 5000:5000 -e PARENT_PIN=1234 -e SESSION_SECRET=$(openssl rand -hex 32) \
#     -v sakina-data:/data sakina
#
# Data lives in one SQLite file at /data/dashboard.db by default. Mount a volume
# at /data to keep it, or set DATABASE_URL (and DATABASE_AUTH_TOKEN) to use a
# hosted libsql database such as Turso.
FROM node:22-slim

# Local text-to-speech for wall announcements.
RUN apt-get update && apt-get install -y --no-install-recommends espeak-ng \
 && rm -rf /var/lib/apt/lists/*

RUN npm install -g pnpm@10
WORKDIR /app
COPY . .

RUN pnpm install --frozen-lockfile

# PORT and BASE_PATH are only needed by the Vite build, not at run time.
RUN PORT=5173 BASE_PATH=/ NODE_ENV=production pnpm --filter @workspace/family-dashboard run build \
 && pnpm --filter @workspace/api-server run build

ENV NODE_ENV=production \
    PORT=5000 \
    DATABASE_URL=file:/data/dashboard.db
RUN mkdir -p /data
VOLUME /data
EXPOSE 5000

WORKDIR /app/artifacts/api-server
CMD ["node", "--enable-source-maps", "dist/index.mjs"]
