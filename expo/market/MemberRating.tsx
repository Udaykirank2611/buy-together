import { StyleSheet, View } from "react-native";
import { useMarket } from "./Market";
import { colors, Icon, Text } from "./ui";

export function MemberRating({ id, label, compact = false, light = false }: {
  id: string | null; label?: string; compact?: boolean; light?: boolean;
}) {
  const { ratings, ratingsError, loading } = useMarket();
  if (!id || loading) return null;
  const score = ratings[id];
  const count = score?.count ?? 0;
  const countLabel = count + (count === 1 ? " rating" : " ratings");
  const fallback = ratingsError ? "Rating unavailable" : "No ratings yet";
  const value = count ? score.average.toFixed(1) : "";
  const tint = light ? colors.white : colors.muted;
  return (
    <View accessible accessibilityLabel={[label, count ? value + " out of 5, " + countLabel : fallback].filter(Boolean).join(", ")}
      style={s.row}>
      {!!label && <Text weight="medium" style={[s.label, { color: tint }]}>{label}</Text>}
      <Icon name="star" filled={!!count} color={count ? (light ? "#FFD465" : "#B47200") : tint} size={compact ? 15 : 17} />
      <Text numberOfLines={1} weight="medium" style={[s.value, { color: tint }, compact && s.small]}>
        {count ? <><Text weight="bold" style={{ color: light ? colors.white : colors.ink }}>{value}</Text>
          {" (" + (compact ? count : countLabel) + ")"}</> : fallback}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 4, marginVertical: 2 },
  label: { fontSize: 13 },
  value: { flexShrink: 1, fontSize: 13 },
  small: { fontSize: 12 },
});
