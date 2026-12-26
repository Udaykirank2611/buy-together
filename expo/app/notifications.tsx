import { useCallback, useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useMarket } from "@/market/Market";
import { Page, back } from "@/market/navigation";
import { useNotifications } from "@/market/Notifications";
import { DeviceAlertControl } from "@/market/DeviceNotifications";
import { notificationTarget, noticeBody, type Notice } from "@/market/noticeLinks";
import { colors, Empty, Icon, Loading, Text } from "@/market/ui";

const date = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

function NotificationRow({ note }: { note: Notice }) {
  const { markRead } = useNotifications();
  const { refresh } = useMarket();
  const route = notificationTarget(note.link);
  const chat = route?.pathname === "/chat";
  const group = route?.pathname === "/listing" && route.params.kind === "group";
  const icon = chat ? "chat_bubble" : group ? "group" : route?.pathname === "/listing" ? "local_offer" : "notifications";
  const description = noticeBody(note);
  const timestamp = date.format(new Date(note.createdAt));
  const action = !!route || !note.read;
  const tint = chat ? "#7952B2" : group ? colors.green : colors.blue;
  return (
    <Pressable
      accessibilityRole={action ? "button" : "text"}
      accessibilityLabel={[note.read ? "Read" : "Unread", note.title, description, timestamp].join(". ")}
      accessibilityHint={route ? "Opens " + (chat ? "the conversation" : route.pathname === "/" ? "your account" : "the listing")
        : !note.read ? "Marks this notification as read" : undefined}
      disabled={!action}
      style={({ pressed }) => [s.row, !note.read && s.unread, pressed && s.pressed]}
      onPress={() => {
        if (!note.read) void markRead(note.id);
        if (route) {
          // A cached offer or receipt may predate the change this notice describes.
          if (route.pathname === "/listing") void refresh();
          router.push(route);
        }
      }}>
      <View style={[s.symbol, { backgroundColor: tint + "14" }]}>
        <Icon name={icon} color={tint} size={21} filled={!note.read} />
      </View>
      <View style={s.main}>
        <Text weight={note.read ? "medium" : "bold"} style={s.subject}>{note.title}</Text>
        {!!description && <Text style={s.body}>{description}</Text>}
        <View style={s.meta}>
          {!note.read && <View style={s.dot} />}
          <Text weight="medium" style={s.time}>{timestamp}</Text>
        </View>
      </View>
      {route && <View style={s.arrow}><Icon name="chevron_right" color={colors.muted} size={20} /></View>}
    </Pressable>
  );
}

function Inbox() {
  const { loaded, rows, unread, error, refresh, refreshing, markRead, more, loadMore } = useNotifications();
  const [marking, setMarking] = useState(false);
  useFocusEffect(useCallback(() => { refresh(); }, [refresh]));
  return (
    <View style={s.screen}>
      <View style={s.header}>
        <Pressable accessibilityLabel="Go back" accessibilityRole="button" onPress={back} style={s.back}>
          <Icon name="arrow_back" size={24} />
        </Pressable>
        <Text accessibilityRole="header" weight="heading" style={s.heading}>Notifications</Text>
      </View>
      <DeviceAlertControl />
      {loaded && <View style={s.summary}>
        <Text weight="bold" accessibilityLiveRegion="polite" style={s.summaryText}>
          {unread ? unread + " unread" : "All caught up"}
        </Text>
        {unread > 0 && <Pressable accessibilityRole="button" onPress={async () => {
          setMarking(true);
          await markRead();
          setMarking(false);
        }} disabled={marking} style={s.action}>
          <Icon name="done_all" size={18} color={colors.blue} />
          <Text weight="bold" style={s.link}>{marking ? "Updating…" : "Mark all as read"}</Text>
        </Pressable>}
      </View>}
      {error && !rows.length ? (
        <Empty icon="cloud_off" title="Couldn’t load notifications" message="Check your connection and try again."
          action="Retry" onPress={refresh} />
      ) : !loaded ? <Loading /> : (
        <FlatList
          data={rows} keyExtractor={note => note.id} renderItem={({ item }) => <NotificationRow note={item} />}
          contentContainerStyle={s.list} refreshing={refreshing} onRefresh={refresh}
          ListHeaderComponent={error ? <Pressable accessibilityRole="button" style={s.action} onPress={refresh}>
            <Text style={s.warning}>Couldn’t refresh. Tap to retry.</Text>
          </Pressable> : undefined}
          ListEmptyComponent={<Empty icon="notifications_none" title="No notifications yet"
            message="Offer changes, buyer activity and messages will appear here." />}
          ListFooterComponent={more ? <Pressable accessibilityRole="button" style={s.action} onPress={loadMore}>
            <Text weight="bold" style={s.link}>Show older notifications</Text>
          </Pressable> : undefined}
        />
      )}
    </View>
  );
}

export default function NotificationScreen() {
  return <Page requireAccount><Inbox /></Page>;
}

const s = StyleSheet.create({
  screen: { flex: 1, alignSelf: "center", width: "100%", maxWidth: 680 },
  header: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 64, paddingLeft: 8, paddingRight: 18 },
  back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  heading: { flexShrink: 1, fontSize: 24, letterSpacing: -0.8 },
  summary: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between",
    minHeight: 48, paddingHorizontal: 18, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  summaryText: { fontSize: 14, color: colors.muted },
  action: { flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", minHeight: 46 },
  link: { fontSize: 14, color: colors.blue },
  warning: { color: colors.red },
  list: { flexGrow: 1, paddingBottom: 16 },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 17, paddingHorizontal: 18,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  unread: { backgroundColor: "#F4F8FF" },
  pressed: { backgroundColor: colors.soft },
  main: { flex: 1, gap: 4 },
  symbol: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  subject: { fontSize: 16, lineHeight: 22, letterSpacing: -0.25 },
  body: { fontSize: 14, lineHeight: 20, color: "#495C76" },
  meta: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 3 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.blue },
  time: { fontSize: 12, color: colors.muted },
  arrow: { alignSelf: "center" },
});
