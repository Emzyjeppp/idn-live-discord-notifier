export interface IDNCreator {
  uuid: string;
  username: string;
  name: string;
  avatar: string;
  bio_description?: string | null;
  following_count?: number | null;
  follower_count?: number | null;
  short_id?: string | null;
}

export interface IDNCategory {
  name: string;
  slug: string;
}

export interface IDNLivestream {
  slug: string;
  title: string;
  image_url: string;
  view_count: number;
  playback_url: string;
  room_identifier?: string | null;
  status: string;
  live_at: string;
  end_at?: string | null;
  scheduled_at?: string | null;
  live_type?: string | null;
  category?: IDNCategory | null;
  creator: IDNCreator;
}

export interface IDNGraphQLResponse<T = { getLivestreams?: IDNLivestream[] }> {
  data?: T;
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
  notifyOnEnd: boolean;
  dbPath: string;
  dashboardEnabled: boolean;
  dashboardPort: number;
  dashboardHost: string;
  profileSyncMinutes: number;
  jkt48ConnectApiKey: string;
}

export type SessionStatus = "live" | "ended";

export interface TopGiftItem {
  name: string;
  count: number;
  totalGold: number;
}

export interface TopGifterItem {
  name: string;
  totalGold: number;
}

export interface LiveSessionRecord {
  slug: string;
  creatorUsername: string;
  creatorName: string;
  creatorAvatar: string;
  title: string;
  categoryName: string;
  liveType: string;
  imageUrl: string;
  playbackUrl: string;
  roomIdentifier: string;
  liveAt: string;
  endAt: string | null;
  startedDetectedAt: string;
  endedDetectedAt: string | null;
  durationSeconds: number;
  peakViewCount: number;
  avgViewCount: number;
  lastViewCount: number;
  sampleCount: number;
  status: SessionStatus;
  startNotified: boolean;
  endNotified: boolean;
  commentCount?: number | null;
  totalGiftCount?: number | null;
  totalGold?: number | null;
  topGifts?: TopGiftItem[];
  topGifters?: TopGifterItem[];
}

export interface ViewSampleRecord {
  id: number;
  sessionSlug: string;
  viewCount: number;
  sampledAt: string;
}

export interface CreatorProfileRecord {
  username: string;
  uuid: string;
  name: string;
  avatar: string;
  shortId: string;
  followerCount: number | null;
  followingCount: number | null;
  updatedAt: string;
}

export interface FollowerSnapshotRecord {
  id: number;
  creatorUsername: string;
  followerCount: number;
  followingCount: number;
  recordedAt: string;
}

export interface CreatorAnalyticsRow {
  username: string;
  name: string;
  avatar: string;
  sessionCount: number;
  totalDurationSeconds: number;
  maxPeakViewCount: number;
  avgViewCount: number;
  lastLiveAt: string | null;
  followerCount: number | null;
  followerDelta: number | null;
  totalComments: number;
  totalGiftCount: number;
  totalGold: number;
}

export interface HourlyDistributionItem {
  hour: number;
  sessionCount: number;
  avgViewCount: number;
  maxPeakViewCount: number;
}

export interface DailyActivityItem {
  date: string;
  sessionCount: number;
  totalDurationSeconds: number;
  maxPeakViewCount: number;
}

export interface DashboardOverview {
  summary: {
    activeCount: number;
    totalSessions: number;
    endedSessions: number;
    totalDurationSeconds: number;
    highestPeakViewCount: number;
    trackedCreators: number;
    totalComments: number;
    totalGiftCount: number;
    totalGold: number;
  };
  activeSessions: LiveSessionRecord[];
  recentSessions: LiveSessionRecord[];
}

export interface DashboardAnalytics {
  hourlyPrimeTime: HourlyDistributionItem[];
  dailyCalendar: DailyActivityItem[];
  creatorLeaderboard: CreatorAnalyticsRow[];
  recentFollowerSnapshots: FollowerSnapshotRecord[];
}
