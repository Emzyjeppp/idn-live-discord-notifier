import { loadConfig } from "./config.js";
import { NotifierCoordinator } from "./services/notifier.js";

async function testOnce() {
  console.log("[Test] Memulai pengujian satu siklus (single-run test)...");
  const config = loadConfig();
  console.log("[Test] Config dimuat:", {
    hasWebhook: Boolean(config.webhookUrl),
    pollInterval: config.pollIntervalSeconds,
    targetStreamers: config.targetStreamers
  });

  const coordinator = new NotifierCoordinator();
  await coordinator.check(config);
  console.log("[Test] Siklus pemeriksaan selesai dengan sukses.");
}

testOnce().catch((err) => {
  console.error("[Test Error]", err);
  process.exit(1);
});
