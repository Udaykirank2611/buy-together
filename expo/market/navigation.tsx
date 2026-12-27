import { router } from "expo-router";
import { StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { ReactNode } from "react";
import { colors, Loading } from "./ui";
import { useSession } from "./session";
import { Account } from "./Account";
import type { Listing } from "./listings";

export function back() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

export const login = () => router.push("/sign-in");
export const postAd = (kind: "offer" | "group") => router.push({ pathname: "/post", params: { kind } });
export const openChat = (id: string) => router.push({ pathname: "/chat", params: { id } });
export const openListing = (item: Pick<Listing, "type" | "id">) => router.push({ pathname: "/listing", params: { kind: item.type, id: item.id } });

export function Page({ children, requireAccount = false }: { children: ReactNode; requireAccount?: boolean }) {
  const { user, profile, loading, hasSession } = useSession();
  const needsProfile = hasSession && !profile?.complete;
  const account = needsProfile || (requireAccount && !user);
  return (
    <SafeAreaView style={s.screen}>
      {loading ? <Loading /> : account ? <AccountPage /> : children}
    </SafeAreaView>
  );
}

export function AccountPage() {
  return <Account onBack={router.canGoBack() ? back : undefined} />;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
});
