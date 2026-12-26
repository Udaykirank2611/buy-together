import { useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { Account } from "@/market/Account";
import { Browse } from "@/market/Browse";
import { Chats } from "@/market/Chats";
import { openChat, Page, login } from "@/market/navigation";
import { useSession } from "@/market/session";
import { colors, Empty, Icon, Text } from "@/market/ui";

const tabs = [
  { name: "Home", icon: "home" },
  { name: "Vehicles", icon: "directions_car" },
  { name: "Saved", icon: "bookmark" },
  { name: "Chats", icon: "chat_bubble" },
  { name: "Account", icon: "person" },
] as const;

type Tab = typeof tabs[number]["name"];

export default function HomeScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, select] = useState<Tab>(params.tab === "Account" ? "Account" : "Home");
  const { user } = useSession();
  function screen() {
    if (tab === "Account") return <Account key={user?.id} />;
    if (!user && (tab === "Chats" || tab === "Saved")) {
      const chats = tab === "Chats";
      return <Empty
        icon={chats ? "chat_bubble" : "bookmark"}
        title={chats ? "Your conversations" : "Your saved items"}
        message={chats ? "Sign in to see your group discussions and seller chats." : "Sign in to find your saved offers and buying groups on any device."}
        action="Sign in with Google" onPress={login}
      />;
    }
    if (tab === "Chats") return user && <Chats key={user.id} userId={user.id} openChat={openChat} />;
    return <Browse key={tab} section={tab} explore={() => select("Home")} />;
  }
  return (
    <Page>
      <View style={s.content}>{screen()}</View>
      <View style={s.tabs} accessibilityRole="tablist">
        {tabs.map(({ name, icon }) => {
          const active = name === tab;
          const color = active ? colors.blue : colors.muted;
          return (
            <Pressable key={name} accessibilityRole="tab" aria-selected={active} accessibilityLabel={name}
              onPress={() => select(name)} style={s.tab}>
              <Icon name={icon} filled={active} size={25} color={color} />
              <Text maxFontSizeMultiplier={1.15} weight={active ? "bold" : "medium"} style={[s.label, { color }]}>{name}</Text>
            </Pressable>
          );
        })}
      </View>
    </Page>
  );
}

const s = StyleSheet.create({
  content: { flex: 1 },
  tabs: { flexDirection: "row", borderTopColor: colors.line, borderTopWidth: 1, paddingVertical: 5, paddingHorizontal: 6 },
  tab: { flex: 1, minHeight: 54, justifyContent: "center", alignItems: "center", gap: 4 },
  label: { fontSize: 11.5 },
});
