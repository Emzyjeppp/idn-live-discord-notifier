import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import type { AppConfig } from "./types.js";

dotenv.config();

interface ConfigFileFormat {
  targetStreamers?: string[];
  pollIntervalSeconds?: number;
  mentionRole?: string;
  notifyOnEnd?: boolean;
  dbPath?: string;
  dashboardEnabled?: boolean;
  dashboardPort?: number;
  dashboardHost?: string;
  profileSyncMinutes?: number;
}

function parseBoolean(envValue: string | undefined, fileValue: boolean | undefined, fallback: boolean): boolean {
  if (envValue !== undefined && envValue.trim() !== "") {
    const normalized = envValue.trim().toLowerCase();
    return normalized === "true" || normalized === "1" || normalized === "yes";
  }
  if (typeof fileValue === "boolean") {
    return fileValue;
  }
  return fallback;
}

function parseNumber(
  envValue: string | undefined,
  fileValue: number | undefined,
  fallback: number,
  min: number
): number {
  const raw = envValue !== undefined && envValue.trim() !== "" ? Number(envValue) : Number(fileValue);
  if (Number.isFinite(raw) && raw >= min) {
    return Math.floor(raw);
  }
  return fallback;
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

  const pollIntervalSeconds = parseNumber(
    process.env.POLL_INTERVAL_SECONDS,
    fileConfig.pollIntervalSeconds,
    60,
    10
  );

  const mentionRole = process.env.MENTION_ROLE || fileConfig.mentionRole || "";
  const notifyOnEnd = parseBoolean(process.env.NOTIFY_ON_END, fileConfig.notifyOnEnd, true);

  const rawDbPath = process.env.DB_PATH || fileConfig.dbPath || "./data/idn-tracker.db";
  const dbPath = path.resolve(process.cwd(), rawDbPath);

  const dashboardEnabled = parseBoolean(process.env.DASHBOARD_ENABLED, fileConfig.dashboardEnabled, true);
  const dashboardPort = parseNumber(
    process.env.DASHBOARD_PORT || process.env.PORT,
    fileConfig.dashboardPort,
    3000,
    1
  );
  const isCloudRuntime = Boolean(
    process.env.PORT || process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_PROJECT_ID
  );
  const defaultHost = isCloudRuntime ? "0.0.0.0" : "127.0.0.1";
  const dashboardHost = process.env.DASHBOARD_HOST || fileConfig.dashboardHost || defaultHost;
  const profileSyncMinutes = parseNumber(
    process.env.PROFILE_SYNC_MINUTES,
    fileConfig.profileSyncMinutes,
    60,
    5
  );
  const jkt48ConnectApiKey = process.env.JKT48CONNECT_API_KEY?.trim() || "";

  return {
    webhookUrl,
    pollIntervalSeconds,
    targetStreamers: combinedStreamers,
    mentionRole,
    notifyOnEnd,
    dbPath,
    dashboardEnabled,
    dashboardPort,
    dashboardHost,
    profileSyncMinutes,
    jkt48ConnectApiKey
  };
}
