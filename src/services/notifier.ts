import fs from "node:fs";
import path from "node:path";
import type { AppConfig, IDNLivestream } from "../types.js";
import { fetchActiveLivestreams } from "./idn.js";
import { sendDiscordWebhook } from "./discord.js";

const CACHE_FILE = path.resolve(process.cwd(), "cache.json");

export class NotifierCoordinator {
  private activeSlugs: Set<string> = new Set();
  private isProcessing = false;

  constructor() {
    this.loadCache();
  }

  private loadCache(): void {
    if (fs.existsSync(CACHE_FILE)) {
      try {
        const raw = fs.readFileSync(CACHE_FILE, "utf-8");
        const list = JSON.parse(raw);
        if (Array.isArray(list)) {
          this.activeSlugs = new Set(list);
          console.log(`[Cache] Memuat ${this.activeSlugs.size} sesi live tersimpan dari cache.json`);
        }
      } catch (err) {
        console.warn("[Cache] Gagal membaca cache.json:", (err as Error).message);
      }
    }
  }

  private saveCache(): void {
    try {
      fs.writeFileSync(CACHE_FILE, JSON.stringify(Array.from(this.activeSlugs), null, 2), "utf-8");
    } catch (err) {
      console.warn("[Cache] Gagal menyimpan cache.json:", (err as Error).message);
    }
  }

  public async check(config: AppConfig): Promise<void> {
    if (this.isProcessing) {
      console.log("[Notifier] Pemeriksaan sebelumnya masih berlangsung, melewati siklus ini.");
      return;
    }

    this.isProcessing = true;

    try {
      const streams = await fetchActiveLivestreams();
      const currentActiveSlugs = new Set<string>();

      const targetList = config.targetStreamers;
      const isTargetMode = targetList.length > 0;

      for (const stream of streams) {
        currentActiveSlugs.add(stream.slug);
        const streamerUsername = (stream.creator?.username || "").toLowerCase();

        // Jika ada targetStreamers, filter hanya streamer yang cocok
        if (isTargetMode && !targetList.includes(streamerUsername)) {
          continue;
        }

        // Pengecekan deduplikasi: jika slug belum ada di activeSlugs, kirim notifikasi
        if (!this.activeSlugs.has(stream.slug)) {
          console.log(`[Notifier] Live baru terdeteksi: ${stream.creator?.name} (@${streamerUsername})`);
          
          if (config.webhookUrl) {
            await sendDiscordWebhook(config.webhookUrl, stream, config.mentionRole);
            // Delay 1 detik untuk menghindari Discord webhook burst rate limit
            await new Promise((resolve) => setTimeout(resolve, 1000));
          } else {
            console.log(`[Notifier] Webhook URL belum diisi. Simulasi notifikasi untuk: ${stream.title}`);
          }

          this.activeSlugs.add(stream.slug);
        }
      }

      // Bersihkan slug yang sudah tidak aktif di siaran IDN Live saat ini
      for (const slug of Array.from(this.activeSlugs)) {
        if (!currentActiveSlugs.has(slug)) {
          console.log(`[Notifier] Siaran telah berakhir untuk slug: ${slug}`);
          this.activeSlugs.delete(slug);
        }
      }

      this.saveCache();
    } catch (error) {
      console.error("[Notifier] Terjadi kesalahan dalam siklus pemeriksaan:", (error as Error).message);
    } finally {
      this.isProcessing = false;
    }
  }
}
