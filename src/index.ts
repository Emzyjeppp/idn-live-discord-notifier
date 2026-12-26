import { loadConfig } from "./config.js";
import { startCloudflareTunnel } from "./services/cloudflare-tunnel.js";
import { startDashboardServer } from "./services/dashboard.js";
import { Jkt48ConnectService, type Jkt48ConnectPodiumEntry } from "./services/jkt48connect.js";
import { Jkt48ConnectAutomation } from "./services/jkt48connect-automation.js";
import { sendDiscordEndLiveWebhook } from "./services/discord.js";
import { NotifierCoordinator } from "./services/notifier.js";
import { TrackerStorage } from "./services/storage.js";

async function main() {
  console.log("==========================================");
  console.log("IDN Live Discord Notifier & Analytics");
  console.log("==========================================");

  const config = loadConfig();
  const stopCloudflareTunnel = await startCloudflareTunnel(config.dbPath);

  if (!config.webhookUrl) {
    console.warn("[Peringatan] DISCORD_WEBHOOK_URL belum diatur di file .env");
    console.warn("Bot akan tetap memantau dan merekam data, namun pengiriman webhook Discord disimulasikan di log.");
  } else {
    console.log("[Info] Discord Webhook URL terdeteksi.");
  }

  if (config.targetStreamers.length > 0) {
    console.log(`[Info] Memantau ${config.targetStreamers.length} target streamer:`, config.targetStreamers.join(", "));
  } else {
    console.log("[Info] Mode pantau semua: Bot akan memantau semua siaran aktif di IDN Live.");
  }

  console.log(`[Info] Interval polling: ${config.pollIntervalSeconds} detik | Notifikasi end-live: ${config.notifyOnEnd ? "aktif" : "nonaktif"}.`);
  console.log(`[Info] SQLite tracker database: ${config.dbPath}`);

  const storage = new TrackerStorage(config.dbPath);
  const jkt48Connect = config.jkt48ConnectApiKey
    ? new Jkt48ConnectService(config.jkt48ConnectApiKey, config.targetStreamers)
    : undefined;
  const automation = jkt48Connect && config.webhookUrl
    ? new Jkt48ConnectAutomation(jkt48Connect, config.webhookUrl, config.dbPath)
    : undefined;
  const coordinator = new NotifierCoordinator(storage, {
    notifyEnd: async (webhookUrl, session) => {
      let podium: Jkt48ConnectPodiumEntry[] = [];
      if (jkt48Connect) {
        try {
          podium = await jkt48Connect.getPodiumEntries(session.slug, "idn");
        } catch (error) {
          console.warn("[JKT48Connect] Podium tidak tersedia untuk ringkasan ini:", error instanceof Error ? error.message : "Request gagal");
        }
      }
      return sendDiscordEndLiveWebhook(webhookUrl, session, podium);
    }
  });
  console.log(`[Info] Integrasi JKT48Connect: ${jkt48Connect ? "aktif" : "nonaktif (API key belum diatur)"}.`);
  if (automation) {
    automation.start();
    console.log("[Info] Feed sosial dan pengingat JKT48Connect aktif (cache/deduplikasi persisten).");
  }
  const dashboardServer = config.dashboardEnabled ? startDashboardServer(storage, config, jkt48Connect) : null;

  console.log("[Info] Memulai pemeriksaan awal...");
  await coordinator.check(config);

  const interval = setInterval(() => {
    coordinator.check(config);
  }, config.pollIntervalSeconds * 1000);

  const shutdown = () => {
    console.log("\n[Info] Menerima sinyal berhenti, menutup layanan...");
    clearInterval(interval);
    coordinator.stop();
    automation?.stop();
    if (dashboardServer) {
      dashboardServer.close();
    }
    stopCloudflareTunnel();
    storage.close();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("[Fatal Error]", err);
  process.exit(1);
});
