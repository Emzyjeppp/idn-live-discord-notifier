import type { DiscordEmbed, DiscordWebhookPayload, IDNLivestream } from "../types.js";

const IDN_BRAND_COLOR = 14689316; // #E02424 (IDN Red)

export function buildLiveEmbed(stream: IDNLivestream): DiscordEmbed {
  const profileUrl = `https://www.idn.app/${stream.creator.username}`;
  const streamUrl = `https://www.idn.app/${stream.creator.username}/live/${stream.slug}`;

  const startedUnix = Math.floor(new Date(stream.live_at).getTime() / 1000);
  const timeField = Number.isFinite(startedUnix) ? `<t:${startedUnix}:R>` : stream.live_at;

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
    fields: [
      {
        name: "Streamer",
        value: `${stream.creator.name} (\`@${stream.creator.username}\`)`,
        inline: true
      },
      {
        name: "Dimulai",
        value: timeField,
        inline: true
      },
      {
        name: "Tautan Siaran",
        value: `[Klik di sini untuk menonton](${streamUrl})`,
        inline: false
      }
    ],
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

export async function sendDiscordWebhook(
  webhookUrl: string,
  stream: IDNLivestream,
  mentionRole?: string
): Promise<boolean> {
  if (!webhookUrl) {
    console.error("[Discord] Webhook URL belum diatur!");
    return false;
  }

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

  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    if (response.status === 204 || response.status === 200) {
      console.log(`[Discord] Notifikasi terkirim: ${stream.creator.name} - ${stream.title}`);
      return true;
    }

    if (response.status === 429) {
      const retryAfter = Number(response.headers.get("retry-after") || "2");
      console.warn(`[Discord] Terkena rate limit, menunggu ${retryAfter} detik...`);
      await new Promise((resolve) => setTimeout(resolve, (retryAfter + 0.5) * 1000));
      return sendDiscordWebhook(webhookUrl, stream, mentionRole);
    }

    const errorBody = await response.text();
    console.error(`[Discord] Webhook gagal dengan HTTP status ${response.status}:`, errorBody);
    return false;
  } catch (error) {
    console.error("[Discord] Gagal mengirim pesan ke webhook:", (error as Error).message);
    return false;
  }
}
