import type { DiscordEmbed, DiscordWebhookPayload, IDNLivestream, LiveSessionRecord } from "../types.js";

const IDN_BRAND_COLOR = 14689316; // #E02424 (IDN Red)
const IDN_ENDED_COLOR = 4674889; // #475569 (Slate Gray)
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
      text: "IDN Live Notifier",
      icon_url: "https://www.idn.app/favicon.ico"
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

export function buildEndLiveEmbed(session: LiveSessionRecord): DiscordEmbed {
  const profileUrl = `https://www.idn.app/${session.creatorUsername}`;
  const startUnix = Math.floor(new Date(session.liveAt).getTime() / 1000);
  const endSource = session.endedDetectedAt || session.endAt || new Date().toISOString();
  const endUnix = Math.floor(new Date(endSource).getTime() / 1000);

  const timeRange =
    Number.isFinite(startUnix) && Number.isFinite(endUnix)
      ? `<t:${startUnix}:t> - <t:${endUnix}:t>`
      : `${session.liveAt} - ${endSource}`;

  const fields: DiscordEmbed["fields"] = [
    {
      name: "Streamer",
      value: `${session.creatorName} (\`@${session.creatorUsername}\`)`,
      inline: true
    },
    {
      name: "Durasi",
      value: formatDuration(session.durationSeconds),
      inline: true
    },
    {
      name: "Peak Viewers",
      value: session.peakViewCount.toLocaleString("id-ID"),
      inline: true
    },
    {
      name: "Rata-rata Viewers",
      value: session.avgViewCount.toLocaleString("id-ID"),
      inline: true
    },
    {
      name: "Waktu Siaran",
      value: timeRange,
      inline: true
    }
  ];

  if (session.categoryName) {
    fields.push({
      name: "Kategori",
      value: session.categoryName,
      inline: true
    });
  }

  const embed: DiscordEmbed = {
    title: `[Selesai] ${session.title || "Siaran IDN Live"}`,
    url: profileUrl,
    color: IDN_ENDED_COLOR,
    author: {
      name: session.creatorName,
      icon_url: session.creatorAvatar || undefined,
      url: profileUrl
    },
    description: `Siaran live **${session.creatorName}** telah berakhir. Berikut ringkasan sesi:`,
    fields,
    footer: {
      text: `IDN Live Notifier | ${session.sampleCount} sampel polling`,
      icon_url: "https://www.idn.app/favicon.ico"
    },
    timestamp: new Date(endSource).toISOString()
  };

  if (session.creatorAvatar) {
    embed.thumbnail = { url: session.creatorAvatar };
  }

  return embed;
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
  session: LiveSessionRecord
): Promise<boolean> {
  const embed = buildEndLiveEmbed(session);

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
