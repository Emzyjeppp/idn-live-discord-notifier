import type { DiscordEmbed, DiscordWebhookPayload, IDNLivestream, LiveSessionRecord } from "../types.js";
import type { Jkt48ConnectPodiumEntry } from "./jkt48connect.js";

const IDN_BRAND_COLOR = 14689316; // #E02424 (IDN Red)
const IDN_ENDED_COLOR = 7419530; // #71368A (Summary Purple)
const GOLD_TO_IDR_RATE = 1666;
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const ID_DAYS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const ID_MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const RANK_MEDALS = ["\u{1F947}", "\u{1F948}", "\u{1F949}"];
const MAX_RATE_LIMIT_RETRIES = 3;

export function formatDuration(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  if (hours > 0) {
    return `${hours}j ${minutes}m ${seconds}d`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds}d`;
  }
  return `${seconds}d`;
}

export function formatLongDuration(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  if (hours > 0) {
    return `${hours} jam ${minutes} menit ${seconds} detik`;
  }
  if (minutes > 0) {
    return `${minutes} menit ${seconds} detik`;
  }
  return `${seconds} detik`;
}

export function formatWibDateTime(isoString: string): string {
  const parsedMs = Date.parse(isoString);
  if (!Number.isFinite(parsedMs)) {
    return isoString;
  }

  const wib = new Date(parsedMs + WIB_OFFSET_MS);
  const dayName = ID_DAYS[wib.getUTCDay()];
  const date = wib.getUTCDate();
  const monthName = ID_MONTHS[wib.getUTCMonth()];
  const yearShort = String(wib.getUTCFullYear()).slice(-2);
  const hh = String(wib.getUTCHours()).padStart(2, "0");
  const mm = String(wib.getUTCMinutes()).padStart(2, "0");

  return `${dayName}, ${date} ${monthName} ${yearShort} \u2022 ${hh}:${mm} WIB`;
}

function formatGoldWithIdr(totalGold: number): string {
  const safeGold = Math.max(0, Math.round(totalGold));
  const idrAmount = Math.round(safeGold * GOLD_TO_IDR_RATE);
  return `${safeGold.toLocaleString("id-ID")}G \u2248 Rp${idrAmount.toLocaleString("id-ID")}`;
}

export function buildLiveEmbed(stream: IDNLivestream): DiscordEmbed {
  const profileUrl = `https://www.idn.app/${stream.creator.username}`;
  const streamUrl = `https://www.idn.app/${stream.creator.username}/live/${stream.slug}`;

  const startedUnix = Math.floor(new Date(stream.live_at).getTime() / 1000);
  const timeField = Number.isFinite(startedUnix) ? `<t:${startedUnix}:R>` : stream.live_at;

  const fields: DiscordEmbed["fields"] = [
    {
      name: "Streamer",
      value: `${stream.creator.name} (\`@${stream.creator.username}\`)`,
      inline: true
    },
    {
      name: "Dimulai",
      value: timeField,
      inline: true
    }
  ];

  if (stream.category?.name) {
    fields.push({
      name: "Kategori",
      value: stream.category.name,
      inline: true
    });
  }

  fields.push({
    name: "Penonton Awal",
    value: Number(stream.view_count || 0).toLocaleString("id-ID"),
    inline: true
  });

  fields.push({
    name: "Tautan Siaran",
    value: `[Klik di sini untuk menonton](${streamUrl})`,
    inline: false
  });

  const embed: DiscordEmbed = {
    title: stream.title || "Siaran Langsung IDN Live",
    url: streamUrl,
    color: IDN_BRAND_COLOR,
    author: {
      name: stream.creator.name,
      icon_url: stream.creator.avatar,
      url: profileUrl
    },
    description: `**${stream.creator.name}** sedang melangsungkan live di IDN App!`,
    fields,
    footer: {
      text: "IDN Live Notifier"
    },
    timestamp: new Date(stream.live_at).toISOString()
  };

  if (stream.image_url) {
    embed.image = { url: stream.image_url };
  }

  if (stream.creator.avatar) {
    embed.thumbnail = { url: stream.creator.avatar };
  }

  return embed;
}

export function buildEndLiveEmbed(session: LiveSessionRecord, podium: Jkt48ConnectPodiumEntry[] = []): DiscordEmbed {
  const profileUrl = `https://www.idn.app/${session.creatorUsername}`;
  const endSource = session.endedDetectedAt || session.endAt || new Date().toISOString();
  const displayName = session.creatorName || session.creatorUsername;

  const fields: DiscordEmbed["fields"] = [
    {
      name: "\u25B6\uFE0F Mulai",
      value: formatWibDateTime(session.liveAt),
      inline: true
    },
    {
      name: "\u23F9\uFE0F Selesai",
      value: formatWibDateTime(endSource),
      inline: true
    },
    {
      name: "\u23F3 Durasi",
      value: formatLongDuration(session.durationSeconds),
      inline: false
    },
    {
      name: "\u{1F440} Penonton",
      value: session.peakViewCount.toLocaleString("id-ID"),
      inline: true
    },
    {
      name: "\u{1F4AC} Komentar",
      value: session.commentCount != null ? session.commentCount.toLocaleString("id-ID") : "-",
      inline: true
    },
    {
      name: "\u{1F381} Total Gift",
      value: session.totalGiftCount != null ? session.totalGiftCount.toLocaleString("id-ID") : "-",
      inline: true
    },
    {
      name: "\u{1F4B0} Total Gold",
      value: session.totalGold != null ? formatGoldWithIdr(session.totalGold) : "-",
      inline: false
    }
  ];

  if (session.topGifts && session.topGifts.length > 0) {
    fields.push({
      name: "\u{1F381} Top Gift",
      value: session.topGifts
        .slice(0, 5)
        .map(
          (gift) =>
            `${gift.name} \u00d7${gift.count.toLocaleString("id-ID")} \u2014 ${gift.totalGold.toLocaleString("id-ID")}G`
        )
        .join("\n"),
      inline: false
    });
  }

  if (session.topGifters && session.topGifters.length > 0) {
    fields.push({
      name: "\u{1F451} Top Gifter",
      value: session.topGifters
        .slice(0, 5)
        .map((gifter, index) => {
          const prefix = index < RANK_MEDALS.length ? RANK_MEDALS[index] : `${index + 1}.`;
          return `${prefix} ${gifter.name} \u2014 ${gifter.totalGold.toLocaleString("id-ID")}G`;
        })
        .join("\n"),
      inline: false
    });
  }

  if (podium.length > 0) {
    fields.push({
      name: "Top supporter dari JKT48Connect",
      value: podium.slice(0, 5).map((entry, index) => {
        const amount = entry.rupiah != null
          ? `Rp${entry.rupiah.toLocaleString("id-ID")}`
          : entry.totalGold != null ? `${entry.totalGold.toLocaleString("id-ID")}G` : "kontribusi tercatat";
        return `${index + 1}. ${entry.name} — ${amount}`;
      }).join("\n"),
      inline: false
    });
  }

  return {
    title: `\u{1F4CA} Ringkasan Live IDN Live \u2014 ${displayName}`,
    url: profileUrl,
    description: session.title
      ? `**${session.title}**\nSiaran selesai. Klik nama streamer untuk membuka profil IDN.`
      : `Siaran **${displayName}** selesai. Klik nama streamer untuk membuka profil IDN.`,
    color: IDN_ENDED_COLOR,
    author: {
      name: displayName,
      icon_url: session.creatorAvatar || undefined,
      url: profileUrl
    },
    thumbnail: session.creatorAvatar ? { url: session.creatorAvatar } : undefined,
    image: session.imageUrl ? { url: session.imageUrl } : undefined,
    fields,
    footer: {
      text: "IDN Live Notifier"
    },
    timestamp: endSource
  };
}

async function postDiscordWebhookPayload(
  webhookUrl: string,
  payload: DiscordWebhookPayload,
  logLabel: string,
  attempt = 0
): Promise<boolean> {
  if (!webhookUrl) {
    console.error("[Discord] Webhook URL belum diatur!");
    return false;
  }

  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    if (response.status === 204 || response.status === 200) {
      console.log(`[Discord] ${logLabel}`);
      return true;
    }

    if (response.status === 429 && attempt < MAX_RATE_LIMIT_RETRIES) {
      const retryAfter = Number(response.headers.get("retry-after") || "2");
      console.warn(`[Discord] Terkena rate limit, menunggu ${retryAfter} detik...`);
      await new Promise((resolve) => setTimeout(resolve, (retryAfter + 0.5) * 1000));
      return postDiscordWebhookPayload(webhookUrl, payload, logLabel, attempt + 1);
    }

    const errorBody = await response.text();
    console.error(`[Discord] Webhook gagal dengan HTTP status ${response.status}:`, errorBody);
    return false;
  } catch (error) {
    console.error("[Discord] Gagal mengirim pesan ke webhook:", (error as Error).message);
    return false;
  }
}

export async function sendDiscordWebhook(
  webhookUrl: string,
  stream: IDNLivestream,
  mentionRole?: string
): Promise<boolean> {
  const embed = buildLiveEmbed(stream);

  let content: string | undefined;
  if (mentionRole) {
    content = mentionRole === "@everyone" || mentionRole === "@here" ? mentionRole : `<@&${mentionRole}>`;
  }

  const payload: DiscordWebhookPayload = {
    username: "IDN Live Notifier",
    avatar_url: "https://www.idn.app/favicon.ico",
    content,
    embeds: [embed]
  };

  return postDiscordWebhookPayload(
    webhookUrl,
    payload,
    `Notifikasi start-live terkirim: ${stream.creator.name} - ${stream.title}`
  );
}

export async function sendDiscordEndLiveWebhook(
  webhookUrl: string,
  session: LiveSessionRecord,
  podium: Jkt48ConnectPodiumEntry[] = []
): Promise<boolean> {
  const embed = buildEndLiveEmbed(session, podium);

  const payload: DiscordWebhookPayload = {
    username: "IDN Live Notifier",
    avatar_url: "https://www.idn.app/favicon.ico",
    embeds: [embed]
  };

  return postDiscordWebhookPayload(
    webhookUrl,
    payload,
    `Ringkasan end-live terkirim: ${session.creatorName} (${formatDuration(session.durationSeconds)})`
  );
}

export async function sendDiscordAnnouncement(webhookUrl: string, embed: DiscordEmbed, logLabel: string): Promise<boolean> {
  return postDiscordWebhookPayload(webhookUrl, {
    username: "IDN Live Notifier",
    avatar_url: "https://www.idn.app/favicon.ico",
    embeds: [embed]
  }, logLabel);
}
