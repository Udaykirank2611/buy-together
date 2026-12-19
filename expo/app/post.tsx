import { useLocalSearchParams } from "expo-router";
import { Page } from "@/market/navigation";
import { PostAd } from "@/market/PostAd";
import { useSession } from "@/market/session";

export default function PostScreen() {
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  const { user } = useSession();
  return (
    <Page requireAccount>
      <PostAd key={user?.id + ":" + kind} kind={kind === "group" ? "group" : "offer"} />
    </Page>
  );
}
