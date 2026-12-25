import { useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { Page, back, login, openChat } from "@/market/navigation";
import { Details } from "@/market/Details";
import { SplitReceipt } from "@/market/SplitReceipt";
import { roomsEnabled } from "@/market/features";
import { RoomsLocked } from "@/market/RoomsLocked";
import { listingKey } from "@/market/listings";
import { useMarket } from "@/market/Market";
import { useSession } from "@/market/session";
import { Empty, Loading } from "@/market/ui";

export default function ListingScreen() {
  const { id, kind, history } = useLocalSearchParams<{ id: string; kind: string; history?: string }>();
  const [manage, setManage] = useState(history === "1");
  const { user } = useSession();
  const { loading, items, saved, joined, toggleSave, refresh, error, memberReady, splits, splitsError } = useMarket();
  if (!roomsEnabled && kind === "room") return <Page><RoomsLocked back={back} /></Page>;
  const item = items.find(row => row.id === id && row.type === kind);
  const split = kind === "offer" && user ? splits.find(row => row.id === id) : undefined;
  // Completion removes the live listing. Stay on its private receipt so the owner can rate each buyer.
  if (split && (manage || !item || split.completedAt)) {
    const active = !!item && !split.completedAt;
    return <Page requireAccount>
      <SplitReceipt key={split.id} split={split}
        back={active && history !== "1" ? () => setManage(false) : back}
        viewListing={active && history === "1" ? () => setManage(false) : undefined} />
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
      {loading ? <Loading /> : user && !memberReady || (!item && error) ? (
        <Empty icon="cloud_off" title="Couldn’t load this listing" message={error} action="Try again" onPress={refresh} />
      ) : item ? (
        <Details
          key={listingKey(item) + user?.id}
          item={item} back={split && history === "1" ? () => setManage(true) : back} login={login} openChat={openChat}
          manageSplit={() => setManage(true)}
          saved={saved.has(listingKey(item))} joined={joined.has(listingKey(item))}
          toggleSave={() => toggleSave(item)} refresh={refresh}
        />
      ) : <Empty icon="search_off" title="Listing unavailable" action="Go back" onPress={back} />}
    </Page>
  );
}
