import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator, FlatList, Keyboard, KeyboardAvoidingView, Linking, Platform,
  Pressable, StyleSheet, TextInput, TouchableOpacity, View,
} from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  attachmentUrl, earlierMessages, messageText, pageSize, sendText, type Chat, type ChatMessage,
} from "./chatApi";
import { useChatFeed } from "./useChatFeed";
import { NotificationBell } from "./Notifications";
import { profilePhoto } from "./session";
import { colors, Empty, Icon, Loading, Text } from "./ui";
import { useKeyboardInset } from "./useKeyboardInset";

const clock = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" });
const date = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });
function dayLabel(timestamp: string, compact = false) {
  const value = new Date(timestamp);
  const today = new Date();
  if (value.toDateString() === today.toDateString()) return compact ? clock.format(value) : "Today";
  today.setDate(today.getDate() - 1);
  if (value.toDateString() === today.toDateString()) return "Yesterday";
  return date.format(value) + (value.getFullYear() === new Date().getFullYear() ? "" : " " + value.getFullYear());
}

function Portrait({ chat, small, openChat }: { chat: Chat; small?: boolean; openChat?: () => void }) {
  const [failed, setFailed] = useState("");
  const avatar = chat.closed ? "" : profilePhoto(chat.displayMember?.profile?.avatar);
  const initials = (chat.displayMember?.profile?.name.trim() || "Marketplace member")
    .split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const offer = chat.kind === "offer";
  const picture = (
    <View style={[s.portrait, small && s.smallPortrait, offer && s.offerPortrait]}>
      {avatar && avatar !== failed ? (
        <Image source={{ uri: avatar }} style={StyleSheet.absoluteFill} contentFit="cover"
          recyclingKey={avatar} onError={() => setFailed(avatar)} />
      ) : chat.displayMember ? (
        <Text weight="bold" numberOfLines={1} maxFontSizeMultiplier={1.15}
          style={{ color: colors.blue, fontSize: small ? 15 : 18 }}>{initials}</Text>
      ) : (
        <Icon name={offer ? "local_offer" : "group"} color={offer ? colors.green : colors.blue} size={small ? 21 : 25} />
      )}
    </View>
  );
  const listing = chat.listing;
  if (!listing && !openChat) return picture;
  return (
    <TouchableOpacity accessibilityRole="button" hitSlop={small ? 3 : 0}
      accessibilityLabel={(listing ? "View listing: " : "Open chat: ") + chat.name}
      onPress={() => {
        Keyboard.dismiss();
        if (listing) router.push({ pathname: "/listing", params: listing });
        else openChat?.();
      }}>
      {picture}
    </TouchableOpacity>
  );
}

function Retry({ retry }: { retry: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={retry} style={s.retry}>
      <Icon name="refresh" size={18} color={colors.blue} />
      <Text weight="medium" style={s.retryLabel}>Couldn’t refresh chats. Tap to retry.</Text>
    </Pressable>
  );
}

type InboxProps = { userId: string; openChat: (id: string) => void };
export function Chats({ userId, openChat }: InboxProps) {
  const { chats, error, refreshing, refresh } = useChatFeed(userId);
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const filtered = chats?.filter((chat) => (chat.name + " " + chat.subtitle).toLowerCase().includes(term));
  const unread = chats?.filter(chat => chat.unread).length ?? 0;
  return (
    <View style={[s.screen, s.column]}>
      <View style={s.inboxHeading}>
        <Text accessibilityRole="header" weight="heading" style={s.heading}>Chats</Text>
        <View style={s.inboxActions}>
          {unread > 0 && <Text weight="bold" style={s.unread}>{unread} unread</Text>}
          <NotificationBell />
        </View>
      </View>
      <View style={s.search}>
        <Icon name="search" size={22} color={colors.muted} />
        <TextInput
          value={query} onChangeText={setQuery} placeholder="Search people or listings"
          placeholderTextColor={colors.muted} style={s.searchInput} accessibilityLabel="Search conversations"
          returnKeyType="search" autoCorrect={false}
        />
        {query.length > 0 && (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={() => setQuery("")}>
            <Icon name="cancel" size={20} color={colors.muted} />
          </Pressable>
        )}
      </View>
      {error && <Retry retry={refresh} />}
      {!chats && !error && <Loading />}
      {filtered && (
        <FlatList
          data={filtered} keyExtractor={(row) => row.id} onRefresh={refresh} refreshing={refreshing}
          keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
          style={s.flex} contentContainerStyle={s.list} showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <Empty
              icon={term ? "search" : "forum"}
              title={term ? "No matching chats" : "No conversations yet"}
              message={term ? "Try a different name or listing." : "Message a seller or join a group discussion to start chatting."}
            />
          }
          renderItem={({ item: chat }) => {
            const latest = chat.messages[0];
            const preview = latest
              ? (latest.senderId === userId ? "You: " : "") + (messageText(chat, latest) || "Attachment")
              : "No messages yet";
            return (
              <View style={s.row}>
                <Portrait chat={chat} openChat={() => openChat(chat.id)} />
                <TouchableOpacity accessibilityRole="button" style={s.rowBody}
                  onPress={() => { Keyboard.dismiss(); openChat(chat.id); }}>
                  <View style={s.line}>
                    <Text numberOfLines={1} weight="bold" style={s.title}>{chat.name}</Text>
                    <Text numberOfLines={1} weight={chat.unread ? "bold" : "medium"} style={[s.timestamp, chat.unread && { color: colors.blue }]}>{dayLabel(chat.updated, true)}</Text>
                  </View>
                  <Text numberOfLines={1} weight="medium" style={s.subject}>{chat.subtitle}</Text>
                  <View style={s.line}>
                    <Text numberOfLines={1} weight={chat.unread ? "bold" : "regular"} style={[s.preview, chat.unread && { color: colors.ink }]}>
                      {preview}
                    </Text>
                    {chat.unread && <View accessible accessibilityLabel="Unread" style={s.dot} />}
                  </View>
                </TouchableOpacity>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

function Attachment({ path, mine }: { path: string; mine: boolean }) {
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");
  const [photo, setPhoto] = useState<string>();
  const color = mine ? colors.white : colors.blue;
  const image = /\.(jpe?g|png|webp|gif|heic)$/i.test(path);
  async function open() {
    if (photo) {
      setPhoto(undefined);
      return;
    }
    setState("loading");
    try {
      const url = await attachmentUrl(path);
      if (image) setPhoto(url);
      else await Linking.openURL(url);
      setState("idle");
    } catch {
      setState("failed");
    }
  }
  return (
    <>
      <Pressable accessibilityRole="button" onPress={open} disabled={state === "loading"} style={s.attachment}
        accessibilityState={image ? { expanded: !!photo } : undefined}>
        <Icon name={image ? "image" : "attach_file"} color={color} size={18} />
        <Text weight="bold" style={{ color, flexShrink: 1 }}>
          {state === "loading" ? "Opening…" : state === "failed" ? "Retry attachment" : photo ? "Hide photo" : image ? "Show photo" : "Open attachment"}
        </Text>
      </Pressable>
      {photo && <Image source={{ uri: photo }} style={s.attachmentImage} contentFit="contain" cachePolicy="none"
        accessibilityLabel="Chat photo" onError={() => { setPhoto(undefined); setState("failed"); }} />}
    </>
  );
}

function Bubble({ chat, item, older, userId }: {
  chat: Chat; item: ChatMessage; older?: ChatMessage; userId: string;
}) {
  const mine = item.senderId === userId;
  const read = chat.peer && Date.parse(chat.peer.lastRead) >= Date.parse(item.createdAt);
  const day = dayLabel(item.createdAt);
  const newDay = !older || day !== dayLabel(older.createdAt);
  const body = messageText(chat, item);
  return (
    <View>
      {newDay && <Text weight="bold" style={s.day}>{day}</Text>}
      <View style={[s.bubble, mine ? s.outgoing : s.incoming]}>
        {!mine && !chat.peer && (newDay || item.senderId !== older?.senderId) && (
          <Text weight="bold" numberOfLines={1} style={s.sender}>{item.sender?.name || "Member"}</Text>
        )}
        {!!body && <Text selectable style={[s.body, mine && s.white]}>{body}</Text>}
        {!!item.attachment && <Attachment path={item.attachment} mine={mine} />}
        <View style={s.sentTime}>
          <Text style={[s.smallTime, mine && { color: "#E7EEFF" }]}>{clock.format(new Date(item.createdAt))}</Text>
          {mine && (
            <View accessible accessibilityLabel={read ? "Read" : "Sent"}>
              <Icon name={read ? "done_all" : "check"} size={15} color={colors.white} />
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

function History({ chat, userId }: { chat: Chat; userId: string }) {
  const list = useRef<FlatList<ChatMessage>>(null);
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(false);
  const [finished, setFinished] = useState(false);
  const latest = chat.messages[0];
  const first = chat.messages.at(-1);
  const overlap = first ? history.findIndex((message) => message.id === first.id) : -1;
  const messages = overlap === -1 ? chat.messages : [
    ...chat.messages,
    ...history.slice(overlap + 1).filter((msg) => !chat.hiddenSenders.includes(msg.senderId)),
  ];
  const canLoad = chat.messages.length === pageSize && (!finished || overlap === -1);
  useEffect(() => {
    if (latest?.senderId === userId) list.current?.scrollToOffset({ offset: 0, animated: true });
  }, [latest?.id, latest?.senderId, userId]);

  async function previous() {
    const oldest = messages.at(-1);
    if (!oldest || busy) return;
    setBusy(true);
    setFailure(false);
    try {
      const older = await earlierMessages(chat, oldest);
      setHistory([...messages, ...older]);
      setFinished(older.length < pageSize);
    } catch {
      setFailure(true);
    } finally {
      setBusy(false);
    }
  }
  if (!messages.length) {
    return (
      <View style={s.center}>
        <Icon name="chat_bubble" size={26} color={colors.blue} />
        <Text style={s.emptyText}>{chat.closed ? "No messages" : "Say hello to start the conversation."}</Text>
      </View>
    );
  }
  return (
    <FlatList
      ref={list} inverted data={messages} keyExtractor={(item) => item.id}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      style={s.flex} contentContainerStyle={s.history} showsVerticalScrollIndicator={false}
      maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: 60 }}
      ListFooterComponent={canLoad ? (
        <Pressable style={s.retry} onPress={previous} disabled={busy} accessibilityRole="button">
          {busy ? <ActivityIndicator color={colors.blue} /> : (
            <Text weight="medium" style={{ color: colors.blue }}>{failure ? "Retry earlier messages" : "Earlier messages"}</Text>
          )}
        </Pressable>
      ) : undefined}
      renderItem={({ item, index }) => (
        <Bubble item={item} older={messages[index + 1]} chat={chat} userId={userId} />
      )}
    />
  );
}

function Composer({ chat, refresh }: { chat: Chat; refresh: () => void }) {
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [focused, setFocused] = useState(false);
  const [webHeight, setWebHeight] = useState(0);
  const locked = useRef(false);
  const disabled = !draft.trim() || busy;
  async function send() {
    if (locked.current || disabled) return;
    locked.current = true;
    setBusy(true);
    setFailure("");
    try {
      await sendText(chat, draft);
      // Keep the keyboard open, and preserve anything typed during the network request.
      setDraft(current => current === draft ? "" : current);
      refresh();
    } catch (error) {
      const detail = error instanceof Error ? error.message : "";
      setFailure(/restricted|unavailable|shorten|too many/i.test(detail) ? detail : "Couldn’t send. Check your connection and try again.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return (
    <View style={s.composer}>
      {!!failure && <Text accessibilityRole="alert" style={s.error}>{failure}</Text>}
      <View style={s.composeBar}>
        <View style={[s.field, focused && s.focused]}>
          <TextInput
            multiline maxLength={chat.offerId ? 4900 : 5000} value={draft}
            onChangeText={setDraft} placeholder="Write a message…" placeholderTextColor={colors.muted}
            onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
            accessibilityLabel="Message" selectionColor={colors.blue} underlineColorAndroid="transparent"
            rows={Platform.OS === "web" ? 1 : undefined}
            onContentSizeChange={Platform.OS === "web" ? e => setWebHeight(e.nativeEvent.contentSize.height) : undefined}
            style={[s.input, Platform.OS === "web" && !!draft && webHeight > 0 && { height: webHeight }]}
          />
        </View>
        <Pressable
          accessibilityLabel="Send message" accessibilityRole="button"
          disabled={disabled} onPress={send} style={[s.send, disabled && !busy && s.disabled]}
        >
          {busy ? <ActivityIndicator color={colors.white} /> : <Icon name="arrow_upward" color={colors.white} size={23} />}
        </Pressable>
      </View>
    </View>
  );
}

type ThreadProps = { userId: string; id: string; back: () => void };
export function ChatThread({ userId, id, back }: ThreadProps) {
  const { chats, error, refresh } = useChatFeed(userId, id);
  const { bottom } = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
  const chat = chats?.[0];
  return (
    // Page already positions this view inside the safe area. On native, move
    // only by the remaining overlap after any Android window resize.
    <KeyboardAvoidingView
      behavior={Platform.OS === "web" ? undefined : "padding"}
      style={[s.screen, s.thread, keyboard > 0 && { paddingBottom: Math.max(0, keyboard - bottom) }]}
    >
      <View style={s.header}>
        <Pressable accessibilityLabel="Go back" accessibilityRole="button" onPress={() => { Keyboard.dismiss(); back(); }} style={s.back}>
          <Icon name="arrow_back" color={colors.ink} size={24} />
        </Pressable>
        {chat && <Portrait chat={chat} small />}
        <View style={s.flex}>
          <Text weight="bold" style={s.title} numberOfLines={1}>{chat?.name || "Chat"}</Text>
          {chat && <Text numberOfLines={1} style={s.subheading}>{chat.subtitle}</Text>}
        </View>
      </View>
      {error && <Retry retry={refresh} />}
      {!chats && !error && <Loading />}
      {chats && !chat && <View style={s.center}><Text weight="bold">This chat is unavailable.</Text></View>}
      {chat && (
        <>
          <View style={[s.flex, s.column]}>
            <History chat={chat} userId={userId} />
          </View>
          {chat.closed
            ? <Text style={s.closed}>This conversation is closed.</Text>
            : <Composer chat={chat} refresh={refresh} />}
        </>
      )}
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, minHeight: 0, backgroundColor: colors.white },
  flex: { flex: 1, minHeight: 0, minWidth: 0 },
  column: { alignSelf: "center", width: "100%", maxWidth: 680 },
  inboxHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18, minHeight: 68, paddingVertical: 12 },
  inboxActions: { flexDirection: "row", alignItems: "center", gap: 10 },
  heading: { fontSize: 26, letterSpacing: -0.9, color: colors.ink },
  unread: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, fontSize: 12, color: colors.blue, backgroundColor: colors.soft },
  search: { marginHorizontal: 18, marginBottom: 6, minHeight: 48, borderRadius: 15, paddingHorizontal: 13, backgroundColor: "#F2F5FA", flexDirection: "row", alignItems: "center", gap: 8 },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: 10, paddingHorizontal: 0, color: colors.ink, fontFamily: "medium", fontSize: 16 },
  center: { flex: 1, minHeight: 0, alignItems: "center", justifyContent: "center", paddingHorizontal: 24, gap: 10 },
  emptyText: { fontSize: 15, lineHeight: 22, textAlign: "center", color: colors.muted, maxWidth: 300 },
  list: { flexGrow: 1, paddingBottom: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 13, paddingHorizontal: 16 },
  portrait: { flexShrink: 0, alignItems: "center", justifyContent: "center", width: 54, height: 54, borderRadius: 27, overflow: "hidden", backgroundColor: colors.soft },
  offerPortrait: { backgroundColor: "#E0F6EE" },
  smallPortrait: { width: 38, height: 38, borderRadius: 19 },
  rowBody: { flex: 1, minWidth: 0, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, gap: 2 },
  line: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  title: { fontSize: 16, lineHeight: 22, color: colors.ink, flexShrink: 1, letterSpacing: -0.2 },
  timestamp: { fontSize: 11.5, color: colors.muted, maxWidth: "43%" },
  subject: { fontSize: 13, lineHeight: 18, color: colors.blue },
  preview: { fontSize: 14, lineHeight: 20, color: colors.muted, flexShrink: 1 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.blue },
  thread: { backgroundColor: colors.bg },
  header: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.white, paddingRight: 18, paddingLeft: 6, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  back: { height: 44, width: 44, marginRight: -6, alignItems: "center", justifyContent: "center" },
  subheading: { fontSize: 12.5, lineHeight: 18, color: colors.muted, marginTop: 1 },
  retry: { minHeight: 44, backgroundColor: colors.soft, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 12 },
  retryLabel: { color: colors.blue, flexShrink: 1 },
  history: { paddingHorizontal: 14, paddingBottom: 8, paddingTop: 12 },
  day: { alignSelf: "center", paddingVertical: 5, paddingHorizontal: 12, backgroundColor: "#E9EEF6", borderRadius: 18, color: "#526580", fontSize: 11.5, marginVertical: 12 },
  bubble: { borderRadius: 18, paddingHorizontal: 13, paddingTop: 9, paddingBottom: 7, marginVertical: 3, maxWidth: "84%", gap: 3 },
  outgoing: { alignSelf: "flex-end", backgroundColor: colors.blue, borderBottomRightRadius: 5 },
  incoming: { alignSelf: "flex-start", backgroundColor: colors.white, borderBottomLeftRadius: 5, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  sender: { color: colors.blue, fontSize: 13 },
  body: { fontSize: 15.5, lineHeight: 22, color: colors.ink },
  white: { color: colors.white },
  attachment: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 8 },
  attachmentImage: { width: 168, maxWidth: "100%", height: 132, borderRadius: 10 },
  sentTime: { flexDirection: "row", gap: 4, alignItems: "center", alignSelf: "flex-end" },
  smallTime: { fontSize: 10.5, color: colors.muted },
  composer: { flexShrink: 0, backgroundColor: colors.white, paddingHorizontal: 12, paddingVertical: 9, gap: 6, borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth },
  composeBar: { flexDirection: "row", alignItems: "flex-end", alignSelf: "center", width: "100%", maxWidth: 656, gap: 9 },
  field: { flex: 1, minWidth: 0, borderRadius: 22, backgroundColor: "#F2F5FA", borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14 },
  focused: { borderColor: "#93B2FA", backgroundColor: "#F7F9FF" },
  input: { minHeight: 44, maxHeight: 110, paddingTop: 11, paddingBottom: 11, paddingHorizontal: 0, outlineWidth: 0, textAlignVertical: "top", color: colors.ink, fontFamily: "regular", fontSize: 16, lineHeight: 22, includeFontPadding: false },
  error: { color: colors.red, fontSize: 13 },
  send: { backgroundColor: colors.blue, width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },
  disabled: { backgroundColor: "#9DB7F8" },
  closed: { padding: 18, textAlign: "center", color: colors.muted, backgroundColor: colors.white },
});
