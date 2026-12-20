import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator, FlatList, KeyboardAvoidingView, Linking, Platform,
  Pressable, StyleSheet, TextInput, View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  attachmentUrl, earlierMessages, messageText, pageSize, sendText, type Chat, type ChatMessage,
} from "./chatApi";
import { useChatFeed } from "./useChatFeed";
import { colors, Empty, Icon, Loading, Text } from "./ui";
import { PhotoViewer } from "./PhotoViewer";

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

function Portrait({ chat, small }: { chat: Chat; small?: boolean }) {
  const initials = chat.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const room = chat.kind === "room";
  return (
    <View style={[s.portrait, small && s.smallPortrait, room && { backgroundColor: "#E0F6EE" }]}>
      {chat.kind === "direct" ? (
        <Text weight="bold" style={{ color: colors.blue, fontSize: small ? 15 : 17 }}>{initials}</Text>
      ) : (
        <Icon name={room ? "home" : "group"} color={room ? colors.green : colors.blue} size={small ? 21 : 25} />
      )}
    </View>
  );
}

function Retry({ retry }: { retry: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={retry} style={s.retry}>
      <Icon name="refresh" size={18} color={colors.blue} />
      <Text weight="medium" style={{ color: colors.blue }}>Couldn’t refresh chats. Tap to retry.</Text>
    </Pressable>
  );
}

type InboxProps = { userId: string; openChat: (id: string) => void };
export function Chats({ userId, openChat }: InboxProps) {
  const { chats, error, refreshing, refresh } = useChatFeed(userId);
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const filtered = chats?.filter((chat) => (chat.name + " " + chat.subtitle).toLowerCase().includes(term));
  return (
    <View style={s.screen}>
      <Text weight="heading" style={s.heading}>Chats</Text>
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
          contentContainerStyle={s.list}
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
              <Pressable
                accessibilityRole="button" onPress={() => openChat(chat.id)}
                style={({ pressed }) => [s.row, pressed && s.pressed]}
              >
                <Portrait chat={chat} />
                <View style={s.rowBody}>
                  <View style={s.line}>
                    <Text numberOfLines={1} weight="bold" style={s.title}>{chat.name}</Text>
                    <Text style={[s.timestamp, chat.unread && { color: colors.blue }]}>{dayLabel(chat.updated, true)}</Text>
                  </View>
                  <Text numberOfLines={1} weight="medium" style={s.subject}>{chat.subtitle}</Text>
                  <View style={s.line}>
                    <Text numberOfLines={1} weight={chat.unread ? "bold" : "regular"} style={[s.preview, chat.unread && { color: colors.ink }]}>
                      {preview}
                    </Text>
                    {chat.unread && <View accessible accessibilityLabel="Unread" style={s.dot} />}
                  </View>
                </View>
              </Pressable>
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
  async function open() {
    setState("loading");
    try {
      const url = await attachmentUrl(path);
      if (/\.(jpe?g|png|webp|gif|heic)$/i.test(path)) setPhoto(url);
      else await Linking.openURL(url);
      setState("idle");
    } catch {
      setState("failed");
    }
  }
  return (
    <>
      <Pressable accessibilityRole="button" onPress={open} disabled={state === "loading"} style={s.attachment}>
        <Icon name="attach_file" color={color} size={18} />
        <Text weight="bold" style={{ color }}>
          {state === "loading" ? "Opening…" : state === "failed" ? "Retry attachment" : "Open attachment"}
        </Text>
      </Pressable>
      {photo && <PhotoViewer source={photo} title="Chat photo" privatePhoto close={() => setPhoto(undefined)} />}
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
      {newDay && <Text weight="medium" style={s.day}>{day}</Text>}
      <View style={[s.bubble, mine ? s.outgoing : s.incoming]}>
        {!mine && !chat.peer && (newDay || item.senderId !== older?.senderId) && (
          <Text weight="bold" style={s.sender}>{item.sender?.name || "Member"}</Text>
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
      contentContainerStyle={s.history}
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
  const locked = useRef(false);
  const disabled = !draft.trim() || busy;
  async function send() {
    if (locked.current || disabled) return;
    locked.current = true;
    setBusy(true);
    setFailure("");
    try {
      await sendText(chat, draft);
      setDraft("");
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
        <TextInput
          multiline maxLength={chat.offerId ? 4900 : 5000} value={draft} editable={!busy}
          onChangeText={setDraft} placeholder="Write a message…" placeholderTextColor={colors.muted}
          accessibilityLabel="Message" style={s.input}
        />
        <Pressable
          accessibilityLabel="Send message" accessibilityRole="button"
          disabled={disabled} onPress={send} style={[s.send, disabled && !busy && s.disabled]}
        >
          {busy ? <ActivityIndicator color={colors.white} /> : <Icon name="arrow_upward" color={colors.white} size={24} />}
        </Pressable>
      </View>
    </View>
  );
}

type ThreadProps = { userId: string; id: string; back: () => void };
export function ChatThread({ userId, id, back }: ThreadProps) {
  const { chats, error, refresh } = useChatFeed(userId, id);
  const insets = useSafeAreaInsets();
  const chat = chats?.[0];
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={insets.top} style={[s.screen, { backgroundColor: colors.bg }]}
    >
      <View style={s.header}>
        <Pressable accessibilityLabel="Go back" accessibilityRole="button" onPress={back} hitSlop={10} style={s.back}>
          <Icon name="arrow_back" color={colors.ink} size={24} />
        </Pressable>
        {chat && <Portrait chat={chat} small />}
        <View style={{ flex: 1 }}>
          <Text weight="bold" style={s.title} numberOfLines={1}>{chat?.name || "Chat"}</Text>
          {chat && <Text numberOfLines={1} style={s.subheading}>{chat.subtitle}</Text>}
        </View>
      </View>
      {error && <Retry retry={refresh} />}
      {!chats && !error && <Loading />}
      {chats && !chat && <View style={s.center}><Text weight="bold">This chat is unavailable.</Text></View>}
      {chat && (
        <>
          <History chat={chat} userId={userId} />
          {chat.closed
            ? <Text style={s.closed}>This conversation is closed.</Text>
            : <Composer chat={chat} refresh={refresh} />}
        </>
      )}
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  heading: { marginHorizontal: 20, marginTop: 16, marginBottom: 14, fontSize: 29, letterSpacing: -1, color: colors.ink },
  search: { marginHorizontal: 20, marginBottom: 8, minHeight: 48, borderRadius: 15, paddingHorizontal: 14, backgroundColor: colors.bg, flexDirection: "row", alignItems: "center", gap: 9 },
  searchInput: { flex: 1, paddingVertical: 10, color: colors.ink, fontFamily: "regular", fontSize: 15 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28, gap: 10 },
  emptyText: { fontSize: 15, lineHeight: 23, textAlign: "center", color: colors.muted, maxWidth: 300 },
  list: { flexGrow: 1, paddingBottom: 16 },
  row: { flexDirection: "row", gap: 13, paddingHorizontal: 20, alignItems: "center" },
  pressed: { backgroundColor: colors.bg },
  portrait: { alignItems: "center", justifyContent: "center", width: 50, height: 50, borderRadius: 25, backgroundColor: colors.soft },
  smallPortrait: { width: 40, height: 40, borderRadius: 20 },
  rowBody: { flex: 1, paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, gap: 3 },
  line: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  title: { fontSize: 16, color: colors.ink, flexShrink: 1, letterSpacing: -0.2 },
  timestamp: { fontSize: 11, color: colors.muted },
  subject: { fontSize: 12, color: colors.blue },
  preview: { fontSize: 14, color: colors.muted, flexShrink: 1 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.blue },
  header: { paddingRight: 20, paddingLeft: 12, paddingVertical: 12, flexDirection: "row", alignItems: "center", gap: 11, backgroundColor: colors.white, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  back: { minHeight: 40, minWidth: 32, alignItems: "center", justifyContent: "center" },
  subheading: { fontSize: 12, color: colors.muted, marginTop: 1 },
  retry: { minHeight: 44, backgroundColor: colors.soft, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 12 },
  history: { paddingHorizontal: 16, paddingBottom: 10, paddingTop: 14 },
  day: { textAlign: "center", color: colors.muted, fontSize: 12, marginVertical: 14 },
  bubble: { borderRadius: 19, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 7, marginVertical: 3, maxWidth: "85%", gap: 3 },
  outgoing: { alignSelf: "flex-end", backgroundColor: colors.blue, borderBottomRightRadius: 5 },
  incoming: { alignSelf: "flex-start", backgroundColor: colors.white, borderBottomLeftRadius: 5, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  sender: { color: colors.blue, fontSize: 13 },
  body: { fontSize: 15, lineHeight: 22, color: colors.ink },
  white: { color: colors.white },
  attachment: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 7 },
  sentTime: { flexDirection: "row", gap: 4, alignItems: "center", alignSelf: "flex-end" },
  smallTime: { fontSize: 10, color: colors.muted },
  composer: { backgroundColor: colors.white, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10, gap: 8, borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth },
  composeBar: { flexDirection: "row", alignItems: "flex-end", gap: 10 },
  input: { flex: 1, minHeight: 46, maxHeight: 130, paddingVertical: 12, paddingHorizontal: 17, borderRadius: 23, backgroundColor: colors.bg, color: colors.ink, fontFamily: "regular", fontSize: 16, lineHeight: 21 },
  error: { color: colors.red, fontSize: 13 },
  send: { backgroundColor: colors.blue, width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },
  disabled: { backgroundColor: "#9DB7F8" },
  closed: { padding: 18, textAlign: "center", color: colors.muted, backgroundColor: colors.white },
});
