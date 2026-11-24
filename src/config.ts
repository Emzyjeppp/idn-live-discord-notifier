import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import type { AppConfig } from "./types.js";

dotenv.config();

interface ConfigFileFormat {
  targetStreamers?: string[];
  pollIntervalSeconds?: number;
  mentionRole?: string;
}

export function loadConfig(): AppConfig {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL || "";
  
  let fileConfig: ConfigFileFormat = {};
  const configFilePath = path.resolve(process.cwd(), "config.json");
  
  if (fs.existsSync(configFilePath)) {
    try {
      const raw = fs.readFileSync(configFilePath, "utf-8");
      fileConfig = JSON.parse(raw);
    } catch (err) {
      console.warn("[Config] Gagal membaca config.json, menggunakan nilai default:", (err as Error).message);
    }
  }

  const envStreamers = process.env.TARGET_STREAMERS
    ? process.env.TARGET_STREAMERS.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)
    : [];

  const fileStreamers = Array.isArray(fileConfig.targetStreamers)
    ? fileConfig.targetStreamers.map((s) => s.trim().toLowerCase()).filter(Boolean)
    : [];

  const combinedStreamers = Array.from(new Set([...envStreamers, ...fileStreamers]));

  const pollIntervalSeconds = Number(
    process.env.POLL_INTERVAL_SECONDS || fileConfig.pollIntervalSeconds || 60
  );

  const mentionRole = process.env.MENTION_ROLE || fileConfig.mentionRole || "";

  return {
    webhookUrl,
    pollIntervalSeconds: Number.isFinite(pollIntervalSeconds) && pollIntervalSeconds >= 10 ? pollIntervalSeconds : 60,
    targetStreamers: combinedStreamers,
    mentionRole
  };
}
