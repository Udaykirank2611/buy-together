import { useCallback, useEffect, useMemo, useState } from "react";
import { type Kind, type Scope, type Summary } from "./discovery";
import { discoveryPage, discoverySummary } from "./listings";
import { useMarket } from "./Market";
import { useSession } from "./session";

type Source = "vehicles" | Kind | "collection";

export function useDiscoveryPages(source: Source, scope: Scope, visible: number) {
  const { cursors, append } = useMarket();
  const { user } = useSession();
  const { city, query, vehicle, filters } = scope;
  const catalog = useMemo(() => ({
    scope: { city, query, vehicle },
    kinds: (["offer", "group"] as const).filter(kind => source === "vehicles" || source === kind),
    cursors,
    userId: user?.id,
  }), [cursors, source, city, query, vehicle, user?.id]);
  const view = useMemo(() => ({
    ...catalog, filters: { ...catalog.scope, filters },
  }), [catalog, filters]);
  const [totals, setTotals] = useState<{ catalog: typeof catalog; data?: Summary }>();
  const needsTotals = catalog.kinds.some(kind => cursors[kind]);
  useEffect(() => {
    if (!needsTotals) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const summaries = await Promise.all(catalog.kinds.map(kind =>
          discoverySummary(kind, catalog.scope, catalog.userId, controller.signal)));
        if (!controller.signal.aborted) setTotals({ catalog, data: {
          count: summaries.reduce((sum, summary) => sum + summary.count, 0),
          offers: summaries.flatMap(summary => summary.offers),
        } });
      } catch {
        // Keep local results available offline and never retain another viewer's totals.
        if (!controller.signal.aborted) setTotals({ catalog });
      }
    }, catalog.scope.query ? 250 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [catalog, needsTotals]);
  const [page, setPage] = useState({ view, next: cursors, target: 10, failed: false });
  const current = page.view === view;
  const request = useCallback(() => {
    setPage(previous => previous.view === view && previous.target <= visible
      ? { ...previous, target: visible + 10 } : previous);
  }, [visible, view]);

  // FlatList doesn't emit onEndReached reliably on empty or short lists.
  // Continue past unavailable rows and pages without exact search matches.
  const pending = !current || (!page.failed && visible < page.target && view.kinds.some(kind => page.next[kind]));
  useEffect(() => {
    if (!current) {
      setPage({ view, next: cursors, target: 10, failed: false });
      return;
    }
    if (!pending) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const next = { ...page.next };
      try {
        const pages = await Promise.all(view.kinds.map(async kind => {
          const cursor = next[kind];
          if (!cursor) return;
          const result = await discoveryPage(kind, cursor, view.filters);
          next[kind] = result.next;
          return result;
        }));
        if (stale) return;
        setPage(previous => ({ ...previous, next }));
        for (const result of pages) if (result) append(cursors, result);
      } catch {
        if (!stale) setPage(previous => ({ ...previous, failed: true }));
      }
    }, view.filters.query && page.next === cursors ? 250 : 0);
    return () => { stale = true; clearTimeout(timer); };
  }, [append, cursors, current, page.next, pending, view]);
  return {
    request, loading: pending && !visible, failed: current && page.failed,
    summary: totals?.catalog === catalog ? totals.data : undefined,
    counting: needsTotals && totals?.catalog !== catalog,
  };
}
