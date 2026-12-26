# IDN Live Discord Notifier & Analytics

Polls the IDN Live GraphQL API (`https://api.idn.app/graphql`), sends start-live and end-live summary Discord webhook embeds, records session/viewer/follower history into local SQLite (`node:sqlite`), and serves a built-in Analytics Dashboard (`node:http`).

## Requirements

- Node.js 24+ (uses built-in `fetch`, `node:sqlite`, `node:http`, and `node:test`)
- A Discord channel webhook URL (optional if running as local analytics tracker only)

## Setup

```bash
git clone https://github.com/Emzyjeppp/idn-live-discord-notifier.git
cd idn-live-discord-notifier
npm install
cp .env.example .env
```

Set `DISCORD_WEBHOOK_URL` in `.env` if you want Discord notifications.

## Configuration

Configured via `.env` (with `config.json` as fallback).

| Variable | Default | Description |
| --- | --- | --- |
| `DISCORD_WEBHOOK_URL` | `""` | Discord webhook URL (simulates notification logs if empty) |
| `POLL_INTERVAL_SECONDS` | `60` | Poll interval in seconds (minimum `10`) |
| `TARGET_STREAMERS` | `""` | Comma-separated usernames; empty monitors all live streams |
| `MENTION_ROLE` | `""` | Role ID, `@everyone`, or `@here` |
| `NOTIFY_ON_END` | `true` | Send end-live session summary embed (duration, peak/avg viewers) |
| `DB_PATH` | `./data/idn-tracker.db` | SQLite database file path |
| `DASHBOARD_ENABLED` | `true` | Enable built-in Analytics Dashboard web server |
| `DASHBOARD_HOST` | `127.0.0.1` (or `0.0.0.0` if `PORT` is set) | Bind host for dashboard HTTP server |
| `DASHBOARD_PORT` | `3000` (falls back to `PORT`) | Port for dashboard HTTP server |
| `PROFILE_SYNC_MINUTES` | `60` | Interval in minutes for creator follower snapshot sync |
| `JKT48CONNECT_API_KEY` | `""` | Optional server-side key for JKT48Connect dashboard data; never expose it in browser code or commit it |
| `CLOUDFLARED_TUNNEL_TOKEN` | `""` | Optional remotely-managed Cloudflare Tunnel token; when set, the app downloads and starts the Linux connector beside the bot |

`TARGET_STREAMERS` merges with `targetStreamers` in `config.json`. Environment variables override `config.json` values.

For JKT48Connect Cloud, leave the panel's **Perintah start** on automatic and store the Cloudflare Tunnel token in the server's private `app/.env` as `CLOUDFLARED_TUNNEL_TOKEN`. On Linux, the app downloads the official standalone `cloudflared` binary into the directory containing the SQLite database and starts it alongside the bot. Cloudflare's published application route should target `http://localhost:<PORT>` (currently port `30000`). Never commit or share the tunnel token. The built-in dashboard does not provide login authentication; protect the public hostname with Cloudflare Access before sharing it.

When `JKT48CONNECT_API_KEY` is configured, the dashboard also shows JKT48Connect member profiles, cross-platform live streams, recent-live viewer rankings, gift details on demand, and theater/event/news/birthday data. Requests are made by the server and cached in memory (members: 24 hours, live: 2 hours, recent live and details: 4 hours, agenda: 6–12 hours) to limit API usage. Existing IDN Live notifications and end-live recap continue to use the app's own tracker.

## Run

```bash
npm run check       # TypeScript type check
npm test            # Run automated unit and integration tests
npm run build       # Compile TypeScript to dist/
npm run test:once   # Run a single live poll cycle
npm start           # Start polling loop and analytics dashboard (http://127.0.0.1:3000)
```

## License

MIT
