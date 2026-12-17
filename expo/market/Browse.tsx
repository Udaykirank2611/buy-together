import { useState } from "react";
import { router } from "expo-router";
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ListingRow, Spotlight } from "./Cards";
import { useMarket } from "./Market";
import { available, listingKey, type Listing } from "./listings";
import { useSession } from "./session";
import { colors, Empty, Icon, Loading, Text, Wordmark } from "./ui";

type Section = "Deals" | "Rooms" | "Saved";
const sections = {
  Deals: ["All deals", "Group buys", "Split offers"],
  Rooms: ["All rooms", "Available", "Wanted"],
  Saved: ["Saved", "Joined"],
};

function matches(item: Listing, section: Section, filter: number) {
  if (section === "Rooms") return item.type === "room" && (!filter || item.kind === (filter === 1 ? "have_room" : "need_room"));
  if (section === "Saved") return true;
  return item.type !== "room" && (!filter || item.type === (filter === 1 ? "group" : "offer"));
}

function LocationPicker({ city, cities, choose }: { city: string; cities: string[]; choose: (city: string) => void }) {
  const [open, setOpen] = useState(false);
  const { bottom } = useSafeAreaInsets();
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={"Choose city, " + (city || "All cities")}
        onPress={() => setOpen(true)} style={s.location}>
        <Icon name="location_on" size={18} color={colors.blue} filled />
        <Text weight="bold" numberOfLines={1} style={s.city}>{city || "All cities"}</Text>
        <Icon name="expand_more" size={17} color={colors.muted} />
      </Pressable>
      <Modal animationType="fade" transparent visible={open} onRequestClose={() => setOpen(false)}>
        <View style={s.shade}>
          <Pressable accessibilityLabel="Close" onPress={() => setOpen(false)} style={StyleSheet.absoluteFill} />
          <View style={[s.sheet, { paddingBottom: bottom + 14 }]}>
            <View style={s.row}>
              <Text weight="heading" style={s.sectionTitle}>Choose your city</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setOpen(false)} hitSlop={10}>
                <Icon name="close" />
              </Pressable>
            </View>
            <ScrollView>
              {["", ...cities].map(option => (
                <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected: option === city }}
                  style={s.option} onPress={() => { choose(option); setOpen(false); }}>
                  <Text weight="medium" style={{ fontSize: 16 }}>{option || "All cities"}</Text>
                  {option === city && <Icon name="check" color={colors.blue} />}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

function contains(item: Listing, query: string) {
  const fields = item.type === "room"
    ? [item.locality, item.bhk, item.propertyType, item.roomType, ...item.amenities]
    : [item.brand, item.area, item.category, item.type === "group" ? item.variant : item.store];
  return [item.title, item.city, ...fields].join(" ").toLowerCase().includes(query);
}

export function Browse({ section, explore }: { section: Section; explore: () => void }) {
  const { user } = useSession();
  const { items, saved, joined, roomIds, loading, refreshing, refresh, error } = useMarket();
  const [city, setCity] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState(0);
  const [notice, setNotice] = useState("");
  const query = search.trim().toLowerCase();
  const rooms = section === "Rooms";
  const deals = section === "Deals";
  const collection = section === "Saved";
  const eligible = items.filter(item => {
    if (collection) return (filter ? joined : saved).has(listingKey(item));
    if (item.type === "room" && !roomIds.has(item.id)) return false;
    return matches(item, section, filter) && available(item);
  });
  const cities = [...new Set(items.map(item => item.city).filter(Boolean))].sort();
  const results = eligible.filter(item => (!city || city === item.city) && (!query || contains(item, query)));
  const feature = deals && !filter && !query && results.length > 2
    ? results.filter(item => item.type !== "room" && item.image).slice(0, Math.min(3, results.length - 1))
    : [];
  const rows = results.filter(item => !feature.includes(item));
  const filtered = !!query || !!city || (!collection && filter !== 0);
  const noResults = filtered ? "No matches" : rooms ? "No rooms available" : deals ? "No open deals"
    : filter ? "No deals joined yet" : "No saved items yet";
  const message = filtered ? "Try a different search or change your filters."
    : collection ? filter ? "Join a group or reserve a split offer to find it here." : "Tap the bookmark on any deal or room to keep it here."
    : "Pull down to check for new listings.";

  return <View style={s.page}>
    <View style={[s.row, s.header]}>
      {deals ? <Wordmark /> : <Text weight="heading" style={s.heading}>{rooms ? "Rooms" : "My collection"}</Text>}
      {rooms && user ? (
        <Pressable accessibilityRole="button" style={s.requests} onPress={() => router.push("/requests")}>
          <Icon name="group" color={colors.blue} size={19} />
          <Text weight="bold" style={s.blue}>Requests</Text>
        </Pressable>
      ) : <LocationPicker city={city} cities={cities} choose={setCity} />}
    </View>
    <View style={s.search}>
      <Icon name="search" size={23} color={colors.muted} />
      <TextInput
        value={search} onChangeText={setSearch}
        accessibilityLabel={"Search " + section.toLowerCase()} autoCorrect={false} returnKeyType="search"
        placeholder={rooms ? "Search by locality, city or room type" : collection ? "Search your collection" : "Search deals, brands and more"}
        placeholderTextColor={colors.muted} style={s.input} />
      {search.length > 0 && <Pressable accessibilityLabel="Clear search" hitSlop={8} accessibilityRole="button" onPress={() => setSearch("")}>
        <Icon name="cancel" color={colors.muted} size={19} />
      </Pressable>}
    </View>
    <View style={s.filters}>
      {sections[section].map((name, i) => (
        <Pressable key={name} accessibilityRole="button" accessibilityState={{ selected: filter === i }}
          style={[s.filter, filter === i && s.selected]} onPress={() => setFilter(i)}>
          <Text weight="bold" maxFontSizeMultiplier={1.2} numberOfLines={1}
            style={[s.filterText, filter === i && { color: colors.white }]}>{name}</Text>
        </Pressable>
      ))}
    </View>
    {!!(error || notice) && (
      <Pressable style={s.warning} onPress={() => { setNotice(""); void refresh(); }}>
        <Text style={s.warningText}>{notice || error} Tap to refresh.</Text>
      </Pressable>
    )}
    {loading ? <Loading /> : <FlatList
      key={section + city + filter + query}
      refreshing={refreshing} onRefresh={refresh} keyboardShouldPersistTaps="handled"
      data={rows} keyExtractor={listingKey} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}
      ListHeaderComponent={<>
        {feature.length > 0 && <Spotlight items={feature} report={setNotice} />}
        {rows.length > 0 && <View style={[s.row, s.subhead]}>
          <Text weight="heading" style={s.sectionTitle}>{query ? "Search results" : rooms ? "Room listings"
            : collection ? filter ? "Joined deals" : "Saved items" : feature.length > 0 ? "More deals" : "Explore deals"}</Text>
          <Text weight="medium" style={s.muted}>{rows.length} {rows.length === 1 ? "listing" : "listings"}</Text>
        </View>}
      </>}
      renderItem={({ item }) => <ListingRow item={item} report={setNotice} />}
      ListEmptyComponent={error ? <Empty icon="cloud_off" title="Couldn’t refresh listings" action="Try again" onPress={refresh} />
        : <Empty icon={filtered ? "search_off" : rooms ? "home" : collection ? "bookmark" : "local_offer"}
          title={noResults} message={message}
          action={filtered ? "Clear filters" : collection ? "Explore deals" : "Refresh"}
          onPress={filtered ? () => { setSearch(""); setCity(""); setFilter(0); } : collection ? explore : refresh} />}
    />}
  </View>;
}

const s = StyleSheet.create({
  page: { flex: 1, alignSelf: "center", width: "100%", maxWidth: 680 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  header: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 13, minHeight: 68 },
  heading: { fontSize: 25, letterSpacing: -1, flexShrink: 1 },
  location: { flexDirection: "row", alignItems: "center", gap: 3, minHeight: 42, flexShrink: 1 },
  city: { fontSize: 13, flexShrink: 1 },
  shade: { flex: 1, backgroundColor: "#10234277", justifyContent: "flex-end" },
  sheet: { backgroundColor: colors.white, paddingTop: 23, paddingHorizontal: 22, gap: 14, maxHeight: "80%", borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  option: { minHeight: 54, flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  requests: { flexDirection: "row", gap: 6, alignItems: "center", backgroundColor: colors.soft, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 20 },
  blue: { color: colors.blue, fontSize: 13 },
  search: { marginHorizontal: 18, paddingHorizontal: 14, minHeight: 48, flexDirection: "row", alignItems: "center", gap: 9, backgroundColor: "#F2F5FA", borderRadius: 15 },
  input: { fontSize: 15, flex: 1, fontFamily: "medium", color: colors.ink, paddingVertical: 12, minWidth: 0 },
  filters: { flexDirection: "row", gap: 8, paddingHorizontal: 18, marginTop: 15, paddingBottom: 2 },
  filter: { flexGrow: 1, flexShrink: 1, paddingHorizontal: 7, paddingVertical: 10, alignItems: "center", borderRadius: 24, borderWidth: 1, borderColor: colors.line },
  filterText: { fontSize: 13, color: "#465670" },
  selected: { backgroundColor: colors.blue, borderColor: colors.blue },
  warning: { padding: 12, marginHorizontal: 18, marginTop: 12, borderRadius: 14, backgroundColor: "#FFF0ED" },
  warningText: { color: colors.red, fontSize: 13 },
  content: { flexGrow: 1, paddingBottom: 18 },
  subhead: { paddingHorizontal: 18, marginTop: 20 },
  sectionTitle: { fontSize: 19, letterSpacing: -0.7 },
  muted: { color: colors.muted, fontSize: 13 },
});
