import { useState } from "react";
import { StyleSheet, TouchableOpacity, View } from "react-native";
import { router } from "expo-router";
import { vehicleType } from "./features";
import { listingKey } from "./listings";
import { useMarket } from "./Market";
import { colors, Icon, Text } from "./ui";

export function GroupActivity({ userId }: { userId: string }) {
  const { items, joined } = useMarket();
  const [limit, setLimit] = useState(3);
  const groups = items.filter((item) => item.type === "group")
    .filter((item) => item.ownerId === userId || joined.has(listingKey(item)));
  if (!groups.length) return null;
  const posted = groups.filter((item) => item.ownerId === userId).length;
  const interested = groups.filter((item) => item.ownerId !== userId && vehicleType(item.category)).length;
  const counts = [
    posted + " posted", (groups.length - posted - interested) + " joined",
    interested ? interested + (interested === 1 ? " vehicle interest" : " vehicle interests") : "",
  ];
  return (
    <View style={s.section}>
      <Text accessibilityRole="header" weight="heading" style={s.heading}>My group buys</Text>
      <Text style={s.summary}>{counts.filter(Boolean).join(" · ")}</Text>
      {groups.slice(0, limit).map((item) => {
        const type = vehicleType(item.category);
        const role = item.ownerId === userId ? "Posted" : type ? "Interested" : "Joined";
        return (
          <TouchableOpacity key={item.id} accessibilityRole="button" style={s.row}
            onPress={() => router.push({ pathname: "/listing", params: { kind: "group", id: item.id } })}>
            <View style={s.icon}>
              <Icon name={type === "Cars" ? "directions_car" : type ? "two_wheeler" : "group"} color={colors.blue} size={21} />
            </View>
            <View style={s.flex}>
              <Text weight="bold" numberOfLines={2} style={s.title}>{item.title}</Text>
              <Text style={s.summary}>{[role, item.city, item.status].filter(Boolean).join(" · ")}</Text>
            </View>
            <Icon name="chevron_right" color={colors.muted} size={22} />
          </TouchableOpacity>
        );
      })}
      {limit < groups.length && (
        <TouchableOpacity accessibilityRole="button" style={s.more} onPress={() => setLimit(limit + 6)}>
          <Text weight="bold" style={s.link}>Show more groups</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  section: { gap: 4 },
  heading: { fontSize: 19, letterSpacing: -0.5 },
  summary: { color: colors.muted, fontSize: 13, lineHeight: 20 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.line },
  icon: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  flex: { flex: 1, gap: 3 },
  title: { fontSize: 15, letterSpacing: -0.2 },
  more: { justifyContent: "center", alignItems: "center", minHeight: 44 },
  link: { color: colors.blue, fontSize: 13 },
});
