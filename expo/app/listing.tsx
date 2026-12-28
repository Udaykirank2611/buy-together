import { useEffect, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { Page, back, login, openChat } from "@/market/navigation";
import { Details } from "@/market/Details";
import { SplitReceipt } from "@/market/SplitReceipt";
import { roomsEnabled } from "@/market/features";
import { RoomsLocked } from "@/market/RoomsLocked";
import { linkedListing, listingKey, type Listing } from "@/market/listings";
import { useMarket } from "@/market/Market";
import { useSession } from "@/market/session";
import { Empty, Loading } from "@/market/ui";

export default function ListingScreen() {
  const { id, kind, history } = useLocalSearchParams<{ id: string; kind: string; history?: string }>();
  const [manage, setManage] = useState(history === "1");
  const { user } = useSession();
  const { loading, items, saved, joined, toggleSave, refresh, error, memberReady, splits, splitsError } = useMarket();
  const cached = items.find(row => row.id === id && row.type === kind);
  const [direct, setDirect] = useState<{ key: string; item?: Listing; failed?: boolean }>();
  const key = JSON.stringify([user?.id, kind, id]);
  const lookup = !loading && !cached && (kind === "offer" || kind === "group");
  useEffect(() => {
    if (!lookup) {
      setDirect(undefined);
      return;
    }
    let current = true;
    void linkedListing(kind, id, user?.id).then(
      item => { if (current) setDirect({ key, item }); },
      () => { if (current) setDirect({ key, failed: true }); },
    );
    return () => { current = false; };
  }, [lookup, key, kind, id, user?.id, items]);
  if (!roomsEnabled && kind === "room") return <Page><RoomsLocked back={back} /></Page>;
  const result = lookup && direct?.key === key ? direct : undefined;
  const item = cached ?? result?.item;
  const split = kind === "offer" && user ? splits.find(row => row.id === id) : undefined;
  // Prefer the original ad when opening a chat or history card. If a former
  // member can only see the private history, they can still rate the seller.
  if (split && (manage || (result && !result.failed && !item && !error))) {
    return <Page requireAccount>
      <SplitReceipt key={split.id} split={split}
        back={item && history !== "1" ? () => setManage(false) : back}
        viewListing={item && history === "1" ? () => setManage(false) : undefined} />
    </Page>;
  }
  if (!loading && user && manage && !split) return (
    <Page requireAccount>
      <Empty icon={splitsError ? "cloud_off" : "search_off"} title="Split unavailable"
        message={splitsError || "This split is no longer in your history."}
        action="Go back" onPress={history === "1" || !item ? back : () => setManage(false)} />
    </Page>
  );
  return (
    <Page>
      {loading || (lookup && !result) ? <Loading /> : user && !memberReady || result?.failed || (!item && error) ? (
        <Empty icon="cloud_off" title="Couldn’t load this listing" message={error || "Check your connection and try again."} action="Try again" onPress={refresh} />
      ) : item ? (
        <Details
          key={listingKey(item) + user?.id}
          item={item} back={split && history === "1" ? () => setManage(true) : back} login={login} openChat={openChat}
          split={split} deleted={back}
          manageSplit={() => setManage(true)}
          saved={saved.has(listingKey(item))} joined={joined.has(listingKey(item))}
          toggleSave={() => toggleSave(item)} refresh={refresh}
        />
      ) : <Empty icon="search_off" title="Listing unavailable" message="This listing may have been removed or is no longer shared with you." action="Go back" onPress={back} />}
    </Page>
  );
}
