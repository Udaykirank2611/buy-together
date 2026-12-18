import { StyleSheet, View } from "react-native";
import { usePathname } from "expo-router";
import { roomsEnabled } from "./features";
import { colors, Empty, Icon, Text } from "./ui";

export function RoomsStatus() {
  const pathname = usePathname();
  if (roomsEnabled || pathname !== "/") return null;
  return (
    <View accessible accessibilityLabel="Rooms, coming soon" accessibilityState={{ disabled: true }} style={s.row}>
      <View style={s.icon}><Icon name="home" size={22} color={colors.blue} /></View>
      <Text weight="bold" style={s.title}>Rooms</Text>
      <View style={s.status}>
        <Icon name="lock" size={15} color={colors.muted} />
        <Text weight="medium" style={s.caption}>Coming soon</Text>
      </View>
    </View>
  );
}

export function RoomsLocked({ back }: { back: () => void }) {
  return (
    <Empty icon="lock" title="Rooms are coming soon" message="Room listings and requests are temporarily locked."
      action="Go back" onPress={back} />
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", borderRadius: 18, padding: 14, gap: 10, backgroundColor: colors.bg },
  icon: { alignItems: "center", justifyContent: "center", width: 38, height: 38, borderRadius: 12, backgroundColor: colors.soft },
  title: { flex: 1, fontSize: 16 },
  status: { flexDirection: "row", alignItems: "center", gap: 5, flexShrink: 1 },
  caption: { fontSize: 13, color: colors.muted, flexShrink: 1 },
});
