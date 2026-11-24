import { loadConfig } from "./config.js";
import { NotifierCoordinator } from "./services/notifier.js";

async function main() {
  console.log("==========================================");
  console.log("IDN Live Discord Notifier");
  console.log("==========================================");

  const config = loadConfig();

  if (!config.webhookUrl) {
    console.warn("[Peringatan] DISCORD_WEBHOOK_URL belum diatur di file .env");
    console.warn("Bot akan tetap memantau siaran, namun pengiriman webhook Discord tidak dapat dijalankan sampai URL diisi.");
  } else {
    console.log("[Info] Discord Webhook URL terdeteksi.");
  }

  if (config.targetStreamers.length > 0) {
    console.log(`[Info] Memantau ${config.targetStreamers.length} target streamer:`, config.targetStreamers.join(", "));
  } else {
    console.log("[Info] Mode pantau semua: Bot akan mengirimkan notifikasi untuk semua siaran aktif di IDN Live.");
  }

  console.log(`[Info] Interval pemeriksaan: setiap ${config.pollIntervalSeconds} detik.`);

  const coordinator = new NotifierCoordinator();

  // Jalankan pemeriksaan pertama saat mulai
  console.log("[Info] Memulai pemeriksaan awal...");
  await coordinator.check(config);

  // Jadwalkan polling interval
  const interval = setInterval(() => {
    coordinator.check(config);
  }, config.pollIntervalSeconds * 1000);

  // Tangani graceful shutdown
  const shutdown = () => {
    console.log("\n[Info] Menerima sinyal berhenti, menghentikan polling loop...");
    clearInterval(interval);
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error("[Fatal Error]", err);
  process.exit(1);
});
