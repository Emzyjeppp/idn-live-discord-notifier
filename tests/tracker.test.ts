import assert from "node:assert/strict";
import http from "node:http";
import { describe, it } from "node:test";
import { loadConfig } from "../src/config.js";
import { createDashboardRequestHandler } from "../src/services/dashboard.js";
import { buildEndLiveEmbed, buildLiveEmbed, formatDuration } from "../src/services/discord.js";
import { NotifierCoordinator } from "../src/services/notifier.js";
import { TrackerStorage } from "../src/services/storage.js";
import type { AppConfig, IDNLivestream, LiveSessionRecord } from "../src/types.js";

function makeStream(overrides: Partial<IDNLivestream> = {}): IDNLivestream {
  return {
    slug: "test-stream-001",
    title: "Latihan Malam",
    image_url: "https://example.com/cover.jpg",
    view_count: 100,
    playback_url: "https://example.com/live.m3u8",
    room_identifier: "room-123",
    status: "live",
    live_at: "2026-12-01T13:00:00.000Z",
    category: { name: "JKT48", slug: "jkt48" },
    creator: {
      uuid: "uuid-1",
      username: "jkt48_lana",
      name: "Lana JKT48",
      avatar: "https://example.com/avatar.jpg"
    },
    ...overrides
  };
}

function makeConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    webhookUrl: "https://discord.com/api/webhooks/test/token",
    pollIntervalSeconds: 60,
    targetStreamers: ["jkt48_lana"],
    mentionRole: "",
    notifyOnEnd: true,
    dbPath: ":memory:",
    dashboardEnabled: false,
    dashboardPort: 0,
    dashboardHost: "127.0.0.1",
    profileSyncMinutes: 60,
    ...overrides
  };
}

describe("TrackerStorage & Analytics", () => {
  it("melacak peak viewers, rata-rata viewers, sampel, dan durasi saat stream selesai", () => {
    const storage = new TrackerStorage(":memory:");
    try {
      const s1 = storage.recordStreamPoll(
        makeStream({ view_count: 100 }),
        "2026-12-01T13:05:00.000Z"
      );
      assert.equal(s1.isNewSession, true);

      const s2 = storage.recordStreamPoll(
        makeStream({ view_count: 250 }),
        "2026-12-01T13:10:00.000Z"
      );
      assert.equal(s2.isNewSession, true); // startNotified belum ditandai

      storage.markStartNotified("test-stream-001");
      const s3 = storage.recordStreamPoll(
        makeStream({ view_count: 150 }),
        "2026-12-01T13:15:00.000Z"
      );
      assert.equal(s3.isNewSession, false);
      assert.equal(s3.session.peakViewCount, 250);
      assert.equal(s3.session.avgViewCount, 167);
      assert.equal(s3.session.sampleCount, 3);

      const ended = storage.endMissingSessions(new Set(), "2026-12-01T13:30:00.000Z");
      assert.equal(ended.length, 1);
      assert.equal(ended[0].status, "ended");
      assert.equal(ended[0].durationSeconds, 1800);
      assert.equal(ended[0].peakViewCount, 250);

      const detail = storage.getSessionDetail("test-stream-001");
      assert.ok(detail);
      assert.equal(detail.samples.length, 3);
      assert.deepEqual(
        detail.samples.map((x) => x.viewCount),
        [100, 250, 150]
      );
    } finally {
      storage.close();
    }
  });

  it("mencatat snapshot follower dan menghitung delta pertumbuhan", () => {
    const storage = new TrackerStorage(":memory:");
    try {
      storage.upsertCreatorProfile(
        {
          uuid: "uuid-1",
          username: "jkt48_lana",
          name: "Lana JKT48",
          avatar: "https://example.com/avatar.jpg",
          follower_count: 1200,
          following_count: 10,
          short_id: "lana01"
        },
        "2026-12-01T10:00:00.000Z"
      );

      storage.upsertCreatorProfile(
        {
          uuid: "uuid-1",
          username: "jkt48_lana",
          name: "Lana JKT48",
          avatar: "https://example.com/avatar.jpg",
          follower_count: 1245,
          following_count: 10,
          short_id: "lana01"
        },
        "2026-12-01T11:00:00.000Z"
      );

      const analytics = storage.getAnalytics();
      assert.equal(analytics.creatorLeaderboard.length, 1);
      assert.equal(analytics.creatorLeaderboard[0].followerCount, 1245);
      assert.equal(analytics.creatorLeaderboard[0].followerDelta, 45);
    } finally {
      storage.close();
    }
  });
});

describe("NotifierCoordinator", () => {
  it("mengirim notifikasi start sekali, mencegah duplikasi, lalu mengirim ringkasan end-live", async () => {
    const storage = new TrackerStorage(":memory:");
    let currentStreams: IDNLivestream[] = [makeStream({ view_count: 120 })];
    const startCalls: string[] = [];
    const endCalls: LiveSessionRecord[] = [];
    let profileCalls = 0;

    try {
      const coordinator = new NotifierCoordinator(storage, {
        fetchStreams: async () => currentStreams,
        fetchProfile: async (username) => {
          profileCalls += 1;
          return {
            uuid: "uuid-1",
            username,
            name: "Lana JKT48",
            avatar: "",
            follower_count: 500,
            following_count: 5
          };
        },
        notifyStart: async (_url, stream) => {
          startCalls.push(stream.slug);
          return true;
        },
        notifyEnd: async (_url, session) => {
          endCalls.push(session);
          return true;
        },
        legacyCacheFile: null
      });

      const cfg = makeConfig();

      await coordinator.check(cfg, "2026-12-01T13:01:00.000Z");
      assert.deepEqual(startCalls, ["test-stream-001"]);
      assert.equal(endCalls.length, 0);
      assert.equal(profileCalls, 1);

      // Siklus 2: masih live dengan viewers lebih tinggi -> tidak spam start, tapi peak terupdate
      currentStreams = [makeStream({ view_count: 340 })];
      await coordinator.check(cfg, "2026-12-01T13:02:00.000Z");
      assert.deepEqual(startCalls, ["test-stream-001"]);
      assert.equal(profileCalls, 1); // masih dalam interval 60 menit

      // Siklus 3: siaran selesai -> kirim ringkasan end-live
      currentStreams = [];
      await coordinator.check(cfg, "2026-12-01T13:20:00.000Z");
      assert.equal(endCalls.length, 1);
      assert.equal(endCalls[0].peakViewCount, 340);
      assert.equal(endCalls[0].durationSeconds, 1200);
    } finally {
      storage.close();
    }
  });
});

describe("Discord Embeds & Dashboard HTTP Server", () => {
  it("memformat durasi dan embed start/end dengan benar", () => {
    assert.equal(formatDuration(3665), "1j 1m 5d");
    assert.equal(formatDuration(90), "1m 30d");

    const liveEmbed = buildLiveEmbed(makeStream({ view_count: 210 }));
    assert.equal(liveEmbed.title, "Latihan Malam");
    assert.ok(liveEmbed.fields?.some((f) => f.name === "Kategori" && f.value === "JKT48"));

    const endEmbed = buildEndLiveEmbed({
      slug: "test-stream-001",
      creatorUsername: "jkt48_lana",
      creatorName: "Lana JKT48",
      creatorAvatar: "",
      title: "Latihan Malam",
      categoryName: "JKT48",
      liveType: "",
      imageUrl: "",
      playbackUrl: "",
      roomIdentifier: "",
      liveAt: "2026-12-01T13:00:00.000Z",
      endAt: "2026-12-01T14:00:00.000Z",
      startedDetectedAt: "2026-12-01T13:00:10.000Z",
      endedDetectedAt: "2026-12-01T14:00:00.000Z",
      durationSeconds: 3600,
      peakViewCount: 500,
      avgViewCount: 300,
      lastViewCount: 250,
      sampleCount: 60,
      status: "ended",
      startNotified: true,
      endNotified: false
    });
    assert.equal(endEmbed.title, "[Selesai] Latihan Malam");
    assert.ok(endEmbed.fields?.some((f) => f.name === "Durasi" && f.value === "1j 0m 0d"));
    assert.ok(endEmbed.fields?.some((f) => f.name === "Peak Viewers" && f.value === "500"));
  });

  it("melayani endpoint API dan halaman HTML dashboard", async () => {
    const storage = new TrackerStorage(":memory:");
    storage.recordStreamPoll(makeStream({ view_count: 180 }), "2026-12-01T13:05:00.000Z");

    const server = http.createServer(createDashboardRequestHandler(storage));
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));

    try {
      const address = server.address();
      assert.ok(address && typeof address !== "string");
      const baseUrl = `http://127.0.0.1:${address.port}`;

      const htmlRes = await fetch(`${baseUrl}/`);
      assert.equal(htmlRes.status, 200);
      const htmlText = await htmlRes.text();
      assert.match(htmlText, /IDN Live Tracker/);

      const overviewRes = await fetch(`${baseUrl}/api/overview`);
      assert.equal(overviewRes.status, 200);
      const overview = (await overviewRes.json()) as { summary: { activeCount: number } };
      assert.equal(overview.summary.activeCount, 1);

      const detailRes = await fetch(`${baseUrl}/api/sessions/test-stream-001`);
      assert.equal(detailRes.status, 200);

      const notFoundRes = await fetch(`${baseUrl}/api/sessions/tidak-ada`);
      assert.equal(notFoundRes.status, 404);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      storage.close();
    }
  });

  it("otomatis memakai PORT dan host 0.0.0.0 saat dijalankan di platform seperti Railway", () => {
    const prevPort = process.env.PORT;
    const prevDashPort = process.env.DASHBOARD_PORT;
    const prevDashHost = process.env.DASHBOARD_HOST;
    try {
      process.env.PORT = "8080";
      delete process.env.DASHBOARD_PORT;
      delete process.env.DASHBOARD_HOST;

      const cfg = loadConfig();
      assert.equal(cfg.dashboardPort, 8080);
      assert.equal(cfg.dashboardHost, "0.0.0.0");
    } finally {
      if (prevPort === undefined) delete process.env.PORT;
      else process.env.PORT = prevPort;
      if (prevDashPort === undefined) delete process.env.DASHBOARD_PORT;
      else process.env.DASHBOARD_PORT = prevDashPort;
      if (prevDashHost === undefined) delete process.env.DASHBOARD_HOST;
      else process.env.DASHBOARD_HOST = prevDashHost;
    }
  });
});
