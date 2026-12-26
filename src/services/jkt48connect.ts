type ApiResource = "members" | "live" | "recent" | "theater" | "events" | "news" | "birthday";

interface CacheEntry {
  value: unknown;
  expiresAt: number;
}

const RESOURCE_PATHS: Record<ApiResource, string> = {
  members: "/api/member?group=jkt48",
  live: "/api/now_live?group=jkt48",
  recent: "/api/recent?page=1&perpage=50&group=jkt48&sort=views&order=-1",
  theater: "/api/theater?page=1&perpage=20&type=show",
  events: "/api/jkt48event?page=1&perpage=20",
  news: "/api/news?page=1&perpage=20",
  birthday: "/api/birthday?group=jkt48"
};

const RESOURCE_TTLS: Record<ApiResource, number> = {
  members: 24 * 60 * 60 * 1000,
  live: 2 * 60 * 60 * 1000,
  recent: 4 * 60 * 60 * 1000,
  theater: 6 * 60 * 60 * 1000,
  events: 6 * 60 * 60 * 1000,
  news: 6 * 60 * 60 * 1000,
  birthday: 12 * 60 * 60 * 1000
};

export interface Jkt48ConnectSnapshot {
  enabled: boolean;
  fetchedAt: string | null;
  resources: Partial<Record<ApiResource, unknown>>;
  errors: Partial<Record<ApiResource, string>>;
}

export class Jkt48ConnectService {
  private readonly cache = new Map<string, CacheEntry>();
  private readonly targetKeys: Set<string>;

  constructor(private readonly apiKey: string, targetStreamers: string[]) {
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
    for (const resource of Object.keys(RESOURCE_PATHS) as ApiResource[]) {
      try {
        if (requestCount > 0) await new Promise((resolve) => setTimeout(resolve, 300));
        requestCount += 1;
        const value = await this.getResource(resource);
        resources[resource] = resource === "members" || resource === "live" || resource === "recent"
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

  async getMemberDetail(memberId: string): Promise<unknown> {
    if (!this.isEnabled()) throw new Error("JKT48CONNECT_API_KEY belum diatur di environment server.");
    if (!/^[a-zA-Z0-9_-]{1,120}$/.test(memberId)) throw new Error("ID member tidak valid.");
    const cacheKey = `member-detail:${memberId}`;
    const cached = this.getCached(cacheKey);
    if (cached !== undefined) return cached;

    const value = await this.request(`/api/member/${encodeURIComponent(memberId)}`);
    this.cache.set(cacheKey, { value, expiresAt: Date.now() + RESOURCE_TTLS.members });
    return value;
  }

  private async getResource(resource: ApiResource): Promise<unknown> {
    const cached = this.getCached(resource);
    if (cached !== undefined) return cached;
    const value = resource === "live"
      ? await this.getLiveResources()
      : await this.request(RESOURCE_PATHS[resource]);
    this.cache.set(resource, { value, expiresAt: Date.now() + RESOURCE_TTLS[resource] });
    return value;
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
    for (const key of ["data", "items", "results", "members", "streams", "live", "now_live", "idn_lives", "recent", "recents", "theater", "events", "news", "birthday", "records"]) {
      if (Array.isArray(object[key])) return object[key] as unknown[];
    }
    return [];
  }

  private filterToTargets(value: unknown): unknown {
    if (this.targetKeys.size === 0) return value;
    if (Array.isArray(value)) return value.filter((item) => this.matchesTarget(item));
    if (!value || typeof value !== "object") return value;

    const object = value as Record<string, unknown>;
    for (const key of ["data", "items", "results", "members", "streams", "live", "now_live", "idn_lives", "recent", "recents", "theater", "events", "news", "birthday", "records"]) {
      const nested = object[key];
      if (Array.isArray(nested)) return { ...object, [key]: nested.filter((item) => this.matchesTarget(item)) };
      if (nested && typeof nested === "object") {
        const filtered = this.filterToTargets(nested);
        if (filtered !== nested) return { ...object, [key]: filtered };
      }
    }
    return value;
  }

  private matchesTarget(value: unknown): boolean {
    if (!value || typeof value !== "object") return false;
    const item = value as Record<string, unknown>;
    const identities = [
      item.username, item.slug, item.url, item.handle, item.nickname,
      item.member_username, item.creator_username, item.name, item.member_name, item.creator_name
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

  private async request(path: string): Promise<unknown> {
    const url = new URL(path, "https://api.jkt48connect.app");
    const response = await fetch(url, {
      headers: { "X-API-Key": this.apiKey, Accept: "application/json" },
      signal: AbortSignal.timeout(15_000)
    });
    if (!response.ok) throw new Error(`JKT48Connect HTTP ${response.status}`);
    return response.json();
  }
}
