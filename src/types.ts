export interface IDNCreator {
  uuid: string;
  username: string;
  name: string;
  avatar: string;
}

export interface IDNLivestream {
  slug: string;
  title: string;
  image_url: string;
  view_count: number;
  playback_url: string;
  status: string;
  live_at: string;
  creator: IDNCreator;
}

export interface IDNGraphQLResponse {
  data?: {
    getLivestreams?: IDNLivestream[];
  };
  errors?: Array<{
    message: string;
  }>;
}

export interface DiscordEmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface DiscordEmbed {
  title: string;
  description?: string;
  url?: string;
  color?: number;
  author?: {
    name: string;
    icon_url?: string;
    url?: string;
  };
  thumbnail?: {
    url: string;
  };
  image?: {
    url: string;
  };
  fields?: DiscordEmbedField[];
  footer?: {
    text: string;
    icon_url?: string;
  };
  timestamp?: string;
}

export interface DiscordWebhookPayload {
  username?: string;
  avatar_url?: string;
  content?: string;
  embeds: DiscordEmbed[];
}

export interface AppConfig {
  webhookUrl: string;
  pollIntervalSeconds: number;
  targetStreamers: string[];
  mentionRole?: string;
}
