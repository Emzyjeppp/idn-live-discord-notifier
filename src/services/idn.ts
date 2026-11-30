import type { IDNCreator, IDNGraphQLResponse, IDNLivestream } from "../types.js";

const IDN_GRAPHQL_ENDPOINT = "https://api.idn.app/graphql";
const USER_AGENT = "IDN-Live-Discord-Notifier/2.0";

const GET_LIVESTREAMS_QUERY = `
  query GetLivestreams {
    getLivestreams {
      slug
      title
      image_url
      view_count
      playback_url
      room_identifier
      status
      live_at
      end_at
      scheduled_at
      live_type
      category {
        name
        slug
      }
      creator {
        uuid
        username
        name
        avatar
      }
    }
  }
`;

const GET_PUBLIC_PROFILE_QUERY = `
  query GetPublicProfileByUsername($username: String!) {
    getPublicProfileByUsername(username: $username) {
      uuid
      username
      name
      avatar
      bio_description
      following_count
      follower_count
      short_id
    }
  }
`;

async function postGraphQL<T>(
  query: string,
  variables?: Record<string, unknown>,
  endpoint = IDN_GRAPHQL_ENDPOINT
): Promise<T | null> {
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": USER_AGENT
      },
      body: JSON.stringify(variables ? { query, variables } : { query })
    });

    if (!response.ok) {
      console.warn(`[IDN API] Response HTTP status ${response.status}: ${response.statusText}`);
      return null;
    }

    const payload = (await response.json()) as IDNGraphQLResponse<T>;

    if (payload.errors && payload.errors.length > 0) {
      console.warn("[IDN API] GraphQL errors:", payload.errors.map((e) => e.message).join(", "));
      return null;
    }

    return payload.data ?? null;
  } catch (error) {
    console.error("[IDN API] Gagal mengambil data dari GraphQL:", (error as Error).message);
    return null;
  }
}

export async function fetchActiveLivestreams(endpoint?: string): Promise<IDNLivestream[]> {
  const data = await postGraphQL<{ getLivestreams?: IDNLivestream[] }>(
    GET_LIVESTREAMS_QUERY,
    undefined,
    endpoint
  );
  const streams = data?.getLivestreams || [];
  return streams.filter((stream) => stream.status === "live");
}

export async function fetchPublicProfileByUsername(
  username: string,
  endpoint?: string
): Promise<IDNCreator | null> {
  const cleanUsername = username.trim().toLowerCase();
  if (!cleanUsername) return null;

  const data = await postGraphQL<{ getPublicProfileByUsername?: IDNCreator | null }>(
    GET_PUBLIC_PROFILE_QUERY,
    { username: cleanUsername },
    endpoint
  );
  return data?.getPublicProfileByUsername ?? null;
}
