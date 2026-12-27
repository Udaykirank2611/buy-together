import { useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { type Listing, listingKey, available } from "./listings";
import { useListingDistance } from "./Location";
import { useMarket } from "./Market";
import { useSession } from "./session";
import { login, openListing } from "./navigation";
import { Text, Icon, colors, money } from "./ui";
import { Photo } from "./Photo";
import { MemberRating } from "./MemberRating";

function Bookmark({ item, overlay = false, report }: { item: Listing; overlay?: boolean; report: (value: string) => void }) {
  const { saved, toggleSave } = useMarket();
  const { user } = useSession();
  const [busy, setBusy] = useState(false);
  const selected = saved.has(listingKey(item));
  async function toggle() {
    if (!user) return login();
    setBusy(true);
    report("");
    try {
      await toggleSave(item);
    } catch (cause) {
      report(cause instanceof Error ? cause.message : "Couldn’t save this listing.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={(selected ? "Unsave " : "Save ") + item.title}
      accessibilityState={{ selected, busy }} disabled={busy} onPress={toggle}
      hitSlop={5} style={[s.bookmark, overlay && s.overlayBookmark]}>
      {busy ? <ActivityIndicator color={colors.blue} /> :
        <Icon name="bookmark" size={22} filled={selected} color={selected ? colors.blue : colors.ink} />}
    </Pressable>
  );
}

function label(item: Listing) {
  if (item.type === "room") return item.kind === "have_room" ? "Room available" : "Room wanted";
  return item.type === "offer" ? "Split offer" : "Group buy";
}

function price(item: Listing) {
  if (item.type === "room") return (item.kind === "need_room" ? "Up to " : "") + money(item.monthly) + " / month";
  if (item.type === "offer") return money(item.piecePrice) + " each";
  if (item.targetDiscount > 0) return money(item.targetDiscount) + " target discount";
  return item.budget > 0 ? money(item.budget) + " budget" : "Price on request";
}

function activity(item: Listing) {
  if (item.type === "offer") {
    if (item.completedAt) return "Completed";
    if (item.status === "Closed") return "Closed";
    if (Date.parse(item.expiresAt) <= Date.now()) return "Expired";
    if (item.status === "Full") return "Fully reserved";
  }
  if (!available(item)) return "Unavailable";
  if (item.type === "room") return [item.locality, item.city].filter(Boolean).join(", ");
  if (item.type === "group") return item.joined + " of " + item.capacity + " buyers";
  return item.pieces - item.piecesClaimed + " of " + item.pieces + " left";
}

function Distance({ item, overlay = false }: { item: Listing; overlay?: boolean }) {
  const distance = useListingDistance(item);
  if (!distance) return null;
  return (
    <View style={[s.meta, overlay && s.heroDistance]}>
      <Icon name="near_me" size={15} color={colors.blue} filled />
      <Text weight="bold" style={s.distance}>{distance}</Text>
    </View>
  );
}

export function Spotlight({ items, report }: { items: Listing[]; report: (message: string) => void }) {
  const { width: screen } = useWindowDimensions();
  const width = Math.min(screen, 680) - 36;
  const [index, setIndex] = useState(0);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  return <View style={s.spotlight}>
    <ScrollView ref={scroll} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
      style={{ width }} decelerationRate="fast" scrollEventThrottle={40}
      onScroll={({ nativeEvent }) => setIndex(Math.round(nativeEvent.contentOffset.x / width))}>
      {items.map(item => (
        <View key={listingKey(item)} style={[s.hero, { width, minHeight: Math.min(300, Math.round(width * 0.65)) }]}>
          <View style={s.heroBody}>
            <Photo hero style={StyleSheet.absoluteFill} item={item} uri={item.type === "room" ? item.photos[0] : item.image}
              fallback={() => openListing(item)} />
            <LinearGradient pointerEvents="none" colors={["#06152E00", "#06152E28", "#06152EE6"]} locations={[0, 0.38, 1]} style={StyleSheet.absoluteFill} />
            <View style={s.heroMeta} pointerEvents="none">
              <View style={s.heroTag}>
                <Icon name={item.type === "offer" ? "sell" : "group"} color="white" size={16} filled />
                <Text weight="bold" style={s.tagText}>{label(item)}</Text>
              </View>
              <Distance item={item} overlay />
            </View>
            <Pressable onPress={() => openListing(item)} accessibilityRole="button" style={s.heroText}>
              <View style={s.flex}>
                <Text weight="heading" style={s.heroTitle} numberOfLines={1}>{item.title}</Text>
                <Text weight="medium" numberOfLines={1} style={s.heroSubtitle}>{price(item)}</Text>
                <MemberRating id={item.ownerId} label="Organizer" compact light />
              </View>
              <View style={s.roundArrow}><Icon name="arrow_forward" color="white" size={21} /></View>
            </Pressable>
          </View>
          <Bookmark overlay item={item} report={report} />
        </View>
      ))}
    </ScrollView>
    {items.length > 1 && <View style={s.dots}>
      {items.map((item, i) => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={"Show " + item.title}
        hitSlop={6} onPress={() => scroll.current?.scrollTo({ x: i * width, animated: true })} style={[s.dot, i === index && s.active]} />)}
    </View>}
  </View>;
}

export function ListingRow({ item, highlightOffer, report }: {
  item: Listing; highlightOffer: boolean; report: (message: string) => void;
}) {
  const joined = useMarket().joined.has(listingKey(item));
  if (highlightOffer && item.type === "offer") {
    const saving = item.originalPrice - item.piecePrice;
    const location = [item.area, item.city].filter(Boolean).join(", ");
    return (
      <View style={s.offerCard}>
        <View style={s.offerBody}>
          <View style={s.offerTop}>
            <Photo thumbnail style={s.offerThumb} item={item} uri={item.image} fallback={() => openListing(item)} />
            <Pressable accessibilityRole="button" onPress={() => openListing(item)} style={s.offerSummary}>
              <View style={s.offerHeading}>
                <Text numberOfLines={2} weight="bold" style={s.offerTitle}>{item.title}</Text>
                {!!location && <View style={s.meta}>
                  <Icon name="location_on" color={colors.muted} size={15} />
                  <Text numberOfLines={1} style={s.caption}>{location}</Text>
                </View>}
              </View>
              {!!(item.store || item.brand) && <Text numberOfLines={1} style={s.caption}>
                {[item.store, item.brand !== item.store && item.brand].filter(Boolean).join(" · ")}
              </Text>}
              <Distance item={item} />
              <MemberRating id={item.ownerId} label="Seller" compact />
              <Text weight="bold" style={s.offerPrice}>{money(item.piecePrice)} <Text weight="medium" style={s.perPiece}>each</Text></Text>
              {saving > 0 && <Text weight="bold" style={s.savings}>Save {money(saving)} per piece</Text>}
            </Pressable>
          </View>
          <Pressable accessibilityRole="button" onPress={() => openListing(item)} style={s.offerFooter}>
            <View style={s.flex}>
              <Text weight="medium" style={s.caption}>{joined ? "Reserved" : activity(item)}</Text>
              <View style={s.track}>
                <View style={[s.progress, { width: `${100 * item.piecesClaimed / item.pieces}%` }]} />
              </View>
            </View>
            <View style={s.offerAction}>
              <Text weight="bold" style={s.offerLink}>View offer</Text>
              <Icon name="arrow_forward" size={17} color={colors.blue} />
            </View>
          </Pressable>
        </View>
        <Bookmark item={item} report={report} overlay />
      </View>
    );
  }
  if (item.type === "room") {
    const wanted = item.kind === "need_room";
    const facts = [item.propertyType, item.bhk, item.roomType].filter(Boolean).join("  ·  ");
    return (
      <View style={s.roomCard}>
        {!wanted && item.photos.length > 0 && <Photo item={item} uri={item.photos[0]} style={s.roomPhoto} fallback={() => openListing(item)} />}
        <Pressable accessibilityRole="button" onPress={() => openListing(item)}>
          <View style={s.roomContent}>
            <View style={s.roomLabel}>
              <Icon name={wanted ? "person_search" : "home"} size={20} color={colors.blue} />
              <Text weight="bold" style={s.type}>{label(item)}</Text>
            </View>
            <Text weight="heading" numberOfLines={2} style={s.roomTitle}>{item.title}</Text>
            <View style={s.meta}>
              <Icon name="location_on" size={17} color={colors.muted} />
              <Text style={s.caption}>{activity(item)}</Text>
            </View>
            {!!facts && <Text numberOfLines={2} style={s.roomFacts}>{facts}</Text>}
            <View style={s.roomFooter}>
              <Text weight="bold" style={s.roomPrice}>{price(item)}</Text>
              <Icon name="arrow_forward" color={colors.blue} size={21} />
            </View>
          </View>
        </Pressable>
        <Bookmark item={item} report={report} overlay />
      </View>
    );
  }
  return <View style={s.row}>
    <View style={s.open}>
      <Photo thumbnail style={s.thumb} item={item} uri={item.image} fallback={() => openListing(item)} />
      <Pressable accessibilityRole="button" style={s.info} android_ripple={{ color: colors.soft }}
        onPress={() => openListing(item)}>
        <Text weight="bold" numberOfLines={1} style={[s.type, item.type === "offer" && { color: colors.green }]}>
          {joined ? "Joined" : label(item)}{item.city ? "  ·  " + item.city : ""}
        </Text>
        <Text weight="bold" numberOfLines={1} style={s.name}>{item.title}</Text>
        <Text weight="medium" numberOfLines={1} style={s.price}>{price(item)}</Text>
        <View style={s.meta}>
          <Icon name={item.type === "offer" ? "inventory_2" : "group"} size={16} color={colors.muted} />
          <Text numberOfLines={1} style={s.caption}>{activity(item)}</Text>
        </View>
        <Distance item={item} />
        <MemberRating id={item.ownerId} label={item.type === "offer" ? "Seller" : "Organizer"} compact />
      </Pressable>
    </View>
    <Bookmark item={item} report={report} />
  </View>;
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  spotlight: { marginHorizontal: 18, marginTop: 18 },
  hero: { borderRadius: 22, overflow: "hidden", backgroundColor: colors.soft },
  heroBody: { flexGrow: 1, justifyContent: "space-between", gap: 16, padding: 14, paddingBottom: 17 },
  heroMeta: { alignItems: "flex-start", marginRight: 92, gap: 5 },
  heroTag: { flexDirection: "row", gap: 5, alignItems: "center", backgroundColor: colors.blue, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 18 },
  tagText: { fontSize: 12, color: "white", flexShrink: 1 },
  heroDistance: { maxWidth: "100%", backgroundColor: "#FFFFFFF5", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 16 },
  heroText: { marginHorizontal: 4, flexDirection: "row", alignItems: "center", gap: 8 },
  heroTitle: { fontSize: 24, color: "white", letterSpacing: -0.65 },
  heroSubtitle: { color: "#F0F5FF", fontSize: 14 },
  roundArrow: { borderRadius: 24, width: 40, height: 40, borderColor: "#FFFFFF90", borderWidth: 1.2, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF22" },
  bookmark: { position: "absolute", right: -6, top: 7, width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  overlayBookmark: { top: 13, right: 13, borderRadius: 20, backgroundColor: "#FFFFFFF5" },
  dots: { marginTop: 13, flexDirection: "row", gap: 7, alignSelf: "center" },
  dot: { backgroundColor: "#D6DEEC", height: 6, width: 6, borderRadius: 8 },
  active: { backgroundColor: colors.blue, width: 20 },
  offerCard: { marginHorizontal: 18, marginTop: 14, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  offerBody: { gap: 15, padding: 14 },
  offerTop: { flexDirection: "row", gap: 14, alignItems: "center" },
  offerThumb: { width: "32%", maxWidth: 150, aspectRatio: 1, borderRadius: 14 },
  offerSummary: { flex: 1, gap: 2 },
  offerHeading: { paddingRight: 38, minHeight: 36, gap: 2 },
  offerTitle: { fontSize: 18, letterSpacing: -0.4 },
  offerPrice: { fontSize: 20, color: colors.blue, marginTop: 3, letterSpacing: -0.55 },
  perPiece: { color: colors.muted, fontSize: 13 },
  savings: { color: colors.green, fontSize: 12 },
  offerFooter: { borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, flexDirection: "row", alignItems: "center", gap: 30 },
  track: { height: 5, marginTop: 6, backgroundColor: "#E7EDFA", borderRadius: 4, overflow: "hidden" },
  progress: { height: 5, backgroundColor: colors.blue, borderRadius: 4 },
  offerAction: { backgroundColor: colors.soft, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 6 },
  offerLink: { color: colors.blue, fontSize: 13 },
  row: { position: "relative", marginHorizontal: 18, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  roomCard: { marginHorizontal: 18, marginTop: 16, borderWidth: 1, borderRadius: 21, borderColor: colors.line, overflow: "hidden" },
  roomPhoto: { width: "100%", aspectRatio: 1.8 },
  roomContent: { padding: 18, gap: 7 },
  roomLabel: { flexDirection: "row", alignItems: "center", gap: 6 },
  roomTitle: { fontSize: 19, letterSpacing: -0.6, lineHeight: 26, paddingRight: 18 },
  roomFacts: { color: colors.muted, fontSize: 14, marginTop: 5 },
  roomFooter: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderTopWidth: 1, borderColor: colors.line, paddingTop: 15, marginTop: 9 },
  roomPrice: { color: colors.blue, fontSize: 16, flexShrink: 1 },
  open: { flexDirection: "row", alignItems: "center", gap: 13, paddingVertical: 15 },
  thumb: { width: "30%", maxWidth: 144, aspectRatio: 1.04, borderRadius: 15 },
  info: { flex: 1, gap: 3 },
  type: { color: colors.blue, fontSize: 12, marginRight: 30 },
  name: { color: colors.ink, letterSpacing: -0.45, fontSize: 17, marginRight: 22 },
  price: { color: colors.ink, fontSize: 13 },
  meta: { marginTop: 2, flexDirection: "row", alignItems: "center", gap: 4 },
  distance: { color: colors.blue, fontSize: 12, flexShrink: 1 },
  caption: { fontSize: 12, flexShrink: 1, color: colors.muted },
});
