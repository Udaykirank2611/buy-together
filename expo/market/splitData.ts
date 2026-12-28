// The website also imports this dependency-free client. Keep Expo's checkout self-contained.
export type RatingSummary = { average: number; count: number };
export type SplitPartner = {
  id: string;
  name: string;
  avatar: string;
  stars: number | null;
  pieces?: number;
  left?: boolean;
};
export type SplitHistory = {
  id: string;
  title: string;
  image: string;
  store: string;
  city: string;
  createdAt: string;
  expiresAt: string;
  status: string;
  role: "posted" | "joined";
  left?: boolean;
  pieces: number;
  quantity: number;
  totalPrice: number;
  completedAt: string | null;
  canComplete: boolean;
  partners: SplitPartner[];
};

export type SplitData = {
  splits: SplitHistory[];
  splitsError: string;
  ratings: Record<string, RatingSummary>;
  ratingsError: string;
};

export const emptySplits: SplitData = { splits: [], splitsError: "", ratings: {}, ratingsError: "" };
type Client = {
  rpc: (name: string, params?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;
};

export async function loadHistory(client: Client, userId?: string): Promise<Pick<SplitData, "splits" | "splitsError">> {
  if (!userId) return { splits: [], splitsError: "" };
  try {
    // The RPC identifies the viewer from their session, never from a client-supplied user ID.
    const { data, error } = await client.rpc("my_split_history");
    if (error || !Array.isArray(data)) throw new Error();
    return { splits: data as SplitHistory[], splitsError: "" };
  } catch {
    return { splits: [], splitsError: "Couldn’t load your split history. Refresh to try again." };
  }
}

export async function loadRatings(client: Client, ids: (string | null | undefined)[]): Promise<Pick<SplitData, "ratings" | "ratingsError">> {
  const distinct = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  const ratings: SplitData["ratings"] = {};
  try {
    for (let start = 0; start < distinct.length; start += 500) {
      const { data, error } = await client.rpc("split_rating_summaries", { member_ids: distinct.slice(start, start + 500) });
      if (error || !data || typeof data !== "object" || Array.isArray(data)) throw new Error();
      Object.assign(ratings, data);
    }
    return { ratings, ratingsError: "" };
  } catch {
    return { ratings: {}, ratingsError: "Ratings unavailable" };
  }
}
