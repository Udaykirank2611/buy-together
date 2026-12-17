import { Page, openChat, back } from "@/market/navigation";
import { RoomRequests } from "@/market/RoomRequests";
import { useMarket } from "@/market/Market";
import { useSession } from "@/market/session";

export default function Requests() {
  const { refresh } = useMarket();
  const { user } = useSession();
  return <Page requireAccount>
    <RoomRequests key={user?.id} back={back} openChat={openChat} refresh={refresh} />
  </Page>;
}
