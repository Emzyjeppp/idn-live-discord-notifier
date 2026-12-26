import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

const restartDelayMs = 5000;

async function getCloudflaredPath(dbPath: string): Promise<string> {
  if (process.platform !== "linux") {
    throw new Error("Cloudflare Tunnel connector ini hanya disiapkan untuk Linux.");
  }

  const asset = process.arch === "arm64" ? "cloudflared-linux-arm64" : "cloudflared-linux-amd64";
  if (process.arch !== "arm64" && process.arch !== "x64") {
    throw new Error(`Arsitektur ${process.arch} belum didukung untuk cloudflared.`);
  }

  const binaryPath = path.join(path.dirname(dbPath), "cloudflared");
  try {
    await fs.access(binaryPath);
    await fs.chmod(binaryPath, 0o700);
    return binaryPath;
  } catch {
    // Download the official standalone binary into the persistent data directory.
  }

  await fs.mkdir(path.dirname(binaryPath), { recursive: true });
  const url = `https://github.com/cloudflare/cloudflared/releases/latest/download/${asset}`;
  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok) {
    throw new Error(`Unduhan cloudflared gagal (HTTP ${response.status}).`);
  }

  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.byteLength < 10_000_000) {
    throw new Error("Unduhan cloudflared terlalu kecil dan tidak terlihat seperti binary yang valid.");
  }

  await fs.writeFile(binaryPath, bytes, { mode: 0o700 });
  await fs.chmod(binaryPath, 0o700);
  return binaryPath;
}

export async function startCloudflareTunnel(dbPath: string): Promise<() => void> {
  const token = process.env.CLOUDFLARED_TUNNEL_TOKEN?.trim();
  if (!token) {
    return () => undefined;
  }

  let binaryPath: string;
  try {
    binaryPath = await getCloudflaredPath(dbPath);
  } catch (error) {
    console.error("[Cloudflare Tunnel] Connector tidak dapat disiapkan:", (error as Error).message);
    return () => undefined;
  }

  let stopped = false;
  let child: ChildProcess | null = null;
  let restartTimer: NodeJS.Timeout | null = null;

  const scheduleRestart = () => {
    if (stopped || restartTimer) return;
    restartTimer = setTimeout(() => {
      restartTimer = null;
      launch();
    }, restartDelayMs);
  };

  const launch = () => {
    if (stopped) return;
    console.log("[Cloudflare Tunnel] Menjalankan connector.");
    const tunnelEnv: NodeJS.ProcessEnv = {};
    for (const name of ["PATH", "HOME", "TMPDIR", "TMP", "TEMP", "SSL_CERT_FILE", "SSL_CERT_DIR", "LANG", "LC_ALL"]) {
      const value = process.env[name];
      if (value) tunnelEnv[name] = value;
    }

    child = spawn(binaryPath, ["tunnel", "run", "--token", token], {
      stdio: "inherit",
      env: tunnelEnv
    });
    child.once("error", (error) => {
      console.error("[Cloudflare Tunnel] Connector gagal dijalankan:", error.message);
      scheduleRestart();
    });
    child.once("exit", (code, signal) => {
      child = null;
      if (stopped) return;
      console.error(`[Cloudflare Tunnel] Connector berhenti (code=${code ?? "-"}, signal=${signal ?? "-"}); mencoba lagi.`);
      scheduleRestart();
    });
  };

  launch();

  return () => {
    stopped = true;
    if (restartTimer) clearTimeout(restartTimer);
    child?.kill("SIGTERM");
  };
}
