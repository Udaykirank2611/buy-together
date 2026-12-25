import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { changeSave, listingKey, loadListings, type Listing } from "./listings";
import { useSession } from "./session";
import { emptySplits } from "./splitData";

type Feed = Awaited<ReturnType<typeof loadListings>>;
type Market = Feed & {
  loading: boolean;
  refreshing: boolean;
  refresh: () => Promise<void>;
  toggleSave: (item: Listing) => Promise<void>;
};

const MarketContext = createContext<Market | null>(null);
const empty: Feed = {
  ...emptySplits,
  items: [], saved: new Set(), joined: new Set(), memberReady: false, error: "",
};

export function MarketProvider({ children }: { children: ReactNode }) {
  const { user, loading: sessionLoading } = useSession();
  const userId = user?.id;
  const [feed, setFeed] = useState<{ owner?: string; data: Feed }>();
  const [refreshing, setRefreshing] = useState(false);
  const version = useRef(0);
  const lastSave = useRef(0);
  const saving = useRef(new Set<string>());
  const current = feed && feed.owner === userId ? feed.data : undefined;

  const refresh = useCallback(async () => {
    if (sessionLoading) return;
    const ticket = ++version.current;
    const savedAtStart = lastSave.current;
    setRefreshing(true);
    const data = await loadListings(userId);
    if (ticket !== version.current) return;
    setFeed(previous => {
      if (previous && previous.owner === userId && savedAtStart !== lastSave.current) {
        return { owner: userId, data: { ...data, saved: previous.data.saved } };
      }
      return { owner: userId, data };
    });
    setRefreshing(false);
  }, [userId, sessionLoading]);

  useEffect(() => {
    void refresh();
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") void refresh();
    });
    return () => {
      version.current++;
      subscription.remove();
    };
  }, [refresh]);

  async function toggleSave(item: Listing) {
    if (!userId || !current?.memberReady) throw new Error("Refresh your saved items and try again.");
    const key = listingKey(item);
    const operation = userId + key;
    if (saving.current.has(operation)) return;
    saving.current.add(operation);
    const saved = current.saved.has(key);
    try {
      await changeSave(item, saved);
      // A pending list fetch may have read the previous saved state.
      lastSave.current++;
      setFeed(previous => {
        if (previous?.owner !== userId) return previous;
        const changed = new Set(previous.data.saved);
        if (saved) changed.delete(key);
        else changed.add(key);
        return { ...previous, data: { ...previous.data, saved: changed } };
      });
    } finally {
      saving.current.delete(operation);
    }
  }

  return <MarketContext.Provider value={{
    ...(current ?? empty), refresh, refreshing, loading: !current || sessionLoading, toggleSave,
  }}>{children}</MarketContext.Provider>;
}

export function useMarket() {
  const value = useContext(MarketContext);
  if (!value) throw new Error("MarketProvider is missing.");
  return value;
}
