# The Shardfall server image: the API, the realtime gateway and the browser game it serves (same origin).
# Build from the repository root:  docker build -f server/Dockerfile -t shardfall-server .
# Run:  docker run --env-file .env -p 8787:8787 shardfall-server        (migrations: same image, `npm run migrate`)
# First stage: the web pack (tools/web/pack.js, docs/server/WEB_PACK.md): the build split into a small page and files the browser keeps.
# The figure sheets are the slow part and change rarely, so they are a layer of their own.
FROM node:22-slim AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tools/web ./tools/web
COPY assets/art/blender/hero3d ./assets/art/blender/hero3d
RUN node tools/web/pack.js --figures-only
COPY Shardfall_v*.html ./
RUN node tools/web/pack.js --page-only

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
# the git commit this image was built from, reported in the welcome (docker build --build-arg GIT_COMMIT=$(git rev-parse HEAD) ...)
ARG GIT_COMMIT=
ENV GIT_COMMIT=$GIT_COMMIT
COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev --no-audit --no-fund; else npm install --omit=dev --no-audit --no-fund; fi && npm cache clean --force
# large assets first: they change rarely, so a deploy re-uploads only the layers below them
COPY assets/audio/web ./assets/audio/web
COPY assets/music ./assets/music
# the 3D player and NPC sheets, as the pack made them (without them online players draw no figures)
COPY --from=web /app/web/figures ./web/figures
COPY build.sh ./
COPY src ./src
COPY shared ./shared
COPY server/src ./server/src
COPY server/data ./server/data
COPY supabase ./supabase
COPY server/deploy/entrypoint.sh ./server/deploy/entrypoint.sh
COPY Shardfall_v*.html ./
COPY --from=web /app/web/w ./web/w
COPY --from=web /app/web/index.html /app/web/index.html.br /app/web/index.html.gz /app/web/pack.json ./web/
USER node
# SIGTERM: the server saves every character, then the world, then exits (SHUTDOWN_GRACE_SECONDS, 25 s at most; fly.toml kill_timeout is longer)
STOPSIGNAL SIGTERM
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=3s CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8787)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# entrypoint.sh: an optional database CA (DATABASE_CA_CERT, Supabase) is written to a file node and pg_dump trust, then exec
ENTRYPOINT ["/bin/sh", "server/deploy/entrypoint.sh"]
CMD ["node", "--import", "tsx", "server/src/index.ts"]
