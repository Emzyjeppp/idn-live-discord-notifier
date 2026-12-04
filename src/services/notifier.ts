import fs from "node:fs";
import path from "node:path";
import type { AppConfig, IDNCreator, IDNLivestream, LiveSessionRecord } from "../types.js";
import { ChatroomTracker } from "./chatroom.js";
import { fetchActiveLivestreams, fetchLiveChatRoomId, fetchPublicProfileByUsername } from "./idn.js";
import { sendDiscordEndLiveWebhook, sendDiscordWebhook } from "./discord.js";
import type { TrackerStorage } from "./storage.js";

const LEGACY_CACHE_FILE = path.resolve(process.cwd(), "cache.json");
const MAX_ALL_MODE_CHAT_ROOMS = 15;

export interface ChatTrackerLike {
  isTracking(sessionSlug: string): boolean;
  startTracking(sessionSlug: string, chatRoomId: string): void;
  stopTracking(sessionSlug: string): void;
  closeAll(): void;
}

export interface NotifierDependencies {
  fetchStreams?: () => Promise<IDNLivestream[]>;
  fetchProfile?: (username: string) => Promise<IDNCreator | null>;
  fetchChatRoomId?: (username: string, slug: string) => Promise<string | null>;
  chatTracker?: ChatTrackerLike;
  notifyStart?: (webhookUrl: string, stream: IDNLivestream, mentionRole?: string) => Promise<boolean>;
  notifyEnd?: (webhookUrl: string, session: LiveSessionRecord) => Promise<boolean>;
  legacyCacheFile?: string | null;
}

export class NotifierCoordinator {
  private isProcessing = false;
  private legacyNotifiedSlugs: Set<string>;
  private storage: TrackerStorage;
  private deps: Omit<Required<NotifierDependencies>, "legacyCacheFile">;
  private legacyCacheFile: string | null;
  private chatLookupFailedSlugs = new Set<string>();

  constructor(storage: TrackerStorage, deps: NotifierDependencies = {}) {
    this.storage = storage;
    this.legacyCacheFile = deps.legacyCacheFile === undefined ? LEGACY_CACHE_FILE : deps.legacyCacheFile;
    this.legacyNotifiedSlugs = this.loadLegacyCacheIfFreshDb();
    this.deps = {
      fetchStreams: deps.fetchStreams ?? (() => fetchActiveLivestreams()),
      fetchProfile: deps.fetchProfile ?? ((username) => fetchPublicProfileByUsername(username)),
      fetchChatRoomId: deps.fetchChatRoomId ?? ((username, slug) => fetchLiveChatRoomId(username, slug)),
      chatTracker: deps.chatTracker ?? new ChatroomTracker(storage),
      notifyStart: deps.notifyStart ?? sendDiscordWebhook,
      notifyEnd: deps.notifyEnd ?? sendDiscordEndLiveWebhook
    };
  }

  public stop(): void {
    this.deps.chatTracker.closeAll();
  }

  private loadLegacyCacheIfFreshDb(): Set<string> {
    if (!this.legacyCacheFile || this.storage.getSessionCount() > 0 || !fs.existsSync(this.legacyCacheFile)) {
      return new Set();
    }

    try {
      const raw = fs.readFileSync(this.legacyCacheFile, "utf-8");
      const list = JSON.parse(raw);
      if (Array.isArray(list)) {
        console.log(`[Cache] Migrasi ${list.length} slug aktif dari cache.json ke tracker SQLite.`);
        return new Set(list.filter((item): item is string => typeof item === "string"));
      }
    } catch (err) {
      console.warn("[Cache] Gagal membaca cache.json:", (err as Error).message);
    }

    return new Set();
  }

  private syncLegacyCacheFile(activeSlugs: Set<string>): void {
    if (!this.legacyCacheFile) {
      return;
    }
    try {
      fs.writeFileSync(this.legacyCacheFile, JSON.stringify(Array.from(activeSlugs), null, 2), "utf-8");
    } catch (err) {
      console.warn("[Cache] Gagal memperbarui cache.json:", (err as Error).message);
    }
  }

  public async check(config: AppConfig, nowIso = new Date().toISOString()): Promise<void> {
    if (this.isProcessing) {
      console.log("[Notifier] Pemeriksaan sebelumnya masih berlangsung, melewati siklus ini.");
      return;
    }

    this.isProcessing = true;

    try {
      const streams = await this.deps.fetchStreams();
      const targetList = config.targetStreamers;
      const isTargetMode = targetList.length > 0;
      const matchedActiveSlugs = new Set<string>();

      const matchedStreams: IDNLivestream[] = [];

      for (const stream of streams) {
        const streamerUsername = (stream.creator?.username || "").toLowerCase();

        if (isTargetMode && !targetList.includes(streamerUsername)) {
          continue;
        }

        matchedActiveSlugs.add(stream.slug);
        matchedStreams.push(stream);
        const alreadyNotified = this.legacyNotifiedSlugs.has(stream.slug);
        const { isNewSession } = this.storage.recordStreamPoll(stream, nowIso, alreadyNotified);
        this.legacyNotifiedSlugs.delete(stream.slug);

        if (isNewSession) {
          console.log(`[Notifier] Live baru terdeteksi: ${stream.creator?.name} (@${streamerUsername})`);

          if (config.webhookUrl) {
            const sent = await this.deps.notifyStart(config.webhookUrl, stream, config.mentionRole);
            if (sent) {
              this.storage.markStartNotified(stream.slug);
            }
            await new Promise((resolve) => setTimeout(resolve, 1000));
          } else {
            console.log(`[Notifier] Webhook URL belum diisi. Simulasi notifikasi untuk: ${stream.title}`);
            this.storage.markStartNotified(stream.slug);
          }
        }
      }

      if (isTargetMode || matchedStreams.length <= MAX_ALL_MODE_CHAT_ROOMS) {
        for (const stream of matchedStreams) {
          await this.ensureChatroomTracking(stream);
        }
      }

      const endedSessions = this.storage.endMissingSessions(matchedActiveSlugs, nowIso);
      for (const endedRaw of endedSessions) {
        this.deps.chatTracker.stopTracking(endedRaw.slug);
        this.chatLookupFailedSlugs.delete(endedRaw.slug);
        const ended = this.storage.getSessionRecord(endedRaw.slug) ?? endedRaw;

        console.log(
          `[Notifier] Siaran berakhir: ${ended.creatorName} (@${ended.creatorUsername}) | durasi=${ended.durationSeconds}d | peak=${ended.peakViewCount}`
        );

        if (config.notifyOnEnd && !ended.endNotified) {
          if (config.webhookUrl) {
            const sent = await this.deps.notifyEnd(config.webhookUrl, ended);
            if (sent) {
              this.storage.markEndNotified(ended.slug);
            }
            await new Promise((resolve) => setTimeout(resolve, 1000));
          } else {
            console.log(`[Notifier] Simulasi ringkasan end-live untuk: ${ended.title}`);
            this.storage.markEndNotified(ended.slug);
          }
        }
      }

      this.syncLegacyCacheFile(matchedActiveSlugs);
      await this.syncCreatorProfilesIfDue(config, nowIso);
    } catch (error) {
      console.error("[Notifier] Terjadi kesalahan dalam siklus pemeriksaan:", (error as Error).message);
    } finally {
      this.isProcessing = false;
    }
  }

  private async syncCreatorProfilesIfDue(config: AppConfig, nowIso: string): Promise<void> {
    if (config.targetStreamers.length === 0) {
      return;
    }

    const lastSnapshots = this.storage.getLastFollowerSnapshotMap();
    const minAgeMs = config.profileSyncMinutes * 60 * 1000;
    const nowMs = Date.parse(nowIso);

    for (const username of config.targetStreamers) {
      const lastRecordedAt = lastSnapshots.get(username);
      if (lastRecordedAt && nowMs - Date.parse(lastRecordedAt) < minAgeMs) {
        continue;
      }

      const profile = await this.deps.fetchProfile(username);
      if (profile) {
        this.storage.upsertCreatorProfile(profile, nowIso, config.profileSyncMinutes);
      }
    }
  }

  private async ensureChatroomTracking(stream: IDNLivestream): Promise<void> {
    if (this.deps.chatTracker.isTracking(stream.slug) || this.chatLookupFailedSlugs.has(stream.slug)) {
      return;
    }

    const username = (stream.creator?.username || "").trim();
    if (!username) {
      return;
    }

    const chatRoomId = await this.deps.fetchChatRoomId(username, stream.slug);
    if (!chatRoomId) {
      this.chatLookupFailedSlugs.add(stream.slug);
      return;
    }

    this.deps.chatTracker.startTracking(stream.slug, chatRoomId);
  }
}
