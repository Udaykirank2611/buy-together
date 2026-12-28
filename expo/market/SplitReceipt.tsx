import { useRef, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, TouchableOpacity, View } from "react-native";
import { Image } from "expo-image";
import { useMarket } from "./Market";
import { MemberRating } from "./MemberRating";
import { DeleteSplit } from "./DeleteSplit";
import { EditSplitLink } from "./EditSplitLink";
import { back as leaveListing } from "./navigation";
import { profilePhoto } from "./session";
import { completeSplit, rateSplit, removeOfferMember, type SplitHistory, type SplitPartner } from "./splits";
import { canRemoveBuyer, needsRating, sharePrice, splitDate, splitStatus } from "./splitDisplay";
import { colors, Icon, money, Text } from "./ui";

function Partner({ partner, posted, busy, submit, remove }: {
  partner: SplitPartner; posted: boolean; busy: boolean; submit: (stars: number) => void; remove?: () => void;
}) {
  const [action, setAction] = useState<"rate" | "remove">();
  const [stars, choose] = useState(0);
  const [failed, setFailed] = useState(false);
  const avatar = profilePhoto(partner.avatar);
  const name = partner.name || "Community member";
  const removing = !!remove && action === "remove";
  const rating = !partner.stars && (!posted || action === "rate");
  return (
    <View style={s.card}>
      <View style={s.row}>
        {avatar && !failed ? (
          <Image source={{ uri: avatar }} style={s.avatar} onError={() => setFailed(true)} />
        ) : (
          <View style={s.avatar}><Text weight="heading" style={s.initial}>{name[0].toUpperCase()}</Text></View>
        )}
        <View style={s.flex}>
          <Text weight="bold" style={s.name}>{name}</Text>
          <MemberRating id={partner.id} />
          {posted && <Text style={s.muted}>{partner.left ? "Left" : partner.pieces
            ? partner.pieces + (partner.pieces === 1 ? " piece" : " pieces") : "Joined"}</Text>}
        </View>
      </View>
      {!!partner.stars && (
        <View style={s.row} accessibilityLiveRegion="polite">
          <Icon name="check_circle" size={19} filled color={colors.green} />
          <Text weight="bold" style={[s.success, s.flex]}>You gave {partner.stars} out of 5 stars</Text>
        </View>
      )}
      {posted && !rating && !removing && (!partner.stars || remove) && <View style={s.row}>
        {!partner.stars && <TouchableOpacity accessibilityRole="button" accessibilityLabel={"Rate " + name}
          disabled={busy} style={[s.inline, s.secondary, s.flex]} onPress={() => setAction("rate")}>
          <Icon name="star" size={18} color={colors.blue} />
          <Text weight="bold" style={s.link}>Rate buyer</Text>
        </TouchableOpacity>}
        {remove && <TouchableOpacity accessibilityRole="button" accessibilityLabel={"Remove " + name}
          disabled={busy} style={[s.inline, s.flex]} onPress={() => setAction("remove")}>
          <Text weight="bold" style={s.danger}>Remove</Text>
        </TouchableOpacity>}
      </View>}
      {removing && <>
        <Text style={s.muted}>Remove {name} from this offer? This releases their reservation. You can still rate each other.</Text>
        <TouchableOpacity accessibilityRole="button" disabled={busy} style={[s.primary, s.destructive]} onPress={remove}>
          <Text weight="bold" style={s.white}>Confirm removal</Text>
        </TouchableOpacity>
      </>}
      {rating && <>
        <View accessibilityRole="radiogroup" accessibilityLabel={"Your rating for " + name} style={s.stars}>
          {[1, 2, 3, 4, 5].map((n) => (
            <TouchableOpacity key={n} accessibilityRole="radio" accessibilityState={{ checked: n === stars }}
              accessibilityLabel={n + (n === 1 ? " star" : " stars")} disabled={busy} onPress={() => choose(n)} style={s.star}>
              <Icon name="star" size={32} filled={n <= stars} color={n <= stars ? "#C37A00" : "#75849B"} />
            </TouchableOpacity>
          ))}
        </View>
        <TouchableOpacity accessibilityRole="button" disabled={busy || !stars} style={[s.primary, !stars && s.disabled]}
          onPress={() => submit(stars)}>
          <Text weight="bold" style={s.white}>Submit rating</Text>
        </TouchableOpacity>
      </>}
      {posted && (rating || removing) && <TouchableOpacity accessibilityRole="button" disabled={busy}
        style={s.inline} onPress={() => setAction(undefined)}>
        <Text weight="bold" style={s.link}>Cancel</Text>
      </TouchableOpacity>}
    </View>
  );
}

export function SplitReceipt({ split, back, viewListing }: {
  split: SplitHistory; back: () => void; viewListing?: () => void;
}) {
  const { refreshing, refresh } = useMarket();
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const posted = split.role === "posted";
  const completed = !!split.completedAt;
  const current = split.partners.filter(p => !p.left);
  const canComplete = posted && split.canComplete && current.length > 0 && !completed;
  const confirm = canComplete && confirming;
  const location = [split.store, split.city].filter(Boolean).join(" · ");

  async function save(change: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      await change();
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Couldn’t save this change. Try again.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return (
    <View style={s.screen}>
      <View style={s.header}>
        <TouchableOpacity accessibilityLabel="Go back" accessibilityRole="button" style={s.back} onPress={back} disabled={busy}>
          <Icon name="arrow_back" />
        </TouchableOpacity>
        <Text accessibilityRole="header" weight="heading" style={[s.heading, s.flex]}>
          {posted ? "Interested people" : "My split"}
        </Text>
        {busy && <ActivityIndicator color={colors.blue} />}
      </View>
      <ScrollView contentContainerStyle={s.content}
        refreshControl={<RefreshControl refreshing={!busy && refreshing} enabled={!busy} onRefresh={refresh} />}>
        <View style={s.summary}>
          <Text weight="bold" style={split.left ? s.muted : completed ? s.success : s.link}>{splitStatus(split)}</Text>
          <Text weight="heading" style={s.title}>{split.title}</Text>
          {!!location && <Text style={s.muted}>{location}</Text>}
          <Text style={s.muted}>{posted ? "Posted by you" : split.left ? "Reservation ended" : "Joined by you"} · Listed {splitDate(split.createdAt)}</Text>
          {!split.left && split.completedAt && <Text style={s.muted}>Completed {splitDate(split.completedAt)}</Text>}
          {!split.left && <View style={[s.row, s.price]}>
            <Text weight="medium" style={s.flex}>Your share · {split.pieces} of {split.quantity} pieces</Text>
            <Text weight="heading" style={s.heading}>{money(sharePrice(split))}</Text>
          </View>}
          {viewListing && <TouchableOpacity accessibilityRole="button" disabled={busy} style={s.inline} onPress={viewListing}>
            <Text weight="bold" style={s.link}>View listing</Text>
            <Icon name="arrow_forward" color={colors.blue} size={18} />
          </TouchableOpacity>}
        </View>
        {!confirm && <EditSplitLink offer={split} owner={posted} disabled={busy} />}
        {canComplete && (
          <View style={s.section}>
            {confirm && <Text style={s.muted}>
              Confirm you’ve finished the purchase with {current.map((p) => p.name || "a buyer").join(", ")}.
              This closes the offer for everyone.
            </Text>}
            <TouchableOpacity accessibilityRole="button" style={s.primary} disabled={busy}
              onPress={() => confirm ? void save(() => completeSplit(split.id)) : setConfirm(true)}>
              <Text weight="bold" style={s.white}>{confirm ? "Confirm completion" : "Mark as completed"}</Text>
            </TouchableOpacity>
            {confirm && <TouchableOpacity accessibilityRole="button" disabled={busy} style={s.inline} onPress={() => setConfirm(false)}>
              <Text weight="bold" style={s.link}>Cancel</Text>
            </TouchableOpacity>}
          </View>
        )}
        <View style={s.section}>
          <Text accessibilityRole="header" weight="heading" style={s.heading}>
            {posted ? "Buyers (" + split.partners.length + ")" : needsRating(split) ? "Rate seller" : "Seller"}
          </Text>
          {needsRating(split) && <Text style={s.muted}>
            Rate your experience with {posted ? "each buyer" : "the seller"}. You can rate each person once. Your score counts toward their public average.
          </Text>}
          {!split.partners.length && <Text style={s.muted}>{posted ? "No one has shown interest yet." : "Seller unavailable."}</Text>}
          {split.partners.map((partner) => (
            <Partner key={partner.id + (partner.left ? "-left" : "")} partner={partner} posted={posted} busy={busy || confirm}
              remove={canRemoveBuyer(split, partner) ? () => void save(() => removeOfferMember(split.id, partner.id)) : undefined}
              submit={(stars) => void save(() => rateSplit(split.id, partner.id, stars))} />
          ))}
        </View>
        {posted && !completed && !confirm && (
          <DeleteSplit id={split.id} title={split.title} disabled={busy} onDeleted={leaveListing} />
        )}
        {completed && <TouchableOpacity accessibilityRole="button" disabled={busy} style={s.inline} onPress={back}>
          <Text weight="bold" style={s.link}>{needsRating(split) ? "Rate later" : "Done"}</Text>
        </TouchableOpacity>}
      </ScrollView>
      {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, width: "100%", maxWidth: 680, alignSelf: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  back: { width: 44, height: 44, justifyContent: "center", alignItems: "center" },
  content: { paddingHorizontal: 18, paddingBottom: 24, gap: 18 },
  summary: { backgroundColor: colors.soft, borderRadius: 20, padding: 16, gap: 4 },
  title: { fontSize: 22, letterSpacing: -0.6 },
  heading: { fontSize: 18, letterSpacing: -0.4 },
  name: { fontSize: 16 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  price: { marginTop: 8, borderTopWidth: 1, borderColor: "#D6E3FA", paddingTop: 12 },
  link: { color: colors.blue, fontSize: 14 },
  section: { gap: 9 },
  card: { borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 15, gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.soft },
  initial: { color: colors.blue, fontSize: 18 },
  stars: { alignSelf: "center", width: "100%", maxWidth: 290, flexDirection: "row", justifyContent: "center" },
  star: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center" },
  success: { color: colors.green, fontSize: 14 },
  primary: { backgroundColor: colors.blue, borderRadius: 14, minHeight: 48, alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
  secondary: { backgroundColor: colors.soft, borderRadius: 14 },
  destructive: { backgroundColor: colors.red },
  danger: { color: colors.red, fontSize: 14 },
  disabled: { backgroundColor: colors.muted },
  white: { color: colors.white, fontSize: 15, textAlign: "center" },
  inline: { flexDirection: "row", alignItems: "center", justifyContent: "center", minHeight: 44, gap: 6 },
  error: { color: colors.red, paddingHorizontal: 18, paddingVertical: 12 },
});
