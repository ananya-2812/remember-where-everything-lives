FROM oven/bun:1.4.4 AS bun
FROM node:22-bookworm-slim

COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .

ENV VITE_LOCAL_PREVIEW=true
EXPOSE 3000
CMD ["bun", "run", "start:local"]