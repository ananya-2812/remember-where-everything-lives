# LifeRelay

A voice-powered everyday memory and responsibility assistant for belongings,
reminders and shared family tasks.

## Hackathon: one-command, no-key startup

Prerequisites: Docker Engine/Desktop with Docker Compose v2, internet access for
the initial image/dependency download, and an available port 3000.

From a fresh checkout:

```sh
docker compose up --build
```

Open **http://localhost:3000**. No `.env` file, private API keys, Cloud account or
sign-in is required. The port opens LifeRelay's Home screen, not a default server
page. Stop with `docker compose down`.

This runs a **local, disconnected preview**, not the hosted users' account:
microphone recognition (where supported) and text/Wispr Flow input are available.
AI requests, saved memories, reminders, task invitations and background alerts
are unavailable and explicitly report **“Key not set”**. Inputs are not persisted
or sent to the assistant/backend. The browser's own speech services may require
internet access and microphone permission. Do not enter passwords or PINs.

The Docker image intentionally excludes `.env`, local overrides and private
settings. Compose forces the disconnected preview and does not forward any
private keys, even if they exist on the host. This setup uses the development
server for prototype evaluation; it is not a production deployment recipe.

### Without Docker (Node 22 and Bun 1.4.4, macOS/Linux)

```sh
bun install --frozen-lockfile
bun run start:local
```

Open **http://localhost:3000**. This command also forces the no-key preview.

### Optional connected development

`.env.example` documents public connection settings and optional server-only
settings, without including their values. Copy it to an ignored `.env.local`,
set `VITE_LOCAL_PREVIEW=false`, and supply your own configured backend's public
connection settings, then run `bun run dev`. The normal connected app retains
sign-in, confirmation before changes and per-user data protections. Existing
hosted data/features are not replaced by the local preview. Full AI and push
features also require the relevant server configuration; do not commit secrets.

Use `bun run test -- src/test/local-preview.test.ts` for the no-key configuration
checks. See the existing reminder and permission tests for connected-app rules.

## Lovable project

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Open your project in the [Lovable editor](https://lovable.dev) and keep building.

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: connect the project to GitHub and every change made in Lovable is committed straight to your repository.
- **Full ownership**: this code is yours. Push to your repository and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Built with

- TanStack Start
- TypeScript
- React
- Tailwind CSS
