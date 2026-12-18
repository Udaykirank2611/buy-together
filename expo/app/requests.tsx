import { Page, openChat, back } from "@/market/navigation";
import { RoomRequests } from "@/market/RoomRequests";
import { roomsEnabled } from "@/market/features";
import { RoomsLocked } from "@/market/RoomsLocked";
import { useMarket } from "@/market/Market";
import { useSession } from "@/market/session";

export default function Requests() {
  const { refresh } = useMarket();
  const { user } = useSession();
  if (!roomsEnabled) return <Page><RoomsLocked back={back} /></Page>;
  return <Page requireAccount>
    <RoomRequests key={user?.id} back={back} openChat={openChat} refresh={refresh} />
  </Page>;
}
