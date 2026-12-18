import { useLocalSearchParams } from "expo-router";
import { Page, back, login, openChat } from "@/market/navigation";
import { Details } from "@/market/Details";
import { roomsEnabled } from "@/market/features";
import { RoomsLocked } from "@/market/RoomsLocked";
import { listingKey } from "@/market/listings";
import { useMarket } from "@/market/Market";
import { useSession } from "@/market/session";
import { Empty, Loading } from "@/market/ui";

export default function ListingScreen() {
  const { id, kind } = useLocalSearchParams<{ id: string; kind: string }>();
  const { user } = useSession();
  const { loading, items, saved, joined, toggleSave, refresh, error, memberReady } = useMarket();
  if (!roomsEnabled && kind === "room") return <Page><RoomsLocked back={back} /></Page>;
  const item = items.find(row => row.id === id && row.type === kind);
  return (
    <Page>
      {loading ? <Loading /> : user && !memberReady || (!item && error) ? (
        <Empty icon="cloud_off" title="Couldn’t load this listing" message={error} action="Try again" onPress={refresh} />
      ) : item ? (
        <Details
          key={listingKey(item) + user?.id}
          item={item} back={back} login={login} openChat={openChat}
          saved={saved.has(listingKey(item))} joined={joined.has(listingKey(item))}
          toggleSave={() => toggleSave(item)} refresh={refresh}
        />
      ) : <Empty icon="search_off" title="Listing unavailable" action="Go back" onPress={back} />}
    </Page>
  );
}
