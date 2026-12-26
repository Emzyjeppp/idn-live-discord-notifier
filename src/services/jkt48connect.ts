type ApiResource = "members" | "live" | "recent" | "theater" | "events" | "news" | "birthday" | "upcoming" | "social" | "weekly" | "records";

interface CacheEntry {
  value: unknown;
  expiresAt: number;
}

const RESOURCE_PATHS: Record<Exclude<ApiResource, "upcoming" | "social">, string> = {
  members: "/api/member?group=jkt48",
  live: "/api/now_live?group=jkt48",
  recent: "/api/recent?page=1&perpage=50&group=jkt48&sort=views&order=-1",
  theater: "/api/theater?page=1&perpage=20&type=show",
  events: "/api/jkt48event?page=1&perpage=20",
  news: "/api/news?page=1&perpage=20",
  birthday: "/api/birthday?group=jkt48",
  weekly: "/api/weekly?type=live&platform=all&format=normal",
  records: "/api/records"
};

const RESOURCE_TTLS: Record<ApiResource, number> = {
  members: 7 * 24 * 60 * 60 * 1000,
  live: 6 * 60 * 60 * 1000,
  recent: 24 * 60 * 60 * 1000,
  theater: 24 * 60 * 60 * 1000,
  events: 24 * 60 * 60 * 1000,
  news: 24 * 60 * 60 * 1000,
  birthday: 24 * 60 * 60 * 1000,
  upcoming: 12 * 60 * 60 * 1000,
  social: 12 * 60 * 60 * 1000,
  weekly: 7 * 24 * 60 * 60 * 1000,
  records: 7 * 24 * 60 * 60 * 1000
};

const ALL_RESOURCES: ApiResource[] = [
  "members", "live", "recent", "theater", "events", "news", "birthday", "upcoming", "social", "weekly", "records"
];

export interface Jkt48ConnectSnapshot {
  enabled: boolean;
  fetchedAt: string | null;
  resources: Partial<Record<ApiResource, unknown>>;
  errors: Partial<Record<ApiResource, string>>;
}

export interface Jkt48ConnectPodiumEntry {
  name: string;
  totalGold: number | null;
  rupiah: number | null;
}

export class Jkt48ConnectService {
  private readonly cache = new Map<string, CacheEntry>();
  private readonly targetKeys: Set<string>;
  private readonly targetStreamers: string[];

  constructor(private readonly apiKey: string, targetStreamers: string[]) {
    this.targetStreamers = [...targetStreamers];
    this.targetKeys = new Set(targetStreamers.map(Jkt48ConnectService.normalizeIdentity).filter(Boolean));
  }

  isEnabled(): boolean {
    return this.apiKey.length > 0;
  }

  async getSnapshot(): Promise<Jkt48ConnectSnapshot> {
    if (!this.isEnabled()) {
      return { enabled: false, fetchedAt: null, resources: {}, errors: {} };
    }

    const resources: Jkt48ConnectSnapshot["resources"] = {};
    const errors: Jkt48ConnectSnapshot["errors"] = {};
    let requestCount = 0;
    for (const resource of ALL_RESOURCES) {
      try {
        if (requestCount > 0) await new Promise((resolve) => setTimeout(resolve, 300));
        requestCount += 1;
        const value = await this.getResource(resource);
        resources[resource] = ["members", "live", "recent", "social"].includes(resource)
          ? this.filterToTargets(value)
          : value;
      } catch (error) {
        errors[resource] = error instanceof Error ? error.message : "Request gagal";
      }
    }

    return {
      enabled: true,
      fetchedAt: new Date().toISOString(),
      resources,
      errors
    };
  }

  async getRecentDetail(dataId: string): Promise<unknown> {
    if (!this.isEnabled()) throw new Error("JKT48CONNECT_API_KEY belum diatur di environment server.");
    if (!/^[a-zA-Z0-9_-]{1,120}$/.test(dataId)) throw new Error("ID siaran tidak valid.");
    const cacheKey = `recent-detail:${dataId}`;
    const cached = this.getCached(cacheKey);
    if (cached !== undefined) return cached;

    const value = await this.request(`/api/recent/${encodeURIComponent(dataId)}/gifts?perpage=100`);
    this.cache.set(cacheKey, { value, expiresAt: Date.now() + RESOURCE_TTLS.recent });
    return value;
  }

  async getRecentArchive(dataId: string): Promise<unknown> {
    if (!this.isEnabled()) throw new Error("JKT48CONNECT_API_KEY belum diatur di environment server.");
    if (!/^[a-zA-Z0-9_-]{1,120}$/.test(dataId)) throw new Error("ID siaran tidak valid.");
    const cacheKey = `recent-archive:${dataId}`;
    const cached = this.getCached(cacheKey);
    if (cached !== undefined) return cached;
    const value = await this.request(`/api/recent/${encodeURIComponent(dataId)}`);
    this.cache.set(cacheKey, { value, expiresAt: Date.now() + RESOURCE_TTLS.recent });
    return value;
  }

  async getPodium(dataId: string, platform: "idn" | "showroom" = "idn"): Promise<unknown> {
    if (!this.isEnabled()) throw new Error("JKT48CONNECT_API_KEY belum diatur di environment server.");
    if (!/^[a-zA-Z0-9_-]{1,120}$/.test(dataId)) throw new Error("ID siaran tidak valid.");
    const cacheKey = `podium:${platform}:${dataId}`;
    const cached = this.getCached(cacheKey);
    if (cached !== undefined) return cached;
    const value = await this.request(`/api/podium/${encodeURIComponent(dataId)}?type=${platform}&limit=10`);
    this.cache.set(cacheKey, { value, expiresAt: Date.now() + RESOURCE_TTLS.recent });
    return value;
  }

  async getPodiumEntries(dataId: string, platform: "idn" | "showroom" = "idn"): Promise<Jkt48ConnectPodiumEntry[]> {
    const payload = await this.getPodium(dataId, platform);
    const rows = this.toRows(payload);
    return rows.flatMap((value) => {
      if (!value || typeof value !== "object") return [];
      const item = value as Record<string, unknown>;
      const user = item.user && typeof item.user === "object" ? item.user as Record<string, unknown> : {};
      const name = this.getString(item, ["name", "username", "nickname", "sender_name", "gifter_name"]) ||
        this.getString(user, ["name", "username", "nickname"]);
      if (!name) return [];
      const numeric = (keys: string[]) => {
        for (const key of keys) {
          const number = Number(item[key]);
          if (Number.isFinite(number) && number >= 0) return number;
        }
        return null;
      };
      return [{
        name,
        totalGold: numeric(["total_gold", "gold", "gift_total", "total_gift"]),
        rupiah: numeric(["rupiah", "total_rupiah", "idr", "estimated_rupiah"])
      }];
    }).slice(0, 10);
  }

  async getAutomationData(): Promise<{ social: unknown; upcoming: unknown }> {
    const [social, upcoming] = await Promise.all([this.getResource("social"), this.getResource("upcoming")]);
    return { social, upcoming };
  }

  async getMemberDetail(memberId: string): Promise<unknown> {
    if (!this.isEnabled()) throw new Error("JKT48CONNECT_API_KEY belum diatur di environment server.");
    if (!/^[a-zA-Z0-9_-]{1,120}$/.test(memberId)) throw new Error("ID member tidak valid.");
    const cacheKey = `member-detail:${memberId}`;
    const cached = this.getCached(cacheKey);
    if (cached !== undefined) return cached;

    const profilePayload = await this.request(`/api/member/${encodeURIComponent(memberId)}`);
    const profile = this.unwrapRecord(profilePayload);
    const [instagramResult, tiktokResult] = await Promise.allSettled([
      this.request(`/api/instagram/members/${encodeURIComponent(memberId)}/profile`),
      this.request("/api/tiktok/members")
    ]);
    const instagram = instagramResult.status === "fulfilled" ? this.unwrapRecord(instagramResult.value) : {};
    const tiktokRows = tiktokResult.status === "fulfilled" ? this.toRows(tiktokResult.value) : [];
    const tiktok = tiktokRows.find((item) => this.matchesMember(item, memberId, profile)) as Record<string, unknown> | undefined;
    const socials = Array.isArray(profile.socials) ? [...profile.socials] : [];
    const addSocial = (title: string, username: string, url: string) => {
      if (!url || socials.some((item) => item && typeof item === "object" && (item as Record<string, unknown>).title === title)) return;
      socials.push({ title, username, url });
    };

    const instagramUsername = this.getString(instagram, ["username", "user_name", "handle", "instagram_username", "account"]);
    const instagramUrl = this.getString(instagram, ["profile_url", "url", "link"]);
    if (instagramUrl.startsWith("http://") || instagramUrl.startsWith("https://")) {
      addSocial("Instagram", instagramUsername, instagramUrl);
    } else if (instagramUsername) {
      addSocial("Instagram", instagramUsername, `https://www.instagram.com/${encodeURIComponent(instagramUsername.replace(/^@/, ""))}/`);
    }

    const tiktokUsername = tiktok ? this.getString(tiktok, ["username", "user_name", "handle", "tiktok_username", "unique_id", "account"]) : "";
    const tiktokUrl = tiktok ? this.getString(tiktok, ["profile_url", "url", "link"]) : "";
    if (tiktokUrl.startsWith("http://") || tiktokUrl.startsWith("https://")) {
      addSocial("TikTok", tiktokUsername, tiktokUrl);
    } else if (tiktokUsername) {
      addSocial("TikTok", tiktokUsername, `https://www.tiktok.com/@${encodeURIComponent(tiktokUsername.replace(/^@/, ""))}`);
    }

    const memberIdentities = [
      memberId,
      ...["url", "slug", "name", "fullname", "full_name", "nickname"]
        .map((key) => profile[key])
        .filter((value): value is string => typeof value === "string"),
      ...(Array.isArray(profile.nicknames) ? profile.nicknames.filter((item): item is string => typeof item === "string") : [])
    ];
    const idnUsername = this.targetStreamers.find((target) =>
      memberIdentities.some((identity) => Jkt48ConnectService.normalizeIdentity(identity) === Jkt48ConnectService.normalizeIdentity(target))
    );
    if (idnUsername) addSocial("IDN Live", idnUsername, `https://www.idn.app/${encodeURIComponent(idnUsername)}`);

    const value = { ...profile, socials };
    this.cache.set(cacheKey, { value, expiresAt: Date.now() + RESOURCE_TTLS.members });
    return value;
  }

  private async getResource(resource: ApiResource): Promise<unknown> {
    const cached = this.getCached(resource);
    if (cached !== undefined) return cached;
    let value: unknown;
    if (resource === "live") value = await this.getLiveResources();
    else if (resource === "upcoming") value = await this.getUpcomingResources();
    else if (resource === "social") value = await this.getSocialResources();
    else value = await this.request(RESOURCE_PATHS[resource], resource === "weekly");
    this.cache.set(resource, { value, expiresAt: Date.now() + RESOURCE_TTLS[resource] });
    return value;
  }

  private async getUpcomingResources(): Promise<Record<string, unknown>> {
    const paths = {
      next_live: "/api/next_live",
      idnplus: "/api/idnplus?n=20",
      next_schedule: "/api/next_schedule",
      next_birthday: "/api/next_birthday?group=jkt48"
    } as const;
    const entries = await Promise.all(Object.entries(paths).map(async ([key, path]) => {
      try { return [key, await this.request(path)] as const; }
      catch (error) { return [key, { error: error instanceof Error ? error.message : "Request gagal" }] as const; }
    }));
    return Object.fromEntries(entries);
  }

  private async getSocialResources(): Promise<Record<string, unknown>> {
    const paths = {
      x: "/api/x/updates",
      instagram: "/api/instagram/updates?after=0&limit=25",
      tiktok: "/api/tiktok/updates?after=0&limit=25"
    } as const;
    const entries = await Promise.all(Object.entries(paths).map(async ([key, path]) => {
      try { return [key, await this.request(path)] as const; }
      catch (error) { return [key, { error: error instanceof Error ? error.message : "Request gagal" }] as const; }
    }));
    return Object.fromEntries(entries);
  }

  private async getLiveResources(): Promise<unknown[]> {
    const results = await Promise.allSettled([
      this.request(RESOURCE_PATHS.live),
      this.request("/api/idn_lives")
    ]);
    const available = results.filter((result): result is PromiseFulfilledResult<unknown> => result.status === "fulfilled");
    if (available.length === 0) {
      const failed = results.find((result): result is PromiseRejectedResult => result.status === "rejected");
      throw failed?.reason ?? new Error("JKT48Connect live request failed");
    }
    return available.flatMap((result) => this.toRows(result.value));
  }

  private toRows(value: unknown): unknown[] {
    if (Array.isArray(value)) return value;
    if (!value || typeof value !== "object") return [];
    const object = value as Record<string, unknown>;
    for (const key of ["data", "items", "results", "members", "streams", "live", "now_live", "idn_lives", "recent", "recents", "theater", "events", "news", "birthday", "records", "updates", "posts", "tweets", "stories", "podium", "leaderboard", "top_gifters"]) {
      if (Array.isArray(object[key])) return object[key] as unknown[];
      if (object[key] && typeof object[key] === "object") {
        const nestedRows = this.toRows(object[key]);
        if (nestedRows.length > 0) return nestedRows;
      }
    }
    return [];
  }

  private unwrapRecord(value: unknown): Record<string, unknown> {
    let record = value;
    for (let depth = 0; depth < 3 && record && typeof record === "object" && !Array.isArray(record); depth += 1) {
      const object = record as Record<string, unknown>;
      const nested = object.profile || object.member || object.data || object.result;
      if (!nested || typeof nested !== "object" || Array.isArray(nested)) break;
      record = nested;
    }
    return record && typeof record === "object" && !Array.isArray(record) ? record as Record<string, unknown> : {};
  }

  private getString(record: Record<string, unknown>, keys: string[]): string {
    for (const key of keys) {
      const value = record[key];
      if (typeof value === "string" && value.trim()) return value.trim();
    }
    return "";
  }

  private matchesMember(value: unknown, memberId: string, profile: Record<string, unknown>): boolean {
    if (!value || typeof value !== "object") return false;
    const item = value as Record<string, unknown>;
    const identities = ["url", "slug", "name", "member", "member_name", "nickname", "username"].map((key) => item[key]);
    if (Array.isArray(item.nicknames)) identities.push(...item.nicknames);
    for (const key of ["profile", "member_info", "user"]) {
      const nested = item[key];
      if (nested && typeof nested === "object" && !Array.isArray(nested)) {
        const nestedRecord = nested as Record<string, unknown>;
        identities.push(...["url", "slug", "name", "member", "member_name", "nickname", "username"].map((name) => nestedRecord[name]));
        if (Array.isArray(nestedRecord.nicknames)) identities.push(...nestedRecord.nicknames);
      }
    }
    const expected = [memberId, ...["url", "slug", "name", "fullname", "full_name", "nickname"].map((key) => profile[key])];
    if (Array.isArray(profile.nicknames)) expected.push(...profile.nicknames);
    const expectedKeys = new Set(expected.filter((entry): entry is string => typeof entry === "string").map(Jkt48ConnectService.normalizeIdentity));
    return identities.some((entry) => typeof entry === "string" && expectedKeys.has(Jkt48ConnectService.normalizeIdentity(entry)));
  }

  private filterToTargets(value: unknown): unknown {
    if (this.targetKeys.size === 0) return value;
    if (Array.isArray(value)) return value.filter((item) => this.matchesTarget(item));
    if (!value || typeof value !== "object") return value;

    const object = value as Record<string, unknown>;
    let changed = false;
    const filteredObject: Record<string, unknown> = { ...object };
    for (const key of ["data", "items", "results", "members", "streams", "live", "now_live", "idn_lives", "recent", "recents", "theater", "events", "news", "birthday", "records", "updates", "posts", "tweets", "stories", "x", "instagram", "tiktok"]) {
      const nested = object[key];
      if (Array.isArray(nested)) {
        filteredObject[key] = nested.filter((item) => this.matchesTarget(item));
        changed = true;
        continue;
      }
      if (nested && typeof nested === "object") {
        const filtered = this.filterToTargets(nested);
        if (filtered !== nested) {
          filteredObject[key] = filtered;
          changed = true;
        }
      }
    }
    return changed ? filteredObject : value;
  }

  private matchesTarget(value: unknown): boolean {
    if (!value || typeof value !== "object") return false;
    const item = value as Record<string, unknown>;
    const identities = [
      item.username, item.slug, item.url, item.handle, item.nickname,
      item.member_username, item.creator_username, item.name, item.member_name, item.creator_name,
      typeof item.member === "string" ? item.member : undefined
    ];
    if (Array.isArray(item.nicknames)) identities.push(...item.nicknames);
    for (const nestedKey of ["member", "creator", "member_info", "user"]) {
      const nested = item[nestedKey];
      if (nested && typeof nested === "object") {
        const profile = nested as Record<string, unknown>;
        identities.push(profile.username, profile.slug, profile.url, profile.handle, profile.nickname, profile.name, profile.full_name);
        if (Array.isArray(profile.nicknames)) identities.push(...profile.nicknames);
      }
    }
    const idn = item.idn;
    if (idn && typeof idn === "object") {
      const profile = idn as Record<string, unknown>;
      identities.push(profile.username, profile.slug);
    }
    return identities.some((identity) => {
      if (typeof identity !== "string") return false;
      const normalized = Jkt48ConnectService.normalizeIdentity(identity);
      return normalized.length > 0 && this.targetKeys.has(normalized);
    });
  }

  private static normalizeIdentity(value: string): string {
    return value
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/^@/, "")
      .replace(/^jkt48[_ -]?/, "")
      .replace(/[_ -]?jkt48$/, "")
      .replace(/[^a-z0-9]/g, "");
  }

  private getCached(key: string): unknown | undefined {
    const entry = this.cache.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.cache.delete(key);
      return undefined;
    }
    return entry.value;
  }

  private async request(path: string, includeQueryApiKey = false): Promise<unknown> {
    const url = new URL(path, "https://api.jkt48connect.app");
    if (includeQueryApiKey) url.searchParams.set("api_key", this.apiKey);
    const response = await fetch(url, {
      headers: { "X-API-Key": this.apiKey, Accept: "application/json" },
      signal: AbortSignal.timeout(15_000)
    });
    if (!response.ok) throw new Error(`JKT48Connect HTTP ${response.status}`);
    return response.json();
  }
}
