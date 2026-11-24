import type { IDNGraphQLResponse, IDNLivestream } from "../types.js";

const IDN_GRAPHQL_ENDPOINT = "https://api.idn.app/graphql";

const GET_LIVESTREAMS_QUERY = `
  query GetLivestreams {
    getLivestreams {
      slug
      title
      image_url
      view_count
      playback_url
      status
      live_at
      creator {
        uuid
        username
        name
        avatar
      }
    }
  }
`;

export async function fetchActiveLivestreams(): Promise<IDNLivestream[]> {
  try {
    const response = await fetch(IDN_GRAPHQL_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "IDN-Live-Discord-Notifier/1.0"
      },
      body: JSON.stringify({ query: GET_LIVESTREAMS_QUERY })
    });

    if (!response.ok) {
      console.warn(`[IDN API] Response HTTP status ${response.status}: ${response.statusText}`);
      return [];
    }

    const payload = (await response.json()) as IDNGraphQLResponse;

    if (payload.errors && payload.errors.length > 0) {
      console.warn("[IDN API] GraphQL errors:", payload.errors.map((e) => e.message).join(", "));
      return [];
    }

    const streams = payload.data?.getLivestreams || [];
    return streams.filter((stream) => stream.status === "live");
  } catch (error) {
    console.error("[IDN API] Gagal mengambil data siaran live:", (error as Error).message);
    return [];
  }
}
