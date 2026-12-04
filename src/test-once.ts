import { loadConfig } from "./config.js";
import { NotifierCoordinator } from "./services/notifier.js";
import { TrackerStorage } from "./services/storage.js";

async function testOnce() {
  console.log("[Test] Memulai pengujian satu siklus (single-run test)...");
  const config = loadConfig();
  console.log("[Test] Config dimuat:", {
    hasWebhook: Boolean(config.webhookUrl),
    pollInterval: config.pollIntervalSeconds,
    targetStreamers: config.targetStreamers,
    notifyOnEnd: config.notifyOnEnd,
    dbPath: config.dbPath
  });

  const storage = new TrackerStorage(config.dbPath);
  const coordinator = new NotifierCoordinator(storage);
  try {
    await coordinator.check(config);
    console.log("[Test] Siklus pemeriksaan selesai dengan sukses.");
  } finally {
    coordinator.stop();
    storage.close();
  }
}

testOnce().catch((err) => {
  console.error("[Test Error]", err);
  process.exit(1);
});
