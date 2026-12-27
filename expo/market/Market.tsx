import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { changeSave, listingKey, loadListings, type discoveryPage, type Listing } from "./listings";
import { mergeListings } from "./discovery";
import { useSession } from "./session";
import { emptySplits } from "./splitData";

type Feed = Awaited<ReturnType<typeof loadListings>>;
type Market = Feed & {
  loading: boolean;
  refreshing: boolean;
  refresh: () => Promise<void>;
  toggleSave: (item: Listing) => Promise<void>;
  append: (base: Feed["cursors"], page: Awaited<ReturnType<typeof discoveryPage>>) => void;
};

const MarketContext = createContext<Market | null>(null);
const empty: Feed = {
  ...emptySplits,
  items: [], cursors: { offer: undefined, group: undefined }, saved: new Set(), joined: new Set(), memberReady: false, error: "",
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
        // An older card saved during a refresh may be absent both from the
        // new first page and from its earlier snapshot of the user's saves.
        const saved = previous.data.saved;
        const added = previous.data.items.filter(item => saved.has(listingKey(item)) && !data.saved.has(listingKey(item)));
        return { owner: userId, data: {
          ...data, saved, items: added.length ? mergeListings<Listing>(added, data.items) : data.items,
        } };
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

  const append = useCallback<Market["append"]>((base, page) => {
    setFeed(previous => {
      // A session change or refresh invalidates all in-flight continuation pages.
      if (!previous || previous.owner !== userId || previous.data.cursors !== base || !page.items.length) return previous;
      const data = previous.data;
      return { ...previous, data: {
        ...data, items: mergeListings<Listing>(data.items, page.items),
        ratings: { ...data.ratings, ...page.ratings }, ratingsError: data.ratingsError || page.ratingsError,
      } };
    });
  }, [userId]);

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
        const known = previous.data.items;
        const items = !saved && !known.some(row => listingKey(row) === key) ? mergeListings(known, [item]) : known;
        return { ...previous, data: { ...previous.data, saved: changed, items } };
      });
    } finally {
      saving.current.delete(operation);
    }
  }

  return <MarketContext.Provider value={{
    ...(current ?? empty), refresh, refreshing, loading: !current || sessionLoading, toggleSave, append,
  }}>{children}</MarketContext.Provider>;
}

export function useMarket() {
  const value = useContext(MarketContext);
  if (!value) throw new Error("MarketProvider is missing.");
  return value;
}
