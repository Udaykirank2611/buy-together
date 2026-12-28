import { useState } from "react";
import { ActivityIndicator, StyleSheet, TouchableOpacity, View } from "react-native";
import { router } from "expo-router";
import { useMarket } from "./Market";
import { EditSplitLink } from "./EditSplitLink";
import { matchesSplit, needsRating, sharePrice, splitDate, splitList, splitStatus, type SplitFilter } from "./splitDisplay";
import type { SplitHistory } from "./splits";
import { colors, Icon, money, Text } from "./ui";

const filters = [
  { key: "posted", label: "Posted", empty: "You haven’t posted any split offers yet." },
  { key: "joined", label: "Joined", empty: "You haven’t joined any split offers yet." },
  { key: "completed", label: "Completed", empty: "Your completed splits will appear here." },
] as const;

function SplitRow({ split }: { split: SplitHistory }) {
  const posted = split.role === "posted";
  const status = splitStatus(split);
  const accent = status === "Completed" ? colors.green : ["Open", "Full"].includes(status) ? colors.blue : colors.muted;
  const partner = split.partners[0]?.name || "Community member";
  const action = posted ? "Interested people" : needsRating(split) ? "Rate seller" : "View split";
  const current = split.partners.filter(person => !person.left).length;
  const open = (history = false) => router.push({
    pathname: "/listing", params: { kind: "offer", id: split.id, ...(history ? { history: "1" } : {}) },
  });
  return (
    <View style={s.card}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={"View offer " + split.title}
        style={s.details} onPress={() => open()}>
      <View style={s.row}>
        <Text style={[s.caption, s.flex]}>{posted ? "Posted" : "Joined"} · {splitDate(split.left ? split.createdAt : split.completedAt ?? split.createdAt)}</Text>
        <Text weight="bold" style={[s.caption, { color: accent }]}>{status}</Text>
      </View>
      <View style={s.row}>
        <View style={s.flex}>
          <Text weight="bold" style={s.title} numberOfLines={2}>{split.title}</Text>
          <Text numberOfLines={1} style={s.meta}>
            {!split.left && money(sharePrice(split)) + " share · "}
            {posted ? current + " joined" + (current < split.partners.length ? " · " + (split.partners.length - current) + " left" : "") :
              "Seller · " + partner}
          </Text>
        </View>
        <Icon name="chevron_right" size={22} color={colors.muted} />
      </View>
      </TouchableOpacity>
      <View style={s.actions}>
        <EditSplitLink offer={split} owner={posted} />
        <TouchableOpacity accessibilityRole="button" style={s.action} onPress={() => open(true)}>
          <Text weight="bold" style={s.link}>{action}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export function SplitDashboard() {
  const { splits, splitsError, refresh, loading } = useMarket();
  const [filter, setFilter] = useState<SplitFilter>();
  const [limit, setLimit] = useState(4);
  const visible = splitList(splits, filter);
  const pending = splits.filter(needsRating).length;
  function choose(next?: SplitFilter) {
    setFilter(next === filter ? undefined : next);
    setLimit(4);
  }
  return (
    <View style={s.section}>
      <View style={s.row}>
        <Text accessibilityRole="header" weight="heading" style={s.heading}>My splits</Text>
        {filter ? (
          <TouchableOpacity accessibilityRole="button" hitSlop={10} onPress={() => choose()}>
            <Text weight="bold" style={s.link}>Show all</Text>
          </TouchableOpacity>
        ) : pending > 0 && (
          <TouchableOpacity accessibilityRole="button" hitSlop={10} onPress={() => choose("rate")} style={s.pending}>
            <Icon name="star" color="#B47200" size={17} filled />
            <Text weight="bold" style={s.link}>To rate ({pending})</Text>
          </TouchableOpacity>
        )}
      </View>
      {loading ? <ActivityIndicator color={colors.blue} /> : splitsError ? (
        <TouchableOpacity accessibilityRole="button" onPress={refresh} style={s.card}>
          <Text accessibilityRole="alert" style={s.meta}>{splitsError}</Text>
          <Text weight="bold" style={s.link}>Try again</Text>
        </TouchableOpacity>
      ) : <>
        <View style={s.filters}>
          {filters.map(({ key, label }) => {
            const active = key === filter;
            const count = splits.filter((s) => matchesSplit(s, key)).length;
            return (
              <TouchableOpacity key={key} accessibilityRole="button" accessibilityState={{ selected: active }}
                accessibilityLabel={count + " " + label} onPress={() => choose(key)}
                style={[s.counter, active && s.selected]}>
                <Text weight="heading" style={[s.count, active && s.white]}>{count}</Text>
                <Text weight="bold" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15}
                  style={[s.caption, active && s.white]}>{label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {visible.slice(0, limit).map((split) => <SplitRow key={split.id} split={split} />)}
        {!visible.length && <Text style={s.meta}>
          {filter === "rate" ? "You’re all caught up on ratings." :
            filters.find((f) => f.key === filter)?.empty ?? "Post or join a split offer to start your history."}
        </Text>}
        {limit < visible.length && (
          <TouchableOpacity accessibilityRole="button" style={s.more} onPress={() => setLimit(limit + 8)}>
            <Text weight="bold" style={s.link}>Show more splits</Text>
          </TouchableOpacity>
        )}
      </>}
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  section: { gap: 10 },
  heading: { fontSize: 19, letterSpacing: -0.5 },
  pending: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 28 },
  filters: { flexDirection: "row", gap: 8, marginBottom: 3 },
  counter: { flex: 1, alignItems: "center", paddingVertical: 11, backgroundColor: colors.soft, borderRadius: 16 },
  selected: { backgroundColor: colors.blue },
  count: { fontSize: 22, lineHeight: 29, color: colors.blue },
  white: { color: colors.white },
  caption: { color: "#516380", fontSize: 12 },
  card: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, borderWidth: 1, borderColor: colors.line },
  details: { gap: 7, paddingVertical: 3 },
  actions: { flexDirection: "row", alignItems: "center", gap: 12, flexWrap: "wrap" },
  action: { justifyContent: "center", minHeight: 44 },
  title: { fontSize: 16, letterSpacing: -0.3 },
  meta: { color: colors.muted, fontSize: 13, lineHeight: 20, marginTop: 2 },
  link: { color: colors.blue, fontSize: 13 },
  more: { alignItems: "center", justifyContent: "center", minHeight: 44 },
});
