import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { supabase } from "@/integrations/supabase/client";
import { colors, Empty, Icon, Text } from "./ui";
import { useSession } from "./session";

type Decision = "accepted" | "declined" | "withdrawn";

interface Request {
  id: string;
  listing_id: string;
  owner_id: string;
  title: string;
  name: string;
  status: string;
  move_in: string;
  duration: string;
  occupation: string;
  introduction: string;
  message: string;
  conversation_id: string | null;
}

interface Requests {
  sent: Request[];
  received: Request[];
}

interface RequestProps {
  back: () => void;
  openChat: (id: string) => void;
  refresh: () => Promise<void>;
}

export async function roomAction(action: "interest" | "respond", payload: Record<string, unknown>) {
  const { data, error } = await supabase.rpc("room_action", { action, payload });
  if (error) throw new Error(error.message);
  return data;
}

export function useRequests(userId?: string) {
  const [result, setResult] = useState<{ userId: string; rows: Requests }>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(Boolean(userId));
  const sequence = useRef(0);

  const load = useCallback(async () => {
    if (!userId) return;
    const current = ++sequence.current;
    setLoading(true);
    setError("");
    try {
      const { data, error } = await supabase.rpc("room_dashboard");
      if (error || !data) throw new Error();
      if (current === sequence.current) setResult({ userId, rows: data as Requests });
    } catch {
      if (current === sequence.current) setError("Couldn’t load room requests.");
    } finally {
      if (current === sequence.current) setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    setResult(undefined);
    void load();
    return () => { sequence.current++; };
  }, [load]);
  return { requests: result && result.userId === userId ? result.rows : undefined, load, loading, error };
}

export function RequestCard({ request, received, openChat, refresh, showListing }: {
  request: Request;
  received: boolean;
  openChat: RequestProps["openChat"];
  refresh: RequestProps["refresh"];
  showListing?: boolean;
}) {
  const [confirm, setConfirm] = useState<"declined" | "withdrawn" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const pending = request.status === "pending";
  const accepted = request.status === "accepted";
  const color = accepted ? colors.green : pending ? colors.blue : colors.muted;

  async function respond(decision: Decision) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const thread = await roomAction("respond", { id: request.id, decision });
      setConfirm(null);
      await refresh();
      if (decision === "accepted" && typeof thread === "string") openChat(thread);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Couldn’t update the request. Try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const status = request.status.charAt(0).toUpperCase() + request.status.slice(1);
  const moveIn = new Date(request.move_in + "T12:00:00").toLocaleDateString("en-IN", {
    day: "numeric", month: "short", year: "numeric",
  });
  return (
    <View style={s.card}>
      <View style={s.row}>
        <View style={s.avatar}><Text weight="heading" style={s.initial}>{request.name.slice(0, 1).toUpperCase()}</Text></View>
        <View style={s.grow}>
          <Text weight="bold" style={s.name}>{request.name}</Text>
          {showListing && <Text numberOfLines={2} style={s.small}>{request.title}</Text>}
        </View>
        <Text weight="bold" style={[s.small, { color }]}>{status}</Text>
      </View>
      <View style={s.row}>
        <Icon name="event" size={17} color={colors.muted} />
        <Text style={[s.small, s.grow]}>
          {moveIn} · {request.duration} {Number(request.duration) === 1 ? "month" : "months"}
          {request.occupation && request.occupation !== "Prefer not to say" ? " · " + request.occupation : ""}
        </Text>
      </View>
      {!!request.introduction && <Text style={s.body}>{request.introduction}</Text>}
      {!!request.message && <Text style={[s.body, s.message]}>{request.message}</Text>}
      {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      {busy ? <ActivityIndicator color={colors.blue} /> : confirm ? (
        <>
          <Text weight="medium">{confirm === "declined" ? "Decline this request?" : "Withdraw this request?"}</Text>
          <View style={s.row}>
            <Pressable accessibilityRole="button" style={s.outline} onPress={() => setConfirm(null)}>
              <Text weight="bold">Cancel</Text>
            </Pressable>
            <Pressable accessibilityRole="button" style={s.outline} onPress={() => void respond(confirm)}>
              <Text weight="bold" style={{ color: colors.red }}>Confirm</Text>
            </Pressable>
          </View>
        </>
      ) : pending ? (
        <View style={s.row}>
          <Pressable accessibilityRole="button" style={s.outline} onPress={() => setConfirm(received ? "declined" : "withdrawn")}>
            <Text weight="bold">{received ? "Decline" : "Withdraw request"}</Text>
          </Pressable>
          {received && (
            <Pressable accessibilityRole="button" style={s.primary} onPress={() => void respond("accepted")}>
              <Text weight="bold" style={{ color: colors.white }}>Accept & chat</Text>
            </Pressable>
          )}
        </View>
      ) : accepted && request.conversation_id ? (
        <Pressable accessibilityRole="button" style={s.chat} onPress={() => openChat(request.conversation_id!)}>
          <Icon name="chat_bubble" size={18} color={colors.blue} />
          <Text weight="bold" style={{ color: colors.blue }}>Open chat</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function RoomRequests({ back, openChat, refresh }: RequestProps) {
  const { user } = useSession();
  const { requests, loading, load, error } = useRequests(user?.id);
  const [tab, setTab] = useState<"received" | "sent" | "connections">("received");
  const tabs = { received: "Received", sent: "Sent", connections: "Connected" } as const;
  const rows = requests && (tab === "connections"
    ? [...requests.received, ...requests.sent].filter((r) => r.status === "accepted")
    : requests[tab]);
  const reload = async () => { await Promise.allSettled([load(), refresh()]); };
  return (
    <View style={s.page}>
      <View style={s.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={back} style={s.back}>
          <Icon name="arrow_back" size={23} color={colors.ink} />
        </Pressable>
        <Text weight="heading" style={s.title}>Room requests</Text>
      </View>
      <View style={s.tabs}>
        {(Object.keys(tabs) as (keyof typeof tabs)[]).map((key) => (
          <Pressable accessibilityRole="tab" accessibilityState={{ selected: key === tab }} key={key}
            onPress={() => setTab(key)} style={[s.tab, key === tab && s.selected]}>
            <Text weight="bold" style={[s.small, { color: key === tab ? colors.white : colors.muted }]}>{tabs[key]}</Text>
          </Pressable>
        ))}
      </View>
      <ScrollView contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
        {!!error && <Empty title={error} icon="cloud_off" action="Try again" onPress={load} />}
        {rows?.length === 0 && (
          <Empty icon="forum" title={tab === "connections" ? "No connections yet" : "No requests yet"}
            message={tab === "connections" ? "Accepted requests open a private chat." : tab === "received"
              ? "People interested in your room will appear here." : "Send a request from a room listing to get started."} />
        )}
        {rows?.map((request) => (
          <RequestCard key={request.id} request={request} received={request.owner_id === user?.id}
            openChat={openChat} refresh={reload} showListing />
        ))}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.white },
  header: { flexDirection: "row", alignItems: "center", paddingVertical: 8, paddingHorizontal: 14, gap: 8 },
  back: { height: 44, width: 44, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 23, color: colors.ink },
  content: { padding: 18, gap: 14, paddingBottom: 40 },
  tabs: { flexDirection: "row", marginHorizontal: 18, padding: 4, borderRadius: 16, backgroundColor: colors.soft },
  tab: { flex: 1, minHeight: 40, alignItems: "center", justifyContent: "center", borderRadius: 12 },
  selected: { backgroundColor: colors.blue },
  card: { borderWidth: 1, borderColor: colors.line, borderRadius: 20, padding: 16, gap: 13 },
  row: { flexDirection: "row", alignItems: "center", gap: 9 },
  avatar: { width: 40, height: 40, backgroundColor: colors.soft, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  initial: { color: colors.blue, fontSize: 18 },
  grow: { flex: 1 },
  name: { fontSize: 16, color: colors.ink },
  small: { fontSize: 13, lineHeight: 20, color: colors.muted },
  body: { color: colors.ink, fontSize: 14, lineHeight: 21 },
  message: { backgroundColor: colors.soft, padding: 12, borderRadius: 12 },
  error: { color: colors.red, lineHeight: 21 },
  outline: { flex: 1, justifyContent: "center", alignItems: "center", borderRadius: 13, padding: 10, minHeight: 46, borderWidth: 1, borderColor: colors.line },
  primary: { flex: 1, justifyContent: "center", alignItems: "center", minHeight: 46, borderRadius: 13, backgroundColor: colors.blue, padding: 10 },
  chat: { justifyContent: "center", alignItems: "center", minHeight: 46, flexDirection: "row", gap: 8, backgroundColor: colors.soft, borderRadius: 13 },
});
