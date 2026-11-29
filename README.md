# IDN Live Discord Notifier

Polls the IDN Live GraphQL API and sends Discord webhook embeds when streams go live. Deduplicates active sessions in memory and `cache.json`.

## Requirements

- Node.js 18+
- A Discord channel webhook URL

## Setup

```bash
git clone https://github.com/Emzyjeppp/idn-live-discord-notifier.git
cd idn-live-discord-notifier
npm install
cp .env.example .env
```

Set `DISCORD_WEBHOOK_URL` in `.env`.

## Configuration

Configured via `.env` (with `config.json` as fallback).

| Variable | Default | Description |
| --- | --- | --- |
| `DISCORD_WEBHOOK_URL` | `""` | Discord webhook URL (logs only if empty) |
| `POLL_INTERVAL_SECONDS` | `60` | Poll interval in seconds (minimum `10`) |
| `TARGET_STREAMERS` | `""` | Comma-separated usernames; empty monitors all live streams |
| `MENTION_ROLE` | `""` | Role ID, `@everyone`, or `@here` |

`TARGET_STREAMERS` merges with `targetStreamers` in `config.json`. Environment variables override `pollIntervalSeconds` and `mentionRole`.

## Run

```bash
npm run test:once   # Run a single check
npm start           # Start polling loop
```

## License

MIT
