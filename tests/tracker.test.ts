import assert from "node:assert/strict";
import http from "node:http";
import { describe, it } from "node:test";
import { loadConfig } from "../src/config.js";
import { parseIdnChatEvent } from "../src/services/chatroom.js";
import { createDashboardRequestHandler } from "../src/services/dashboard.js";
import {
  buildEndLiveEmbed,
  buildLiveEmbed,
  formatDuration,
  formatLongDuration,
  formatWibDateTime
} from "../src/services/discord.js";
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

  it("mencatat komentar, total gold, top 5 gift, dan top 5 gifter di SQLite", () => {
    const storage = new TrackerStorage(":memory:");
    try {
      storage.recordStreamPoll(makeStream({ slug: "chat-stream-1" }), "2026-12-01T13:05:00.000Z");

      // Sebelum chat_tracked aktif, stats bernilai null
      const untracked = storage.getSessionRecord("chat-stream-1");
      assert.equal(untracked?.commentCount, null);
      assert.equal(untracked?.totalGold, null);

      storage.markChatTracked("chat-stream-1");
      storage.recordChatComment("chat-stream-1");
      storage.recordChatComment("chat-stream-1");
      storage.recordChatGift("chat-stream-1", "Pocong", 99, "u1", "Yosua");
      storage.recordChatGift("chat-stream-1", "ELIN", 20, "u2", "Ade No");
      storage.recordChatGift("chat-stream-1", "ELIN", 20, "u2", "Ade No Updated");
      storage.recordChatGift("chat-stream-1", "Tumpeng", 60, "u3", "Fa jr.");
      storage.recordChatGift("chat-stream-1", "Kupu-Kupu", 18, "u4", "Wana D.");
      storage.recordChatGift("chat-stream-1", "Mawar", 5, "u5", "User 5");
      storage.recordChatGift("chat-stream-1", "Kopi", 2, "u6", "User 6");

      const ended = storage.endMissingSessions(new Set(), "2026-12-01T13:30:00.000Z");
      assert.equal(ended.length, 1);
      assert.equal(ended[0].commentCount, 2);
      assert.equal(ended[0].totalGold, 224);
      assert.equal(ended[0].topGifts?.length, 5);
      assert.deepEqual(ended[0].topGifts?.[0], { name: "Pocong", count: 1, totalGold: 99 });
      assert.deepEqual(ended[0].topGifts?.[2], { name: "ELIN", count: 2, totalGold: 40 });
      assert.equal(ended[0].topGifters?.length, 5);
      assert.deepEqual(ended[0].topGifters?.[0], { name: "Yosua", totalGold: 99 });
      assert.deepEqual(ended[0].topGifters?.[2], { name: "Ade No Updated", totalGold: 40 });
    } finally {
      storage.close();
    }
  });
});

describe("Chatroom IRC Parser", () => {
  it("mem-parsing komentar IDNLoki dan gift IDNOdin dengan validasi room", () => {
    const channel = "#arn:aws:ivschat:us-east-1:050891932989:room/testRoom";

    const chatLine = `@time=2026-12-04T03:00:00Z :IDNLoki!bot@idn.app PRIVMSG ${channel} :{"room_id":"test-stream-001","user":{"name":"Budi","username":"budi"},"chat":{"id":"c1","message":"halo"}}`;
    assert.deepEqual(parseIdnChatEvent(chatLine, "test-stream-001", channel), {
      kind: "comment",
      chatId: "c1"
    });

    const pinnedLine = `:IDNOdin!bot@idn.app PRIVMSG ${channel} :{"room_id":"test-stream-001","user":{"name":"Host"},"chat":{"id":"c1","pinned":true,"message":"halo"}}`;
    assert.equal(parseIdnChatEvent(pinnedLine, "test-stream-001", channel), null);

    const giftLine = `:IDNOdin!bot@idn.app PRIVMSG ${channel} :{"room_id":"test-stream-001","user":{"uuid":"u-99","name":"Yosua","username":"yosua"},"gift":{"name":"Pocong","gold":99}}`;
    assert.deepEqual(parseIdnChatEvent(giftLine, "test-stream-001", channel), {
      kind: "gift",
      giftName: "Pocong",
      gold: 99,
      senderKey: "u-99",
      senderName: "Yosua"
    });

    const wrongRoomLine = `:IDNOdin!bot@idn.app PRIVMSG ${channel} :{"room_id":"other-stream","user":{"name":"Yosua"},"gift":{"name":"Pocong","gold":99}}`;
    assert.equal(parseIdnChatEvent(wrongRoomLine, "test-stream-001", channel), null);
  });
});

describe("NotifierCoordinator", () => {
  it("mengirim notifikasi start sekali, mencegah duplikasi, lalu mengirim ringkasan end-live", async () => {
    const storage = new TrackerStorage(":memory:");
    let currentStreams: IDNLivestream[] = [makeStream({ view_count: 120 })];
    const startCalls: string[] = [];
    const endCalls: LiveSessionRecord[] = [];
    const trackedRooms = new Set<string>();
    const startedRooms: string[] = [];
    const stoppedRooms: string[] = [];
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
        fetchChatRoomId: async () => "arn:aws:ivschat:us-east-1:050891932989:room/mockRoom",
        chatTracker: {
          isTracking: (slug) => trackedRooms.has(slug),
          startTracking: (slug, roomId) => {
            trackedRooms.add(slug);
            startedRooms.push(`${slug}:${roomId}`);
            storage.markChatTracked(slug);
          },
          stopTracking: (slug) => {
            trackedRooms.delete(slug);
            stoppedRooms.push(slug);
          },
          closeAll: () => trackedRooms.clear()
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
      assert.deepEqual(startedRooms, ["test-stream-001:arn:aws:ivschat:us-east-1:050891932989:room/mockRoom"]);
      assert.equal(endCalls.length, 0);
      assert.equal(profileCalls, 1);

      // Simulasi event chatroom masuk selama stream berlangsung
      storage.recordChatComment("test-stream-001");
      storage.recordChatGift("test-stream-001", "Tumpeng", 60, "u1", "Yosua");

      // Siklus 2: masih live dengan viewers lebih tinggi -> tidak spam start, tapi peak terupdate
      currentStreams = [makeStream({ view_count: 340 })];
      await coordinator.check(cfg, "2026-12-01T13:02:00.000Z");
      assert.deepEqual(startCalls, ["test-stream-001"]);
      assert.equal(startedRooms.length, 1);
      assert.equal(profileCalls, 1); // masih dalam interval 60 menit

      // Siklus 3: siaran selesai -> hentikan tracker & kirim ringkasan end-live lengkap
      currentStreams = [];
      await coordinator.check(cfg, "2026-12-01T13:20:00.000Z");
      assert.deepEqual(stoppedRooms, ["test-stream-001"]);
      assert.equal(endCalls.length, 1);
      assert.equal(endCalls[0].peakViewCount, 340);
      assert.equal(endCalls[0].durationSeconds, 1200);
      assert.equal(endCalls[0].commentCount, 1);
      assert.equal(endCalls[0].totalGold, 60);
      assert.deepEqual(endCalls[0].topGifts, [{ name: "Tumpeng", count: 1, totalGold: 60 }]);
      assert.deepEqual(endCalls[0].topGifters, [{ name: "Yosua", totalGold: 60 }]);
    } finally {
      storage.close();
    }
  });
});

describe("Discord Embeds & Dashboard HTTP Server", () => {
  it("memformat durasi dan embed start/end dengan benar", () => {
    assert.equal(formatDuration(3665), "1j 1m 5d");
    assert.equal(formatDuration(90), "1m 30d");
    assert.equal(formatLongDuration(4260), "1 jam 11 menit 0 detik");
    assert.equal(formatLongDuration(90), "1 menit 30 detik");
    assert.equal(formatWibDateTime("2026-12-02T14:09:00.000Z"), "Rab, 2 Des 26 \u2022 21:09 WIB");

    const liveEmbed = buildLiveEmbed(makeStream({ view_count: 210 }));
    assert.equal(liveEmbed.title, "Latihan Malam");
    assert.ok(liveEmbed.fields?.some((f) => f.name === "Kategori" && f.value === "JKT48"));

    const baseEndSession: LiveSessionRecord = {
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
      liveAt: "2026-12-02T14:09:00.000Z",
      endAt: "2026-12-02T15:20:00.000Z",
      startedDetectedAt: "2026-12-02T14:09:10.000Z",
      endedDetectedAt: "2026-12-02T15:20:00.000Z",
      durationSeconds: 4260,
      peakViewCount: 3156,
      avgViewCount: 1800,
      lastViewCount: 1500,
      sampleCount: 71,
      status: "ended",
      startNotified: true,
      endNotified: false
    };

    const endEmbed = buildEndLiveEmbed(baseEndSession);
    assert.equal(endEmbed.title, "\u{1F4CA} Ringkasan Live IDN Live \u2014 Lana JKT48");
    assert.ok(endEmbed.fields?.some((f) => f.name === "\u25B6\uFE0F Mulai" && f.value === "Rab, 2 Des 26 \u2022 21:09 WIB"));
    assert.ok(endEmbed.fields?.some((f) => f.name === "\u23F9\uFE0F Selesai" && f.value === "Rab, 2 Des 26 \u2022 22:20 WIB"));
    assert.ok(endEmbed.fields?.some((f) => f.name === "\u23F3 Durasi" && f.value === "1 jam 11 menit 0 detik"));
    assert.ok(endEmbed.fields?.some((f) => f.name === "\u{1F440} Penonton" && f.value === "3.156"));
    assert.ok(endEmbed.fields?.some((f) => f.name === "\u{1F4AC} Komentar" && f.value === "-"));
    assert.ok(endEmbed.fields?.some((f) => f.name === "\u{1F4B0} Total Gold" && f.value === "-"));
    assert.equal(endEmbed.fields?.some((f) => f.name === "\u{1F381} Top Gift"), false);

    const fullEndEmbed = buildEndLiveEmbed({
      ...baseEndSession,
      creatorName: "Elin",
      commentCount: 1129,
      totalGold: 485,
      topGifts: [
        { name: "Pocong", count: 1, totalGold: 99 },
        { name: "ELIN", count: 3, totalGold: 60 },
        { name: "Tumpeng", count: 1, totalGold: 60 },
        { name: "Kupu-Kupu", count: 2, totalGold: 36 },
        { name: "Semangat kak", count: 5, totalGold: 35 }
      ],
      topGifters: [
        { name: "Yosua", totalGold: 100 },
        { name: "dagdigdugdeerr .", totalGold: 99 },
        { name: "Ade No", totalGold: 51 },
        { name: "Fa jr.", totalGold: 49 },
        { name: "Wana D.", totalGold: 43 }
      ]
    });
    assert.equal(fullEndEmbed.title, "\u{1F4CA} Ringkasan Live IDN Live \u2014 Elin");
    assert.ok(fullEndEmbed.fields?.some((f) => f.name === "\u{1F4AC} Komentar" && f.value === "1.129"));
    assert.ok(fullEndEmbed.fields?.some((f) => f.name === "\u{1F4B0} Total Gold" && f.value === "485G \u2248 Rp808.010"));
    const topGiftField = fullEndEmbed.fields?.find((f) => f.name === "\u{1F381} Top Gift");
    assert.ok(topGiftField);
    assert.ok(topGiftField.value.includes("Pocong \u00d71 \u2014 99G"));
    const topGifterField = fullEndEmbed.fields?.find((f) => f.name === "\u{1F451} Top Gifter");
    assert.ok(topGifterField);
    assert.ok(topGifterField.value.includes("\u{1F947} Yosua \u2014 100G"));
    assert.ok(topGifterField.value.includes("4. Fa jr. \u2014 49G"));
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
