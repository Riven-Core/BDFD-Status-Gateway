"use strict";

const express = require("express");
const crypto = require("node:crypto");

const app = express();
app.use(express.json({ limit: "16kb" }));

const PORT = Number(process.env.PORT) || 3000;
const HEARTBEAT_TIMEOUT_MS = Number(process.env.HEARTBEAT_TIMEOUT_MS) || 90_000;
const CHECK_INTERVAL_MS = 10_000;

const bots = {
  riven: {
    name: "Riven",
    botId: "1496299101019701368",
    channelId: "1587105715464708217",
    secret: process.env.RIVEN_SECRET,
    webhook: process.env.RIVEN_WEBHOOK,
    lastHeartbeat: null,
    status: "unknown"
  },
  friend: {
    name: "Friend bot",
    botId: "1565463046124601525",
    channelId: "1587099899919339690",
    secret: process.env.FRIEND_SECRET,
    webhook: process.env.FRIEND_WEBHOOK,
    lastHeartbeat: null,
    status: "unknown"
  }
};

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

async function notify(bot, status) {
  if (!bot.webhook) {
    console.error(`Missing webhook for ${bot.name}; status changed to ${status}, but no notification was sent.`);
    return;
  }

  const online = status === "online";
  const payload = {
    content: `<@&0>`.replace("<@&0>", ""),
    embeds: [{
      title: `${bot.name} is ${status}`,
      description: online
        ? "The bot's heartbeat has been received again."
        : "The heartbeat timed out. This indicates a lost heartbeat, not definitive proof of a Discord disconnection.",
      color: online ? 0x2ecc71 : 0xe74c3c,
      fields: [
        { name: "Bot ID", value: bot.botId, inline: true },
        { name: "Status", value: status.toUpperCase(), inline: true }
      ],
      timestamp: new Date().toISOString()
    }]
  };

  const response = await fetch(bot.webhook, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(`Discord webhook returned ${response.status}: ${details.slice(0, 300)}`);
  }
}

app.get("/", (_req, res) => {
  res.json({
    service: "BDFD Status Gateway",
    status: "ok",
    monitoredBots: Object.keys(bots).length
  });
});

app.get("/status", (_req, res) => {
  const now = Date.now();
  const result = {};

  for (const [key, bot] of Object.entries(bots)) {
    result[key] = {
      name: bot.name,
      botId: bot.botId,
      status: bot.status,
      lastHeartbeat: bot.lastHeartbeat
        ? new Date(bot.lastHeartbeat).toISOString()
        : null,
      heartbeatAgeMs: bot.lastHeartbeat
        ? now - bot.lastHeartbeat
        : null
    };
  }

  res.json(result);
});

app.post("/heartbeat/:botKey", async (req, res) => {
  const bot = bots[req.params.botKey];

  if (!bot) {
    return res.status(404).json({ error: "Unknown bot." });
  }

  if (!bot.secret) {
    return res.status(503).json({ error: "Heartbeat secret is not configured." });
  }

  const suppliedSecret = req.get("x-heartbeat-secret");
  if (!safeEqual(suppliedSecret, bot.secret)) {
    return res.status(401).json({ error: "Invalid heartbeat secret." });
  }

  const previousStatus = bot.status;
  bot.lastHeartbeat = Date.now();
  bot.status = "online";

  if (previousStatus !== "online") {
    try {
      await notify(bot, "online");
    } catch (error) {
      console.error(`Could not send online notification for ${bot.name}:`, error.message);
    }
  }

  return res.json({ ok: true, bot: req.params.botKey, status: bot.status });
});

setInterval(async () => {
  const now = Date.now();

  for (const bot of Object.values(bots)) {
    if (
      bot.status === "online" &&
      bot.lastHeartbeat !== null &&
      now - bot.lastHeartbeat > HEARTBEAT_TIMEOUT_MS
    ) {
      bot.status = "offline";

      try {
        await notify(bot, "offline");
      } catch (error) {
        console.error(`Could not send offline notification for ${bot.name}:`, error.message);
      }
    }
  }
}, CHECK_INTERVAL_MS).unref();

app.listen(PORT, () => {
  console.log(`BDFD Status Gateway listening on port ${PORT}`);
  console.log(`Heartbeat timeout: ${HEARTBEAT_TIMEOUT_MS} ms`);
});