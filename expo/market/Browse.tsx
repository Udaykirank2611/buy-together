import { useState } from "react";
import { FlatList, Pressable, StyleSheet, TextInput, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { ListingRow, Spotlight } from "./Cards";
import { useDiscoveryLocation } from "./Location";
import { LocationPicker } from "./LocationPicker";
import { NotificationBell } from "./Notifications";
import { cityName, supportedCities } from "./geo";
import { useMarket } from "./Market";
import { useDiscoveryPages } from "./useDiscoveryPages";
import { containsText } from "./discovery";
import { useSession } from "./session";
import { OfferFilters } from "./OfferFilters";
import { emptyFilters, fields, isOtherPoster, selectOffers, visibleJoinedOffer } from "./offerFacets";
import { postAd } from "./navigation";
import { available, listingKey, type Listing } from "./listings";
import { vehicleType } from "./features";
import { SplitIntro } from "./SplitIntro";
import { colors, Empty, Icon, Loading, Text, Wordmark } from "./ui";

const sections = {
  Home: [{ label: "Split offers", icon: "local_offer" }, { label: "Group buys", icon: "group" }],
  Vehicles: [{ label: "Cars", icon: "directions_car" }, { label: "Bikes", icon: "two_wheeler" }],
  Saved: [{ label: "Saved", icon: "bookmark" }, { label: "Joined", icon: "group" }],
} as const;
type Section = keyof typeof sections;

function matches(item: Listing, section: Section, filter: number) {
  if (item.type === "room") return false;
  const vehicle = vehicleType(item.category);
  if (section === "Vehicles") return vehicle === sections.Vehicles[filter].label;
  return !vehicle && item.type === (filter === 0 ? "offer" : "group");
}

function contains(item: Listing, query: string) {
  if (item.type !== "room") return containsText(item.type, item, query);
  return [item.title, item.city, item.locality, item.bhk, item.propertyType, item.roomType, ...item.amenities]
    .join(" ").toLowerCase().includes(query);
}

export function Browse({ section, explore }: { section: Section; explore: () => void }) {
  const { items, saved, joined, loading, refreshing, refresh, error: initialError } = useMarket();
  const { user, profile } = useSession();
  const { width, fontScale } = useWindowDimensions();
  const { city, choose } = useDiscoveryLocation();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState(0);
  const [choices, setChoices] = useState(emptyFilters);
  const [notice, setNotice] = useState("");
  const query = search.trim().toLowerCase();
  const vehicles = section === "Vehicles";
  const home = section === "Home";
  const split = home && filter === 0;
  const collection = section === "Saved";
  const category = sections[section][filter];
  const eligible = items.filter(item => {
    if (collection) {
      if (!(filter ? joined : saved).has(listingKey(item))) return false;
      if (item.type !== "offer") return true;
      return filter ? visibleJoinedOffer(item.status, item.ownerId, user?.id) : available(item);
    }
    if (item.type === "offer" && !isOtherPoster(item.ownerId, user?.id)) return false;
    return matches(item, section, filter) && available(item);
  });
  const cities = [...new Set([...supportedCities, city, ...items.map(item => cityName(item.city))].filter(Boolean))].sort();
  const matching = eligible.filter(item => (!city || city === cityName(item.city)) && (!query || contains(item, query)));
  const offers = split ? matching.filter(item => item.type === "offer") : [];
  const refined = split && fields.some(field => choices[field].length);
  const results = refined ? selectOffers(offers, choices) : matching;
  const feature = vehicles && !query && results.length > 2
    ? results.filter(item => item.type !== "room" && item.image).slice(0, Math.min(3, results.length - 1))
    : [];
  const rows = results.filter(item => !feature.includes(item));
  const pages = useDiscoveryPages(collection ? "collection" : vehicles ? "vehicles" : split ? "offer" : "group", {
    city, query, vehicle: vehicles ? sections.Vehicles[filter].label : undefined,
    filters: refined ? choices : undefined,
  }, results.length);
  const allOffers = pages.summary?.offers ?? offers;
  const total = refined ? selectOffers(allOffers, choices).length : pages.summary?.count ?? results.length;
  const count = Math.max(0, total - feature.length);
  const error = initialError || (pages.failed ? "Couldn’t load more listings." : "");
  const filtered = !!query || !!city || refined;
  const noResults = filtered ? "No matches" : collection ? filter ? "No deals joined yet" : "No saved items yet"
    : "No " + category.label.toLowerCase() + " available";
  const message = filtered ? "Try a different search or change your filters."
    : collection ? filter ? "Join a group or reserve a split offer to find it here." : "Tap the bookmark on a listing to save it here."
    : "Pull down to check for new listings.";

  return <View style={s.page}>
    <View style={[s.row, s.header]}>
      {home ? <Wordmark /> : <Text weight="heading" style={s.heading}>{vehicles ? "Vehicles" : "My collection"}</Text>}
      <View style={s.headerActions}>
        <LocationPicker cities={cities} withBell={!!user} />
        {user && <NotificationBell />}
      </View>
    </View>
    <View style={s.toolbar}>
      <View style={s.search}>
        <Icon name="search" size={23} color={colors.muted} />
        <TextInput
          value={search} onChangeText={setSearch}
          accessibilityLabel={"Search " + category.label.toLowerCase()} autoCorrect={false} returnKeyType="search"
          placeholder={home && width < 360 * fontScale ? split ? "Search offers" : "Search groups"
            : vehicles ? "Search brand, model or city" : collection ? "Search your collection" : "Search " + category.label.toLowerCase()}
          placeholderTextColor={colors.muted} style={s.input} />
        {search.length > 0 && <Pressable accessibilityLabel="Clear search" hitSlop={8} accessibilityRole="button" onPress={() => setSearch("")}>
          <Icon name="cancel" color={colors.muted} size={19} />
        </Pressable>}
      </View>
      {home && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Post ad"
        onPress={() => postAd(split ? "offer" : "group")} style={s.post}>
        <Icon name="add" color={colors.blue} size={20} />
        <Text weight="bold" maxFontSizeMultiplier={1.25} style={s.postText}>Post ad</Text>
      </TouchableOpacity>}
    </View>
    <View style={s.filters} accessibilityRole="tablist">
      {sections[section].map(({ label, icon }, i) => (
        <Pressable key={label} accessibilityLabel={label} accessibilityRole="tab" aria-selected={filter === i}
          style={[s.filter, filter === i && s.selected]} onPress={() => setFilter(i)}>
          <Icon name={icon} size={19} filled={filter === i} color={filter === i ? colors.white : colors.muted} />
          <Text weight="bold" maxFontSizeMultiplier={1.2} numberOfLines={1}
            style={[s.filterText, filter === i && { color: colors.white }]}>{label}</Text>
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
      onEndReached={pages.request} onEndReachedThreshold={0.6}
      ListHeaderComponent={<>
        {split && !query && !refined && <SplitIntro />}
        {feature.length > 0 && <Spotlight items={feature} report={setNotice} />}
        {(rows.length > 0 || split) && <View style={[s.row, s.subhead]}>
          <Text weight="heading" style={s.sectionTitle}>{query ? "Search results" : collection ? filter ? "Joined deals" : "Saved items"
            : split ? "Latest split offers" : home ? "Open group buys" : (feature.length ? "More " : "Available ") + category.label.toLowerCase()}</Text>
          <Text weight="medium" style={s.muted}>{pages.counting ? "…" : count} {!pages.counting && count === 1 ? "listing" : "listings"}</Text>
        </View>}
        {split && <OfferFilters counting={pages.counting} offers={allOffers} interests={profile?.interests ?? []} value={choices} onChange={setChoices} />}
      </>}
      renderItem={({ item }) => <ListingRow item={item} highlightOffer={split} report={setNotice} />}
      ListEmptyComponent={pages.loading && !error ? <Loading /> : error ? <Empty icon="cloud_off" title="Couldn’t refresh listings" action="Try again" onPress={refresh} />
        : <Empty icon={filtered ? "search_off" : category.icon}
          title={noResults} message={message}
          action={filtered ? "Clear filters" : collection ? "Explore deals" : "Refresh"}
          onPress={filtered ? () => {
            if (refined) setChoices(emptyFilters);
            else { setSearch(""); if (city) choose(""); }
          } : collection ? explore : refresh} />}
    />}
  </View>;
}

const s = StyleSheet.create({
  page: { flex: 1, alignSelf: "center", width: "100%", maxWidth: 680 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  header: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 13, minHeight: 68, gap: 5 },
  headerActions: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 3, flexShrink: 1, maxWidth: "56%" },
  heading: { fontSize: 25, letterSpacing: -1, flexShrink: 1 },
  toolbar: { marginHorizontal: 18, flexDirection: "row", alignItems: "stretch", gap: 9 },
  search: { flex: 1, paddingHorizontal: 12, minHeight: 48, flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: "#F2F5FA", borderRadius: 15 },
  post: { flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: colors.soft, borderRadius: 15, paddingHorizontal: 12 },
  postText: { color: colors.blue, fontSize: 14 },
  input: { fontSize: 15, flex: 1, fontFamily: "medium", color: colors.ink, paddingVertical: 12, minWidth: 0 },
  filters: { flexDirection: "row", gap: 8, paddingHorizontal: 18, marginTop: 15, paddingBottom: 2 },
  filter: { flex: 1, flexDirection: "row", gap: 7, justifyContent: "center", minHeight: 44, paddingHorizontal: 7, paddingVertical: 10, alignItems: "center", borderRadius: 24, borderWidth: 1, borderColor: colors.line },
  filterText: { fontSize: 14, color: "#465670", flexShrink: 1 },
  selected: { backgroundColor: colors.blue, borderColor: colors.blue },
  warning: { padding: 12, marginHorizontal: 18, marginTop: 12, borderRadius: 14, backgroundColor: "#FFF0ED" },
  warningText: { color: colors.red, fontSize: 13 },
  content: { flexGrow: 1, paddingBottom: 18 },
  subhead: { paddingHorizontal: 18, marginTop: 20 },
  sectionTitle: { fontSize: 19, letterSpacing: -0.7, flexShrink: 1 },
  muted: { color: colors.muted, fontSize: 13 },
});
