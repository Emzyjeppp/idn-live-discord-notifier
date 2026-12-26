import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type {
  CreatorAnalyticsRow,
  CreatorProfileRecord,
  DailyActivityItem,
  DashboardAnalytics,
  DashboardOverview,
  FollowerSnapshotRecord,
  HourlyDistributionItem,
  IDNCreator,
  IDNLivestream,
  LiveSessionRecord,
  SessionStatus,
  TopGiftItem,
  TopGifterItem,
  ViewSampleRecord
} from "../types.js";

interface RawSessionRow {
  slug: string;
  creator_username: string;
  creator_name: string;
  creator_avatar: string;
  title: string;
  category_name: string;
  live_type: string;
  image_url: string;
  playback_url: string;
  room_identifier: string;
  live_at: string;
  end_at: string | null;
  started_detected_at: string;
  ended_detected_at: string | null;
  duration_seconds: number;
  peak_view_count: number;
  avg_view_count: number;
  last_view_count: number;
  sample_count: number;
  status: string;
  start_notified: number;
  end_notified: number;
  comment_count: number;
  total_gift_count: number;
  total_gold: number;
  chat_tracked: number;
}

export function computeDurationSeconds(startIso: string, endIso: string): number {
  const startMs = Date.parse(startIso);
  const endMs = Date.parse(endIso);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return 0;
  }
  return Math.floor((endMs - startMs) / 1000);
}

function mapSessionRow(row: RawSessionRow): LiveSessionRecord {
  const isTracked = row.chat_tracked === 1;
  return {
    slug: row.slug,
    creatorUsername: row.creator_username,
    creatorName: row.creator_name,
    creatorAvatar: row.creator_avatar,
    title: row.title,
    categoryName: row.category_name,
    liveType: row.live_type,
    imageUrl: row.image_url,
    playbackUrl: row.playback_url,
    roomIdentifier: row.room_identifier,
    liveAt: row.live_at,
    endAt: row.end_at,
    startedDetectedAt: row.started_detected_at,
    endedDetectedAt: row.ended_detected_at,
    durationSeconds: row.duration_seconds,
    peakViewCount: row.peak_view_count,
    avgViewCount: Math.round(row.avg_view_count),
    lastViewCount: row.last_view_count,
    sampleCount: row.sample_count,
    status: (row.status === "ended" ? "ended" : "live") as SessionStatus,
    startNotified: row.start_notified === 1,
    endNotified: row.end_notified === 1,
    commentCount: isTracked ? row.comment_count : null,
    totalGiftCount: isTracked ? row.total_gift_count : null,
    totalGold: isTracked ? row.total_gold : null
  };
}

export class TrackerStorage {
  private db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ":memory:") {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    if (dbPath !== ":memory:") {
      this.db.exec("PRAGMA journal_mode = WAL;");
    }
    this.db.exec("PRAGMA foreign_keys = ON;");
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS creators (
        username TEXT PRIMARY KEY,
        uuid TEXT NOT NULL DEFAULT '',
        name TEXT NOT NULL DEFAULT '',
        avatar TEXT NOT NULL DEFAULT '',
        short_id TEXT NOT NULL DEFAULT '',
        follower_count INTEGER,
        following_count INTEGER,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS follower_snapshots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        creator_username TEXT NOT NULL,
        follower_count INTEGER NOT NULL,
        following_count INTEGER NOT NULL,
        recorded_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS live_sessions (
        slug TEXT PRIMARY KEY,
        creator_username TEXT NOT NULL,
        creator_name TEXT NOT NULL,
        creator_avatar TEXT NOT NULL DEFAULT '',
        title TEXT NOT NULL DEFAULT '',
        category_name TEXT NOT NULL DEFAULT '',
        live_type TEXT NOT NULL DEFAULT '',
        image_url TEXT NOT NULL DEFAULT '',
        playback_url TEXT NOT NULL DEFAULT '',
        room_identifier TEXT NOT NULL DEFAULT '',
        live_at TEXT NOT NULL,
        end_at TEXT,
        started_detected_at TEXT NOT NULL,
        ended_detected_at TEXT,
        duration_seconds INTEGER NOT NULL DEFAULT 0,
        peak_view_count INTEGER NOT NULL DEFAULT 0,
        avg_view_count REAL NOT NULL DEFAULT 0,
        last_view_count INTEGER NOT NULL DEFAULT 0,
        sample_count INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'live',
        start_notified INTEGER NOT NULL DEFAULT 0,
        end_notified INTEGER NOT NULL DEFAULT 0,
        comment_count INTEGER NOT NULL DEFAULT 0,
        total_gift_count INTEGER NOT NULL DEFAULT 0,
        total_gold INTEGER NOT NULL DEFAULT 0,
        chat_tracked INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS view_samples (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_slug TEXT NOT NULL,
        view_count INTEGER NOT NULL,
        sampled_at TEXT NOT NULL,
        FOREIGN KEY (session_slug) REFERENCES live_sessions(slug) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS session_gift_stats (
        session_slug TEXT NOT NULL,
        gift_name TEXT NOT NULL,
        gift_count INTEGER NOT NULL DEFAULT 0,
        total_gold INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (session_slug, gift_name),
        FOREIGN KEY (session_slug) REFERENCES live_sessions(slug) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS session_gifter_stats (
        session_slug TEXT NOT NULL,
        sender_key TEXT NOT NULL,
        sender_name TEXT NOT NULL,
        total_gold INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (session_slug, sender_key),
        FOREIGN KEY (session_slug) REFERENCES live_sessions(slug) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_live_sessions_status ON live_sessions(status);
      CREATE INDEX IF NOT EXISTS idx_live_sessions_creator ON live_sessions(creator_username);
      CREATE INDEX IF NOT EXISTS idx_live_sessions_live_at ON live_sessions(live_at);
      CREATE INDEX IF NOT EXISTS idx_view_samples_slug ON view_samples(session_slug);
      CREATE INDEX IF NOT EXISTS idx_follower_snapshots_creator ON follower_snapshots(creator_username, recorded_at);
    `);

    this.ensureSessionChatColumns();
  }

  private ensureSessionChatColumns(): void {
    const columns = this.db.prepare("PRAGMA table_info(live_sessions)").all() as Array<{ name: string }>;
    const existing = new Set(columns.map((c) => c.name));
    const additions: Array<[string, string]> = [
      ["comment_count", "INTEGER NOT NULL DEFAULT 0"],
      ["total_gift_count", "INTEGER NOT NULL DEFAULT 0"],
      ["total_gold", "INTEGER NOT NULL DEFAULT 0"],
      ["chat_tracked", "INTEGER NOT NULL DEFAULT 0"]
    ];
    for (const [col, def] of additions) {
      if (!existing.has(col)) {
        this.db.exec(`ALTER TABLE live_sessions ADD COLUMN ${col} ${def};`);
      }
    }
    if (!existing.has("total_gift_count")) {
      this.db.exec(`
        UPDATE live_sessions
        SET total_gift_count = COALESCE(
          (SELECT SUM(gift_count) FROM session_gift_stats WHERE session_slug = live_sessions.slug),
          0
        )
      `);
    }
  }

  public close(): void {
    this.db.close();
  }

  public getSessionCount(): number {
    const row = this.db.prepare("SELECT COUNT(*) AS count FROM live_sessions").get() as { count: number };
    return row.count;
  }

  public recordStreamPoll(
    stream: IDNLivestream,
    nowIso = new Date().toISOString(),
    alreadyNotifiedExternally = false
  ): { isNewSession: boolean; session: LiveSessionRecord } {
    const username = (stream.creator?.username || "unknown").trim().toLowerCase();
    const creatorName = stream.creator?.name || username;
    const creatorAvatar = stream.creator?.avatar || "";
    const creatorUuid = stream.creator?.uuid || "";
    const viewCount = Math.max(0, Number(stream.view_count) || 0);
    const categoryName = stream.category?.name || "";
    const liveType = stream.live_type || "";
    const roomIdentifier = stream.room_identifier || "";
    const liveAt = stream.live_at || nowIso;

    this.db
      .prepare(`
        INSERT INTO creators (username, uuid, name, avatar, updated_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(username) DO UPDATE SET
          uuid = CASE WHEN excluded.uuid != '' THEN excluded.uuid ELSE creators.uuid END,
          name = CASE WHEN excluded.name != '' THEN excluded.name ELSE creators.name END,
          avatar = CASE WHEN excluded.avatar != '' THEN excluded.avatar ELSE creators.avatar END,
          updated_at = excluded.updated_at
      `)
      .run(username, creatorUuid, creatorName, creatorAvatar, nowIso);

    const existingRow = this.db
      .prepare("SELECT * FROM live_sessions WHERE slug = ?")
      .get(stream.slug) as RawSessionRow | undefined;

    if (!existingRow) {
      const durationSeconds = computeDurationSeconds(liveAt, nowIso);
      const startNotified = alreadyNotifiedExternally ? 1 : 0;

      this.db
        .prepare(`
          INSERT INTO live_sessions (
            slug, creator_username, creator_name, creator_avatar, title,
            category_name, live_type, image_url, playback_url, room_identifier,
            live_at, end_at, started_detected_at, ended_detected_at, duration_seconds,
            peak_view_count, avg_view_count, last_view_count, sample_count,
            status, start_notified, end_notified
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL, ?, ?, ?, ?, 1, 'live', ?, 0)
        `)
        .run(
          stream.slug,
          username,
          creatorName,
          creatorAvatar,
          stream.title || "",
          categoryName,
          liveType,
          stream.image_url || "",
          stream.playback_url || "",
          roomIdentifier,
          liveAt,
          nowIso,
          durationSeconds,
          viewCount,
          viewCount,
          viewCount,
          startNotified
        );

      this.db
        .prepare("INSERT INTO view_samples (session_slug, view_count, sampled_at) VALUES (?, ?, ?)")
        .run(stream.slug, viewCount, nowIso);

      const created = this.db
        .prepare("SELECT * FROM live_sessions WHERE slug = ?")
        .get(stream.slug) as unknown as RawSessionRow;

      return { isNewSession: !alreadyNotifiedExternally, session: mapSessionRow(created) };
    }

    const newSampleCount = existingRow.sample_count + 1;
    const newPeak = Math.max(existingRow.peak_view_count, viewCount);
    const newAvg = (existingRow.avg_view_count * existingRow.sample_count + viewCount) / newSampleCount;
    const durationSeconds = computeDurationSeconds(existingRow.live_at, nowIso);

    this.db
      .prepare(`
        UPDATE live_sessions SET
          creator_name = ?,
          creator_avatar = ?,
          title = ?,
          category_name = ?,
          live_type = ?,
          image_url = ?,
          playback_url = ?,
          room_identifier = ?,
          end_at = NULL,
          ended_detected_at = NULL,
          duration_seconds = ?,
          peak_view_count = ?,
          avg_view_count = ?,
          last_view_count = ?,
          sample_count = ?,
          status = 'live'
        WHERE slug = ?
      `)
      .run(
        creatorName,
        creatorAvatar,
        stream.title || existingRow.title,
        categoryName || existingRow.category_name,
        liveType || existingRow.live_type,
        stream.image_url || existingRow.image_url,
        stream.playback_url || existingRow.playback_url,
        roomIdentifier || existingRow.room_identifier,
        durationSeconds,
        newPeak,
        newAvg,
        viewCount,
        newSampleCount,
        stream.slug
      );

    this.db
      .prepare("INSERT INTO view_samples (session_slug, view_count, sampled_at) VALUES (?, ?, ?)")
      .run(stream.slug, viewCount, nowIso);

    const updated = this.db
      .prepare("SELECT * FROM live_sessions WHERE slug = ?")
      .get(stream.slug) as unknown as RawSessionRow;

    return {
      isNewSession: updated.start_notified === 0,
      session: mapSessionRow(updated)
    };
  }

  public markStartNotified(slug: string): void {
    this.db.prepare("UPDATE live_sessions SET start_notified = 1 WHERE slug = ?").run(slug);
  }

  public markEndNotified(slug: string): void {
    this.db.prepare("UPDATE live_sessions SET end_notified = 1 WHERE slug = ?").run(slug);
  }

  public markChatTracked(slug: string): void {
    this.db.prepare("UPDATE live_sessions SET chat_tracked = 1 WHERE slug = ?").run(slug);
  }

  public recordChatComment(slug: string): void {
    this.db
      .prepare("UPDATE live_sessions SET comment_count = comment_count + 1, chat_tracked = 1 WHERE slug = ?")
      .run(slug);
  }

  public recordChatGift(
    slug: string,
    giftName: string,
    gold: number,
    senderKey: string,
    senderName: string
  ): void {
    const safeGold = Math.max(0, Math.round(gold));
    const cleanGiftName = giftName.trim() || "Gift";
    const cleanSenderKey = senderKey.trim().toLowerCase() || "unknown";
    const cleanSenderName = senderName.trim() || "Anonim";

    this.db
      .prepare(
        "UPDATE live_sessions SET total_gold = total_gold + ?, total_gift_count = total_gift_count + 1, chat_tracked = 1 WHERE slug = ?"
      )
      .run(safeGold, slug);

    this.db
      .prepare(`
        INSERT INTO session_gift_stats (session_slug, gift_name, gift_count, total_gold)
        VALUES (?, ?, 1, ?)
        ON CONFLICT(session_slug, gift_name) DO UPDATE SET
          gift_count = gift_count + 1,
          total_gold = total_gold + excluded.total_gold
      `)
      .run(slug, cleanGiftName, safeGold);

    this.db
      .prepare(`
        INSERT INTO session_gifter_stats (session_slug, sender_key, sender_name, total_gold)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(session_slug, sender_key) DO UPDATE SET
          sender_name = excluded.sender_name,
          total_gold = total_gold + excluded.total_gold
      `)
      .run(slug, cleanSenderKey, cleanSenderName, safeGold);
  }

  public enrichSessionChatStats(session: LiveSessionRecord): LiveSessionRecord {
    if (session.commentCount == null && session.totalGiftCount == null && session.totalGold == null) {
      return session;
    }

    const giftRows = this.db
      .prepare(`
        SELECT gift_name, gift_count, total_gold
        FROM session_gift_stats
        WHERE session_slug = ?
        ORDER BY total_gold DESC, gift_count DESC, gift_name ASC
        LIMIT 5
      `)
      .all(session.slug) as Array<{ gift_name: string; gift_count: number; total_gold: number }>;

    const gifterRows = this.db
      .prepare(`
        SELECT sender_name, total_gold
        FROM session_gifter_stats
        WHERE session_slug = ?
        ORDER BY total_gold DESC, sender_name ASC
        LIMIT 5
      `)
      .all(session.slug) as Array<{ sender_name: string; total_gold: number }>;

    const topGifts: TopGiftItem[] = giftRows.map((row) => ({
      name: row.gift_name,
      count: row.gift_count,
      totalGold: row.total_gold
    }));

    const topGifters: TopGifterItem[] = gifterRows.map((row) => ({
      name: row.sender_name,
      totalGold: row.total_gold
    }));

    return {
      ...session,
      topGifts,
      topGifters
    };
  }

  public getSessionRecord(slug: string): LiveSessionRecord | null {
    const row = this.db
      .prepare("SELECT * FROM live_sessions WHERE slug = ?")
      .get(slug) as RawSessionRow | undefined;
    return row ? this.enrichSessionChatStats(mapSessionRow(row)) : null;
  }

  public endMissingSessions(activeSlugs: Set<string>, nowIso = new Date().toISOString()): LiveSessionRecord[] {
    const activeRows = this.db
      .prepare("SELECT * FROM live_sessions WHERE status = 'live'")
      .all() as unknown as RawSessionRow[];

    const endedSessions: LiveSessionRecord[] = [];

    for (const row of activeRows) {
      if (activeSlugs.has(row.slug)) {
        continue;
      }

      const endTimestamp = row.end_at || nowIso;
      const durationSeconds = Math.max(row.duration_seconds, computeDurationSeconds(row.live_at, endTimestamp));

      this.db
        .prepare(`
          UPDATE live_sessions SET
            status = 'ended',
            end_at = COALESCE(end_at, ?),
            ended_detected_at = ?,
            duration_seconds = ?
          WHERE slug = ?
        `)
        .run(endTimestamp, nowIso, durationSeconds, row.slug);

      const updated = this.db
        .prepare("SELECT * FROM live_sessions WHERE slug = ?")
        .get(row.slug) as unknown as RawSessionRow;
      endedSessions.push(this.enrichSessionChatStats(mapSessionRow(updated)));
    }

    return endedSessions;
  }

  public upsertCreatorProfile(
    profile: IDNCreator,
    nowIso = new Date().toISOString(),
    minSnapshotMinutes = 55
  ): void {
    const username = profile.username.trim().toLowerCase();
    const followerCount = profile.follower_count ?? null;
    const followingCount = profile.following_count ?? null;

    this.db
      .prepare(`
        INSERT INTO creators (username, uuid, name, avatar, short_id, follower_count, following_count, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(username) DO UPDATE SET
          uuid = excluded.uuid,
          name = excluded.name,
          avatar = excluded.avatar,
          short_id = excluded.short_id,
          follower_count = COALESCE(excluded.follower_count, creators.follower_count),
          following_count = COALESCE(excluded.following_count, creators.following_count),
          updated_at = excluded.updated_at
      `)
      .run(
        username,
        profile.uuid || "",
        profile.name || username,
        profile.avatar || "",
        profile.short_id || "",
        followerCount,
        followingCount,
        nowIso
      );

    if (followerCount === null) {
      return;
    }

    const lastSnapshot = this.db
      .prepare(`
        SELECT follower_count, recorded_at
        FROM follower_snapshots
        WHERE creator_username = ?
        ORDER BY id DESC
        LIMIT 1
      `)
      .get(username) as { follower_count: number; recorded_at: string } | undefined;

    const shouldInsertSnapshot =
      !lastSnapshot ||
      lastSnapshot.follower_count !== followerCount ||
      Date.parse(nowIso) - Date.parse(lastSnapshot.recorded_at) >= minSnapshotMinutes * 60 * 1000;

    if (shouldInsertSnapshot) {
      this.db
        .prepare(`
          INSERT INTO follower_snapshots (creator_username, follower_count, following_count, recorded_at)
          VALUES (?, ?, ?, ?)
        `)
        .run(username, followerCount, followingCount ?? 0, nowIso);
    }
  }

  public getCreatorProfiles(): CreatorProfileRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM creators ORDER BY updated_at DESC")
      .all() as Array<{
        username: string;
        uuid: string;
        name: string;
        avatar: string;
        short_id: string;
        follower_count: number | null;
        following_count: number | null;
        updated_at: string;
      }>;

    return rows.map((row) => ({
      username: row.username,
      uuid: row.uuid,
      name: row.name,
      avatar: row.avatar,
      shortId: row.short_id,
      followerCount: row.follower_count,
      followingCount: row.following_count,
      updatedAt: row.updated_at
    }));
  }

  public getLastFollowerSnapshotMap(): Map<string, string> {
    const rows = this.db
      .prepare(`
        SELECT creator_username, MAX(recorded_at) AS last_recorded_at
        FROM follower_snapshots
        GROUP BY creator_username
      `)
      .all() as Array<{ creator_username: string; last_recorded_at: string }>;

    const map = new Map<string, string>();
    for (const row of rows) {
      map.set(row.creator_username, row.last_recorded_at);
    }
    return map;
  }

  public getOverview(): DashboardOverview {
    const summaryRow = this.db
      .prepare(`
        SELECT
          COUNT(*) AS total_sessions,
          SUM(CASE WHEN status = 'live' THEN 1 ELSE 0 END) AS active_count,
          SUM(CASE WHEN status = 'ended' THEN 1 ELSE 0 END) AS ended_sessions,
          COALESCE(SUM(duration_seconds), 0) AS total_duration_seconds,
          COALESCE(MAX(peak_view_count), 0) AS highest_peak_view_count,
          COALESCE(SUM(CASE WHEN chat_tracked = 1 THEN comment_count ELSE 0 END), 0) AS total_comments,
          COALESCE(SUM(CASE WHEN chat_tracked = 1 THEN total_gift_count ELSE 0 END), 0) AS total_gift_count,
          COALESCE(SUM(CASE WHEN chat_tracked = 1 THEN total_gold ELSE 0 END), 0) AS total_gold
        FROM live_sessions
      `)
      .get() as {
        total_sessions: number;
        active_count: number | null;
        ended_sessions: number | null;
        total_duration_seconds: number;
        highest_peak_view_count: number;
        total_comments: number;
        total_gift_count: number;
        total_gold: number;
      };

    const creatorCountRow = this.db
      .prepare("SELECT COUNT(*) AS count FROM creators")
      .get() as { count: number };

    const activeSessions = (
      this.db
        .prepare("SELECT * FROM live_sessions WHERE status = 'live' ORDER BY last_view_count DESC, live_at DESC")
        .all() as unknown as RawSessionRow[]
    ).map(mapSessionRow);

    const recentSessions = (
      this.db
        .prepare("SELECT * FROM live_sessions ORDER BY live_at DESC LIMIT 20")
        .all() as unknown as RawSessionRow[]
    ).map(mapSessionRow);

    return {
      summary: {
        activeCount: summaryRow.active_count ?? 0,
        totalSessions: summaryRow.total_sessions,
        endedSessions: summaryRow.ended_sessions ?? 0,
        totalDurationSeconds: summaryRow.total_duration_seconds,
        highestPeakViewCount: summaryRow.highest_peak_view_count,
        trackedCreators: creatorCountRow.count,
        totalComments: summaryRow.total_comments,
        totalGiftCount: summaryRow.total_gift_count,
        totalGold: summaryRow.total_gold
      },
      activeSessions,
      recentSessions
    };
  }

  public getSessions(options: { status?: string; creator?: string; limit?: number } = {}): LiveSessionRecord[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (options.status === "live" || options.status === "ended") {
      conditions.push("status = ?");
      params.push(options.status);
    }

    if (options.creator && options.creator.trim() !== "") {
      conditions.push("creator_username = ?");
      params.push(options.creator.trim().toLowerCase());
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const limit = Math.min(200, Math.max(1, options.limit ?? 50));
    params.push(limit);

    const rows = this.db
      .prepare(`SELECT * FROM live_sessions ${whereClause} ORDER BY live_at DESC LIMIT ?`)
      .all(...params) as unknown as RawSessionRow[];

    return rows.map(mapSessionRow);
  }

  public getSessionDetail(slug: string): { session: LiveSessionRecord; samples: ViewSampleRecord[] } | null {
    const sessionRow = this.db
      .prepare("SELECT * FROM live_sessions WHERE slug = ?")
      .get(slug) as RawSessionRow | undefined;

    if (!sessionRow) {
      return null;
    }

    const sampleRows = this.db
      .prepare("SELECT id, session_slug, view_count, sampled_at FROM view_samples WHERE session_slug = ? ORDER BY id ASC")
      .all(slug) as Array<{ id: number; session_slug: string; view_count: number; sampled_at: string }>;

    return {
      session: this.enrichSessionChatStats(mapSessionRow(sessionRow)),
      samples: sampleRows.map((row) => ({
        id: row.id,
        sessionSlug: row.session_slug,
        viewCount: row.view_count,
        sampledAt: row.sampled_at
      }))
    };
  }

  public getCreatorsAnalytics(): CreatorAnalyticsRow[] {
    const rows = this.db
      .prepare(`
        SELECT
          c.username,
          COALESCE(NULLIF(c.name, ''), MAX(s.creator_name), c.username) AS name,
          COALESCE(NULLIF(c.avatar, ''), MAX(s.creator_avatar), '') AS avatar,
          COUNT(s.slug) AS session_count,
          COALESCE(SUM(s.duration_seconds), 0) AS total_duration_seconds,
          COALESCE(MAX(s.peak_view_count), 0) AS max_peak_view_count,
          COALESCE(AVG(NULLIF(s.avg_view_count, 0)), 0) AS avg_view_count,
          MAX(s.live_at) AS last_live_at,
          COALESCE(SUM(CASE WHEN s.chat_tracked = 1 THEN s.comment_count ELSE 0 END), 0) AS total_comments,
          COALESCE(SUM(CASE WHEN s.chat_tracked = 1 THEN s.total_gift_count ELSE 0 END), 0) AS total_gift_count,
          COALESCE(SUM(CASE WHEN s.chat_tracked = 1 THEN s.total_gold ELSE 0 END), 0) AS total_gold,
          c.follower_count
        FROM creators c
        LEFT JOIN live_sessions s ON s.creator_username = c.username
        GROUP BY c.username
        ORDER BY session_count DESC, max_peak_view_count DESC, c.follower_count DESC
      `)
      .all() as Array<{
        username: string;
        name: string;
        avatar: string;
        session_count: number;
        total_duration_seconds: number;
        max_peak_view_count: number;
        avg_view_count: number;
        last_live_at: string | null;
        total_comments: number;
        total_gift_count: number;
        total_gold: number;
        follower_count: number | null;
      }>;

    const deltaStmt = this.db.prepare(`
      SELECT follower_count
      FROM follower_snapshots
      WHERE creator_username = ?
      ORDER BY id DESC
      LIMIT 2
    `);

    return rows.map((row) => {
      const snaps = deltaStmt.all(row.username) as Array<{ follower_count: number }>;
      const followerDelta = snaps.length >= 2 ? snaps[0].follower_count - snaps[1].follower_count : null;

      return {
        username: row.username,
        name: row.name,
        avatar: row.avatar,
        sessionCount: row.session_count,
        totalDurationSeconds: row.total_duration_seconds,
        maxPeakViewCount: row.max_peak_view_count,
        avgViewCount: Math.round(row.avg_view_count),
        lastLiveAt: row.last_live_at,
        followerCount: row.follower_count,
        followerDelta,
        totalComments: row.total_comments,
        totalGiftCount: row.total_gift_count,
        totalGold: row.total_gold
      };
    });
  }

  public getAnalytics(): DashboardAnalytics {
    const allSessions = this.db
      .prepare("SELECT live_at, duration_seconds, peak_view_count, avg_view_count FROM live_sessions")
      .all() as Array<{
        live_at: string;
        duration_seconds: number;
        peak_view_count: number;
        avg_view_count: number;
      }>;

    const hourBuckets = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      sessionCount: 0,
      avgSum: 0,
      maxPeakViewCount: 0
    }));

    const dailyMap = new Map<string, DailyActivityItem>();

    for (const row of allSessions) {
      const parsed = new Date(row.live_at);
      if (Number.isNaN(parsed.getTime())) {
        continue;
      }

      const hour = parsed.getHours();
      const bucket = hourBuckets[hour];
      bucket.sessionCount += 1;
      bucket.avgSum += row.avg_view_count;
      bucket.maxPeakViewCount = Math.max(bucket.maxPeakViewCount, row.peak_view_count);

      const dateKey = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}-${String(
        parsed.getDate()
      ).padStart(2, "0")}`;

      const existingDay = dailyMap.get(dateKey);
      if (existingDay) {
        existingDay.sessionCount += 1;
        existingDay.totalDurationSeconds += row.duration_seconds;
        existingDay.maxPeakViewCount = Math.max(existingDay.maxPeakViewCount, row.peak_view_count);
      } else {
        dailyMap.set(dateKey, {
          date: dateKey,
          sessionCount: 1,
          totalDurationSeconds: row.duration_seconds,
          maxPeakViewCount: row.peak_view_count
        });
      }
    }

    const hourlyPrimeTime: HourlyDistributionItem[] = hourBuckets.map((b) => ({
      hour: b.hour,
      sessionCount: b.sessionCount,
      avgViewCount: b.sessionCount > 0 ? Math.round(b.avgSum / b.sessionCount) : 0,
      maxPeakViewCount: b.maxPeakViewCount
    }));

    const dailyCalendar = Array.from(dailyMap.values())
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 30);

    const recentSnapshotsRows = this.db
      .prepare(`
        SELECT id, creator_username, follower_count, following_count, recorded_at
        FROM follower_snapshots
        ORDER BY id DESC
        LIMIT 30
      `)
      .all() as Array<{
        id: number;
        creator_username: string;
        follower_count: number;
        following_count: number;
        recorded_at: string;
      }>;

    const recentFollowerSnapshots: FollowerSnapshotRecord[] = recentSnapshotsRows.map((row) => ({
      id: row.id,
      creatorUsername: row.creator_username,
      followerCount: row.follower_count,
      followingCount: row.following_count,
      recordedAt: row.recorded_at
    }));

    return {
      hourlyPrimeTime,
      dailyCalendar,
      creatorLeaderboard: this.getCreatorsAnalytics(),
      recentFollowerSnapshots
    };
  }
}
