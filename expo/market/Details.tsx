import { useRef, useState } from "react";
import { ActivityIndicator, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { openDiscussion, openOfferChat } from "./chatApi";
import { available, type Listing } from "./listings";
import { ListingAction } from "./ListingAction";
import { useListingDistance } from "./Location";
import { point } from "./geo";
import { RequestCard, useRequests } from "./RoomRequests";
import { needsPhone, useSession } from "./session";
import { colors, Empty, Icon, money, Text } from "./ui";
import { Photo } from "./Photo";
import { listingPhotos } from "./gallery";
import { MemberRating } from "./MemberRating";
import { DeleteSplit } from "./DeleteSplit";
import { EditSplitLink } from "./EditSplitLink";
import type { SplitHistory } from "./splitData";
import { needsRating, splitStatus } from "./splitDisplay";

interface DetailsProps {
  item: Listing;
  split?: SplitHistory;
  deleted: () => void;
  back: () => void;
  saved: boolean;
  joined: boolean;
  toggleSave: () => Promise<void>;
  refresh: () => Promise<void>;
  openChat: (id: string) => void;
  manageSplit: () => void;
  login: () => void;
}

function shortDate(value: string) {
  const date = new Date(value.length === 10 ? value + "T12:00:00" : value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-IN", {
    day: "numeric", month: "short", year: "numeric",
  });
}

function Photos({ item }: { item: Listing }) {
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const photos = item.type === "room" ? item.photos : listingPhotos(item.image);
  if (!photos.length) return null;
  if (photos.length === 1) {
    return <Photo uri={photos[0]} item={item} style={s.photo} />;
  }
  return (
    <View style={s.photo} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      {width > 0 && (
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={({ nativeEvent }) => setIndex(Math.round(nativeEvent.contentOffset.x / width))}>
          {photos.map((uri, i) => (
            <Photo key={i} uri={uri} item={item} style={{ width, height: "100%" }} />
          ))}
        </ScrollView>
      )}
      <View pointerEvents="none" style={s.count}>
        <Icon name="photo_library" size={15} color={colors.white} />
        <Text weight="bold" style={s.countText}>{index + 1} / {photos.length}</Text>
      </View>
    </View>
  );
}

function Price({ item }: { item: Listing }) {
  const room = item.type === "room";
  const offer = item.type === "offer";
  const label = room ? (item.kind === "need_room" ? "Monthly budget" : "Monthly rent")
    : offer ? "Per piece" : "Target discount per buyer";
  const amount = room ? item.monthly : offer ? item.piecePrice : item.targetDiscount;
  const count = room ? 0 : offer ? item.piecesClaimed : item.joined;
  const total = room ? 0 : offer ? item.pieces : item.capacity;
  const percentage = Math.min(100, (100 * count) / Math.max(1, total));
  return (
    <View style={s.price}>
      <View style={s.between}>
        <View style={s.flex}>
          <Text style={s.muted}>{label}</Text>
          <Text weight="heading" style={s.amount}>{amount > 0 ? money(amount) : "On request"}</Text>
        </View>
        {room && item.deposit > 0 ? (
          <View>
            <Text style={s.muted}>{item.kind === "need_room" ? "Max. deposit" : "Deposit"}</Text>
            <Text weight="bold" style={s.deposit}>{money(item.deposit)}</Text>
          </View>
        ) : offer && item.originalPrice > amount ? (
          <View>
            <Text style={s.original}>{money(item.originalPrice)}</Text>
            <Text weight="bold" style={s.saving}>Save {money(item.originalPrice - amount)}</Text>
          </View>
        ) : null}
      </View>
      {!room && (
        <>
          <View style={s.track}>
            <View style={[s.progress, { width: `${percentage}%` }]} />
          </View>
          <View style={s.between}>
            <Text weight="bold" style={s.small}>{count} of {total} {offer ? "reserved" : "buyers"}</Text>
            <Text style={s.small}>{Math.max(0, total - count)} left</Text>
          </View>
        </>
      )}
    </View>
  );
}

function Facts({ item }: { item: Listing }) {
  const facts: [string, string][] = item.type === "room" ? [
    ["Posted by", item.ownerName], ["Available from", shortDate(item.availableFrom)],
    ["Property", [item.propertyType, item.bhk].filter(Boolean).join(" · ")], ["Room", item.roomType],
  ] : item.type === "offer" ? [
    ["Brand", item.brand], ["Offer", item.offerType], ["Store", item.store],
    ["Meet near", item.meetingArea], ["Expires", shortDate(item.expiresAt)],
  ] : [
    ["Brand", item.brand], [item.category === "Fashion" ? "Sizes" : "Variant", item.variant],
    ["Budget", item.budget > 0 ? money(item.budget) : ""],
    ["Fuel / power", needsPhone([item.category]) ? item.fuel : ""],
    ["Transmission", item.category === "Cars" ? item.transmission : ""],
  ];
  return (
    <View style={s.section}>
      <Text weight="heading" style={s.subtitle}>{item.type === "room" ? "Room details" :
        item.type === "offer" ? "Offer details" : "About this group"}</Text>
      {!!item.description && <Text style={s.body}>{item.description}</Text>}
      {facts.filter(([, value]) => value).map(([label, value]) => (
        <View key={label} style={s.between}>
          <Text style={s.muted}>{label}</Text>
          <Text weight="medium" style={s.fact}>{value}</Text>
        </View>
      ))}
      {item.type === "group" && (
        <Text style={s.muted}>The final discount depends on the dealer’s quote.</Text>
      )}
      {item.type === "room" && (
        <>
          {item.amenities.length > 0 && (
            <View style={s.wrap}>
              {item.amenities.map((name) => <Text style={s.tag} key={name}>{name}</Text>)}
            </View>
          )}
          {!!item.houseRules && (
            <>
              <Text weight="bold" style={s.subtitle}>House rules</Text>
              <Text style={s.body}>{item.houseRules}</Text>
            </>
          )}
        </>
      )}
    </View>
  );
}

export function Details({ item, saved, joined, back, toggleSave, refresh, openChat, login, manageSplit, split, deleted }: DetailsProps) {
  const { user } = useSession();
  const [sheet, setSheet] = useState<"join" | "leave" | null>(null);
  const [busy, setBusy] = useState<"save" | "chat" | "refresh" | "update" | null>(null);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const isRoom = item.type === "room";
  const owner = !!user && user.id === item.ownerId;
  // History also includes people who left. Only active members can open the discussion or release a reservation.
  const member = !isRoom && (owner || (split ? !split.left : joined));
  const rateSeller = !owner && split && needsRating(split);
  const completed = item.type === "offer" && !!(split?.completedAt || item.completedAt);
  const reviewOnly = item.type === "offer" && ["Processing", "Rejected"].includes(item.status);
  const room = useRequests(isRoom ? user?.id : undefined);
  const received = room.requests?.received.filter((r) => r.listing_id === item.id) ?? [];
  const sent = room.requests?.sent.find((r) => r.listing_id === item.id && ["pending", "accepted"].includes(r.status));
  const location = [isRoom ? item.locality : item.area, item.city].filter(Boolean).join(", ");
  const distance = useListingDistance(item);
  const pin = isRoom ? null : point(item.lat, item.lng);
  const heading = isRoom ? "Room sharing" : item.type === "offer" ? "Split offer" : "Buying group";
  const checking = isRoom && !!user && !room.requests && room.loading;
  const canJoin = available(item) && !checking;
  const joinLabel = isRoom ? "Request to connect" : item.type === "offer" ? "Reserve pieces"
    : needsPhone([item.category]) ? "Interested" : "Join group";
  const cta = member ? "Open discussion" : !canJoin ? (checking ? "Checking requests…" : "Unavailable")
    : !user ? "Sign in to continue" : joinLabel;
  const hideCta = reviewOnly || isRoom && (owner || !!sent || !!room.error);

  async function run(kind: NonNullable<typeof busy>, task: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(kind);
    setError("");
    try {
      await task();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(null);
      lock.current = false;
    }
  }

  async function reload() {
    await Promise.all([refresh(), room.load()]);
  }

  function complete() {
    const joinedOffer = sheet === "join" && item.type === "offer";
    setSheet(null);
    void run("update", async () => {
      try {
        await reload();
      } catch {
        throw new Error("Your change was saved. Pull down to refresh the listing.");
      }
      if (joinedOffer) {
        try {
          openChat(await openDiscussion("offer", item.id));
        } catch {
          throw new Error("Your pieces are reserved. Open the discussion to try chat again.");
        }
      }
    });
  }

  function primary() {
    if (!user) return login();
    if (member && !isRoom) {
      void run("chat", async () => openChat(await openDiscussion(item.type, item.id)));
    } else if (canJoin) {
      setSheet("join");
    }
  }

  return (
    <View style={s.page}>
      <View style={s.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={back} style={s.iconButton}>
          <Icon name="arrow_back" size={24} color={colors.ink} />
        </Pressable>
        <Text weight="bold" style={s.headerText}>{heading}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={saved ? "Remove from saved" : "Save listing"}
          disabled={!!busy} accessibilityState={{ selected: saved }}
          onPress={() => user ? void run("save", toggleSave) : login()} style={s.iconButton}>
          {busy === "save" ? <ActivityIndicator color={colors.blue} /> :
            <Icon name="bookmark" size={24} filled={saved} color={saved ? colors.blue : colors.ink} />}
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={s.content}
        refreshControl={<RefreshControl refreshing={busy === "refresh"} onRefresh={() => void run("refresh", reload)} />}>
        <Photos item={item} />
        <View style={s.summary}>
          <View style={s.wrap}>
            <Text weight="bold" style={s.category}>
              {isRoom ? (item.kind === "need_room" ? "Looking for a room" : item.roomType || heading) : item.category}
            </Text>
            {(owner || member) && <Text weight="bold" style={s.saving}>{owner ? "Your listing" : "Joined"}</Text>}
            {item.type === "offer" && (split || !canJoin) && (
              <Text weight="bold" style={s.small}>{split ? splitStatus(split) : completed ? "Completed" : item.status}</Text>
            )}
          </View>
          <Text weight="heading" style={s.title}>{item.title}</Text>
          {item.type === "offer" && !completed && <EditSplitLink offer={item} owner={owner} disabled={!!busy} />}
          {!isRoom && <MemberRating id={item.ownerId} label={item.type === "offer" ? "Seller" : "Organizer"} />}
          {!!location && (
            <View style={s.row}>
              <Icon name="location_on" size={18} color={colors.muted} />
              <Text style={[s.muted, s.flex]}>{location}</Text>
              {pin && (
                <Pressable accessibilityRole="link" accessibilityLabel="View location in Google Maps" hitSlop={8}
                  onPress={() => {
                    const query = encodeURIComponent(pin.lat + "," + pin.lng);
                    void Linking.openURL("https://www.google.com/maps/search/?api=1&query=" + query)
                      .catch(() => setError("Couldn’t open Google Maps."));
                  }}>
                  <Text weight="bold" style={s.distanceValue}>View map</Text>
                </Pressable>
              )}
            </View>
          )}
          {!!distance && (
            <View style={s.distance}>
              <Icon name="near_me" size={18} color={colors.blue} filled />
              <View style={s.flex}>
                <Text weight="bold" style={s.distanceValue}>{distance}</Text>
                <Text style={s.distanceNote}>
                  {distance.startsWith("≈") ? "Estimated straight-line distance" : "Straight-line distance"}
                </Text>
              </View>
            </View>
          )}
        </View>
        <Price item={item} />
        {item.type === "offer" && (member || !!split) && (
          <Pressable accessibilityRole="button" style={s.manage} onPress={manageSplit}>
            <Icon name={owner ? "group" : rateSeller ? "star" : "receipt_long"} color={colors.blue} size={21} />
            <Text weight="bold" style={[s.distanceValue, s.flex]}>
              {owner ? "Interested people" : rateSeller ? "Rate seller" :
                split?.left ? "View my rating" : completed ? "View split receipt" : "View my reservation"}
            </Text>
            <Icon name="chevron_right" color={colors.blue} size={21} />
          </Pressable>
        )}
        {isRoom && !!user && (
          <>
            {!!room.error && <Empty title={room.error} icon="cloud_off" action="Try again" onPress={room.load} />}
            {room.loading && !room.requests && <ActivityIndicator color={colors.blue} />}
            {owner && !!room.requests && (
              <View style={s.section}>
                <Text weight="heading" style={s.subtitle}>Room requests</Text>
                {!received.length && <Text style={s.muted}>No requests yet.</Text>}
                {received.map((r) => <RequestCard key={r.id} request={r} received openChat={openChat} refresh={room.load} />)}
              </View>
            )}
            {sent && <RequestCard request={sent} received={false} openChat={openChat} refresh={room.load} />}
          </>
        )}
        <Facts item={item} />
        {owner && item.type === "offer" && !completed && (
          <DeleteSplit id={item.id} title={item.title} disabled={!!busy} onDeleted={deleted} />
        )}
        {member && !owner && !completed && (
          <Pressable accessibilityRole="button" disabled={!!busy} style={s.leave} onPress={() => setSheet("leave")}>
            <Text weight="medium" style={{ color: colors.red }}>{item.type === "offer" ? "Release reservation" : "Leave group"}</Text>
          </Pressable>
        )}
      </ScrollView>
      {!!error && <Text accessibilityRole="alert" style={[s.error, s.alert]}>{error}</Text>}
      {!hideCta && (
        <View style={s.footer}>
          {item.type === "offer" && !owner && (
            <Pressable accessibilityRole="button" accessibilityLabel="Message seller" disabled={!!busy} style={s.message}
              onPress={() => user ? void run("chat", async () => openChat(await openOfferChat(item.id))) : login()}>
              <Icon name="chat_bubble" size={22} color={colors.blue} />
              <Text weight="bold" style={s.seller}>Seller</Text>
            </Pressable>
          )}
          <Pressable accessibilityRole="button" disabled={!!busy || (!member && !canJoin)}
            onPress={primary} style={[s.primary, !member && !canJoin && s.disabled]}>
            {busy === "chat" || busy === "update" ? <ActivityIndicator color={colors.white} /> :
              <Text weight="bold" style={s.primaryText}>{cta}</Text>}
          </Pressable>
        </View>
      )}
      {sheet && <ListingAction item={item} leave={sheet === "leave"} cancel={() => setSheet(null)} complete={complete} />}
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.white },
  flex: { flex: 1 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 6, paddingHorizontal: 12 },
  headerText: { color: colors.ink, fontSize: 16 },
  iconButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  content: { paddingHorizontal: 18, paddingTop: 4, paddingBottom: 24, gap: 19 },
  photo: { backgroundColor: colors.soft, width: "100%", aspectRatio: 1.35, borderRadius: 22, overflow: "hidden" },
  count: { position: "absolute", bottom: 14, left: 14, flexDirection: "row", gap: 6, alignItems: "center", paddingHorizontal: 11, paddingVertical: 6, backgroundColor: "rgba(10,24,48,0.77)", borderRadius: 18 },
  countText: { fontSize: 12, color: colors.white },
  summary: { gap: 8 },
  distance: { flexDirection: "row", gap: 4, alignItems: "flex-start" },
  distanceValue: { fontSize: 14, color: colors.blue },
  distanceNote: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  row: { flexDirection: "row", alignItems: "center", gap: 4 },
  wrap: { flexDirection: "row", gap: 9, alignItems: "center", flexWrap: "wrap" },
  category: { color: colors.blue, fontSize: 13 },
  title: { color: colors.ink, fontSize: 25, lineHeight: 32, letterSpacing: -0.5 },
  subtitle: { color: colors.ink, fontSize: 18 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  body: { color: colors.ink, fontSize: 15, lineHeight: 24 },
  price: { backgroundColor: colors.soft, borderRadius: 20, padding: 17, gap: 10 },
  manage: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, borderRadius: 16, borderColor: colors.line, borderWidth: 1, paddingHorizontal: 14 },
  amount: { fontSize: 25, lineHeight: 34, color: colors.ink, letterSpacing: -0.5 },
  deposit: { color: colors.ink, fontSize: 17 },
  original: { color: colors.muted, fontSize: 14, textDecorationLine: "line-through", textAlign: "right" },
  saving: { color: colors.green, fontSize: 13 },
  small: { color: colors.ink, fontSize: 13 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 14 },
  track: { backgroundColor: "#DDE7F8", borderRadius: 100, height: 7, overflow: "hidden" },
  progress: { height: "100%", borderRadius: 100, backgroundColor: colors.blue },
  section: { gap: 13 },
  fact: { color: colors.ink, fontSize: 14, textAlign: "right", flex: 1 },
  tag: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 9, backgroundColor: colors.soft, color: colors.ink, fontSize: 13 },
  leave: { alignItems: "center", justifyContent: "center", minHeight: 44 },
  error: { color: colors.red, fontSize: 14, lineHeight: 21 },
  alert: { paddingHorizontal: 18, paddingVertical: 10 },
  footer: { flexDirection: "row", gap: 12, borderTopWidth: 1, borderColor: colors.line, paddingVertical: 12, paddingHorizontal: 18 },
  message: { minWidth: 66, padding: 5, gap: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.soft, borderRadius: 15 },
  seller: { color: colors.blue, fontSize: 12 },
  primary: { flex: 1, paddingHorizontal: 10, borderRadius: 16, minHeight: 54, alignItems: "center", justifyContent: "center", backgroundColor: colors.blue },
  primaryText: { color: colors.white, fontSize: 16 },
  disabled: { backgroundColor: colors.muted },
});
