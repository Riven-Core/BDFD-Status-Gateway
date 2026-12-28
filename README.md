# BDFD-Status-Gateway

Heartbeat-based online/offline monitoring for two BDFD bots.

## Important limitation

This service does **not** connect to Discord's Gateway and cannot independently verify a bot's actual Discord presence. It marks a bot online when it receives an authenticated heartbeat and offline when heartbeats stop arriving for the configured timeout.

A heartbeat must be sent automatically by each monitored bot or by another trusted process. If BDFD cannot send scheduled HTTP requests, this gateway alone cannot monitor the bot.

## Render setup

Create a Node web service connected to this repository.

- Build command: `npm install`
- Start command: `npm start`

Add these environment variables in Render:

| Variable | Description |
| --- | --- |
| `RIVEN_WEBHOOK` | Discord webhook URL for Riven status notifications |
| `FRIEND_WEBHOOK` | Discord webhook URL for the other bot's notifications |
| `RIVEN_SECRET` | Private random secret used by Riven's heartbeat requests |
| `FRIEND_SECRET` | Private random secret used by the other bot's heartbeat requests |
| `HEARTBEAT_TIMEOUT_MS` | Optional timeout in milliseconds; defaults to 90000 |

Never commit webhook URLs or secrets to GitHub or share them in chat.

## Heartbeat requests

Send a POST request every 30 seconds (recommended) to the matching endpoint:

- `POST https://YOUR-RENDER-DOMAIN/heartbeat/riven`
- `POST https://YOUR-RENDER-DOMAIN/heartbeat/friend`

Include this HTTP header:

```
x-heartbeat-secret: YOUR_PRIVATE_SECRET
```

The request body can be empty JSON: `{}`.

The gateway sends a Discord webhook notification only when a bot changes between `online` and `offline`.

## Endpoints

- `GET /` — service health
- `GET /status` — current heartbeat-derived statuses
- `POST /heartbeat/riven` — Riven heartbeat
- `POST /heartbeat/friend` — second bot heartbeat

## Monitored bot IDs

- Riven: `1496299101019701368`
- Friend bot: `1565463046124601525`

Notifications are delivered to the Discord channels selected by the two webhook URLs.
