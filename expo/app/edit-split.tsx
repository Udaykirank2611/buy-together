import { useLocalSearchParams } from "expo-router";
import { Page } from "@/market/navigation";
import { EditSplit } from "@/market/EditSplit";
import { useSession } from "@/market/session";

export default function EditSplitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  return (
    <Page requireAccount>
      {user && <EditSplit key={user.id + ":" + id} id={id} userId={user.id} />}
    </Page>
  );
}
