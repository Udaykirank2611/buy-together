import { useLocalSearchParams } from "expo-router";
import { ChatThread } from "@/market/Chats";
import { Page, back } from "@/market/navigation";
import { useSession } from "@/market/session";
import { Empty } from "@/market/ui";

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  return <Page requireAccount>
    {user && typeof id === "string" && /^[\da-f-]{36}$/i.test(id)
      ? <ChatThread key={user.id + id} userId={user.id} id={id} back={back} />
      : <Empty icon="chat" title="Chat unavailable" onPress={back} action="Go back" />}
  </Page>;
}
