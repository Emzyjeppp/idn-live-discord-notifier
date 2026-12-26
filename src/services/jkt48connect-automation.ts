import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import type { DiscordEmbed } from "../types.js";
import { sendDiscordAnnouncement } from "./discord.js";
import type { Jkt48ConnectService } from "./jkt48connect.js";

interface AutomationState {
  socialInitialized: boolean;
  seenSocialIds: string[];
  sentReminderIds: string[];
}

const MAX_SAVED_IDS = 600;
const REMINDER_WINDOW_MS = 36 * 60 * 60 * 1000;

function rows(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object");
  if (!value || typeof value !== "object") return [];
  const object = value as Record<string, unknown>;
  for (const key of ["data", "items", "results", "updates", "posts", "tweets", "stories", "events", "schedules", "birthdays"]) {
    const nested = object[key];
    if (Array.isArray(nested)) return rows(nested);
    if (nested && typeof nested === "object") {
      const nestedRows = rows(nested);
      if (nestedRows.length) return nestedRows;
    }
  }
  if (Object.keys(object).some((key) => ["title", "name", "text", "caption", "date", "url", "username"].includes(key))) return [object];
  return [];
}

function stringValue(item: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = item[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return "";
}

function nestedName(item: Record<string, unknown>): string {
  const direct = stringValue(item, ["member_name", "creator_name", "name", "username", "nickname", "handle"]);
  if (direct) return direct;
  for (const key of ["member", "creator", "user", "account"]) {
    const nested = item[key];
    if (nested && typeof nested === "object" && !Array.isArray(nested)) {
      const name = stringValue(nested as Record<string, unknown>, ["name", "full_name", "username", "nickname", "handle"]);
      if (name) return name;
    }
    if (typeof nested === "string" && nested.trim()) return nested.trim();
  }
  return "Member JKT48";
}

function clip(value: string, length: number): string {
  return value.length > length ? `${value.slice(0, length - 1)}…` : value;
}

function dateValue(item: Record<string, unknown>): string {
  return stringValue(item, ["scheduled_at", "start_time", "start_at", "datetime", "date", "published_at", "created_at", "birthday", "birthdate", "next_date", "next_birthday"]);
}

function formatDate(value: string): string {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return value || "Waktu belum tersedia";
  return new Date(timestamp).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
    timeStyle: "short"
  }) + " WIB";
}

function nextBirthdayTimestamp(value: string, now: number): number {
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed) || parsed >= now) return parsed;
  const localBirthday = new Date(parsed + 7 * 60 * 60 * 1000);
  const localNow = new Date(now + 7 * 60 * 60 * 1000);
  let year = localNow.getUTCFullYear();
  const month = localBirthday.getUTCMonth();
  const day = localBirthday.getUTCDate();
  let next = Date.UTC(year, month, day) - 7 * 60 * 60 * 1000;
  if (next < now) {
    year += 1;
    next = Date.UTC(year, month, day) - 7 * 60 * 60 * 1000;
  }
  return next;
}

export class Jkt48ConnectAutomation {
  private readonly statePath: string;
  private readonly state: AutomationState;
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(
    private readonly service: Jkt48ConnectService,
    private readonly webhookUrl: string,
    dbPath: string
  ) {
    this.statePath = path.join(path.dirname(dbPath), "jkt48connect-notifier-state.json");
    this.state = this.loadState();
  }

  start(intervalMs = 6 * 60 * 60 * 1000): void {
    if (this.timer) return;
    void this.poll();
    this.timer = setInterval(() => void this.poll(), intervalMs);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  async poll(): Promise<void> {
    if (this.running || !this.webhookUrl || !this.service.isEnabled()) return;
    this.running = true;
    try {
      const data = await this.service.getAutomationData();
      await this.processSocial(data.social);
      await this.processReminders(data.upcoming);
    } catch (error) {
      console.warn("[JKT48Connect] Otomatisasi tambahan gagal:", error instanceof Error ? error.message : "Request gagal");
    } finally {
      this.running = false;
    }
  }

  private async processSocial(payload: unknown): Promise<void> {
    if (!payload || typeof payload !== "object") return;
    const sources = payload as Record<string, unknown>;
    const hasSourceErrors = ["x", "instagram", "tiktok"].some((platform) => {
      const source = sources[platform];
      return Boolean(source && typeof source === "object" && "error" in source);
    });
    const updates = (["x", "instagram", "tiktok"] as const).flatMap((platform) => {
      const source = sources[platform];
      if (source && typeof source === "object" && "error" in source) return [];
      return rows(source).map((item) => ({ platform, item, id: this.socialId(platform, item) }));
    });
    if (!this.state.socialInitialized) {
      if (hasSourceErrors) return;
      this.remember("seenSocialIds", updates.map((update) => update.id));
      this.state.socialInitialized = true;
      this.saveState();
      console.log(`[JKT48Connect] Menyiapkan deduplikasi sosial untuk ${updates.length} update lama.`);
      return;
    }
    if (updates.length === 0) return;

    const seen = new Set(this.state.seenSocialIds);
    const fresh = updates.filter((update) => !seen.has(update.id)).slice(0, 5);
    for (const update of fresh) {
      const item = update.item;
      const title = stringValue(item, ["title", "text", "caption", "description"]) || "Update baru";
      const link = stringValue(item, ["url", "permalink", "post_url", "tweet_url", "link"]);
      const publishedAt = stringValue(item, ["created_at", "published_at", "timestamp", "date"]);
      const platformName = update.platform === "x" ? "X" : update.platform === "instagram" ? "Instagram" : "TikTok";
      const embed: DiscordEmbed = {
        title: `${platformName}: ${nestedName(item)}`,
        description: clip(title, 3500),
        ...(link.startsWith("https://") || link.startsWith("http://") ? { url: link } : {}),
        color: 0xf3124a,
        ...(publishedAt ? { timestamp: Number.isFinite(Date.parse(publishedAt)) ? new Date(publishedAt).toISOString() : undefined } : {}),
        footer: { text: "Update sosial dari JKT48Connect" }
      };
      const sent = await sendDiscordAnnouncement(this.webhookUrl, embed, `Update ${platformName} terkirim: ${nestedName(item)}`);
      if (sent) {
        this.remember("seenSocialIds", [update.id]);
        this.saveState();
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }
  }

  private async processReminders(payload: unknown): Promise<void> {
    if (!payload || typeof payload !== "object") return;
    const upcoming = payload as Record<string, unknown>;
    const sources: Array<{ kind: "Jadwal" | "Live berikutnya" | "Ulang tahun"; value: unknown }> = [
      { kind: "Jadwal", value: upcoming.next_schedule },
      { kind: "Live berikutnya", value: upcoming.next_live },
      { kind: "Ulang tahun", value: upcoming.next_birthday }
    ];
    const now = Date.now();
    const reminders = sources.flatMap(({ kind, value }) => rows(value).flatMap((item) => {
      const rawDate = dateValue(item);
      const timestamp = kind === "Ulang tahun" ? nextBirthdayTimestamp(rawDate, now) : Date.parse(rawDate);
      const date = kind === "Ulang tahun" && Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : rawDate;
      if (!Number.isFinite(timestamp) || timestamp < now || timestamp > now + REMINDER_WINDOW_MS) return [];
      const title = stringValue(item, ["title", "name", "setlist", "event_name"]) || nestedName(item);
      const id = stringValue(item, ["id", "event_id", "schedule_id", "show_id"]) || `${kind}:${date}:${title}`;
      return [{ kind, item, date, timestamp, title, id }];
    }));
    const sent = new Set(this.state.sentReminderIds);
    for (const reminder of reminders.sort((a, b) => a.timestamp - b.timestamp).slice(0, 5)) {
      if (sent.has(reminder.id)) continue;
      const description = reminder.kind === "Ulang tahun"
        ? `Ulang tahun ${nestedName(reminder.item)} jatuh pada ${formatDate(reminder.date)}.`
        : `${clip(reminder.title, 800)} dijadwalkan pada ${formatDate(reminder.date)}.`;
      const embed: DiscordEmbed = {
        title: reminder.kind === "Ulang tahun" ? "Pengingat ulang tahun member" : `Pengingat ${reminder.kind.toLowerCase()}`,
        description,
        color: reminder.kind === "Ulang tahun" ? 0x22c55e : 0xf59e0b,
        footer: { text: "JKT48Connect" }
      };
      const ok = await sendDiscordAnnouncement(this.webhookUrl, embed, `${reminder.kind} terkirim: ${reminder.title}`);
      if (ok) {
        this.remember("sentReminderIds", [reminder.id]);
        this.saveState();
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }
  }

  private socialId(platform: string, item: Record<string, unknown>): string {
    const known = stringValue(item, ["id", "post_id", "tweet_id", "media_id", "update_id"]);
    const material = known || [nestedName(item), dateValue(item), stringValue(item, ["url", "permalink", "text", "caption"])].join("|");
    return `${platform}:${createHash("sha256").update(material).digest("hex").slice(0, 32)}`;
  }

  private remember(key: "seenSocialIds" | "sentReminderIds", ids: string[]): void {
    this.state[key] = [...new Set([...this.state[key], ...ids])].slice(-MAX_SAVED_IDS);
  }

  private loadState(): AutomationState {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.statePath, "utf8")) as Partial<AutomationState>;
      return {
        socialInitialized: parsed.socialInitialized === true,
        seenSocialIds: Array.isArray(parsed.seenSocialIds) ? parsed.seenSocialIds.filter((item): item is string => typeof item === "string").slice(-MAX_SAVED_IDS) : [],
        sentReminderIds: Array.isArray(parsed.sentReminderIds) ? parsed.sentReminderIds.filter((item): item is string => typeof item === "string").slice(-MAX_SAVED_IDS) : []
      };
    } catch {
      return { socialInitialized: false, seenSocialIds: [], sentReminderIds: [] };
    }
  }

  private saveState(): void {
    try {
      fs.mkdirSync(path.dirname(this.statePath), { recursive: true });
      fs.writeFileSync(this.statePath, JSON.stringify(this.state), "utf8");
    } catch (error) {
      console.warn("[JKT48Connect] Gagal menyimpan deduplikasi:", error instanceof Error ? error.message : "Write gagal");
    }
  }
}
