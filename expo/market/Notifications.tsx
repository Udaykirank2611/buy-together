import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState, Pressable, StyleSheet, View } from "react-native";
import { router, useGlobalSearchParams, usePathname } from "expo-router";
import { useToast } from "@/components/ui/Toast";
import { supabase } from "@/integrations/supabase/client";
import { roomsEnabled } from "./features";
import { notificationTarget, updatedReadState, type Notice } from "./noticeLinks";
import { useSession } from "./session";
import { colors, Icon, Text } from "./ui";

const pageSize = 40;
type Inbox = { rows: Notice[]; unread: number; more: boolean };
type State = Inbox & { owner?: string; loaded: boolean; error: boolean; refreshing: boolean };
const empty: State = { rows: [], unread: 0, more: false, loaded: false, error: false, refreshing: false };
const NotificationContext = createContext<(State & {
  refresh: () => void;
  loadMore: () => void;
  markRead: (id?: string) => Promise<void>;
}) | null>(null);

async function hiddenChatLinks(userId: string) {
  if (roomsEnabled) return [];
  const { data, error } = await supabase.from("conversations")
    .select("id,mine:conversation_members!inner(userId)").eq("kind", "room").eq("mine.userId", userId);
  if (error) throw error;
  return data.map(row => "/dashboard/messages?conversation=" + row.id);
}

async function loadInbox(userId: string, hidden: string[], size: number): Promise<Inbox> {
  function query(countOnly = false) {
    let request = supabase.from("notifications")
      .select("id,title,body,link,read,createdAt", countOnly ? { count: "exact", head: true } : {})
      .eq("userId", userId);
    if (!roomsEnabled) {
      request = request.neq("title", "Room interest accepted")
        .not("link", "like", "/dashboard/rooms*").not("link", "like", "/rooms*");
      if (hidden.length) request = request.not("link", "in", "(" + hidden.join(",") + ")");
    }
    return request;
  }
  const { data, error } = await query().order("createdAt", { ascending: false })
    .order("id", { ascending: false }).limit(size + 1);
  if (error) throw error;
  if (data.length <= size) return { rows: data, unread: data.filter(n => !n.read).length, more: false };
  // Include older unread items in the badge even when only the first page is visible.
  const count = await query(true).eq("read", false);
  if (count.error) throw count.error;
  return { rows: data.slice(0, size), unread: count.count ?? 0, more: true };
}

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const owner = user?.id;
  const toast = useToast();
  const path = usePathname();
  const { id } = useGlobalSearchParams();
  const location = useRef({ path, id });
  useEffect(() => { location.current = { path, id }; }, [path, id]);
  const [state, setState] = useState<State>(empty);
  const schedule = useRef<(more?: boolean) => void>(() => {});
  const current = state.owner === owner ? state : empty;

  useEffect(() => {
    setState({ ...empty, owner });
    if (!owner) return;
    const userId = owner;
    let active = !AppState.currentState || AppState.currentState === "active";
    let disposed = false;
    let busy = false;
    let queued = false;
    let connected = false;
    let size = pageSize;
    let hidden: string[] | undefined;
    let latest: string | undefined;
    let toastId: number | undefined;

    async function sync() {
      if (!active || disposed) return;
      if (busy) { queued = true; return; }
      busy = true;
      try {
        hidden ??= await hiddenChatLinks(userId);
        const inbox = await loadInbox(userId, hidden, size);
        if (disposed || !active) return;
        setState({ ...inbox, owner: userId, loaded: true, error: false, refreshing: false });
        const first = inbox.rows[0];
        // Skip initial history, updates to read state and the open conversation.
        if (first && !first.read && latest !== undefined && latest !== first.id) {
          const route = notificationTarget(first.link);
          const here = location.current;
          if (here.path !== "/notifications" &&
            !(here.path === "/chat" && route?.pathname === "/chat" && route.params.id === here.id)) {
            if (toastId !== undefined) toast.dismiss(toastId);
            toastId = toast.show({
              message: first.title,
              action: { label: "View", onPress: () => { if (!disposed) router.push("/notifications"); } },
            });
          }
        }
        latest = first?.id ?? "";
      } catch {
        if (!disposed) setState(prev => ({ ...prev, error: true, refreshing: false }));
      } finally {
        busy = false;
        if (queued && !disposed) { queued = false; void sync(); }
      }
    }

    schedule.current = more => {
      if (more && !busy) size += pageSize;
      void sync();
    };
    void sync();
    const app = AppState.addEventListener("change", next => {
      active = next === "active";
      if (active) void sync();
      else latest = undefined;
    });
    // Re-read under the current session's RLS policies instead of displaying
    // websocket payloads. Coalesce bursts of events from 'Mark all as read'.
    const channel = supabase.channel("mobile-notifications:" + userId)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "notifications", filter: "userId=eq." + userId,
      }, sync)
      .subscribe(status => {
        connected = status === "SUBSCRIBED";
        if (connected) void sync();
      });
    let ticks = 0;
    const timer = setInterval(() => {
      if (!connected || ++ticks >= 4) { ticks = 0; void sync(); }
    }, 15000);
    return () => {
      disposed = true;
      schedule.current = () => {};
      if (toastId !== undefined) toast.dismiss(toastId);
      clearInterval(timer);
      app.remove();
      void supabase.removeChannel(channel);
    };
  }, [owner, toast]);

  const refresh = useCallback(() => {
    setState(prev => ({ ...prev, refreshing: true }));
    schedule.current();
  }, []);
  const markRead = useCallback(async (noticeId?: string) => {
    if (!owner || noticeId === "") return;
    try {
      const { error } = await supabase.rpc("market_action", {
        action: "notice_read", payload: noticeId ? { id: noticeId } : {},
      });
      if (error) throw error;
      setState(prev => prev.owner !== owner ? prev : {
        ...prev, ...updatedReadState(prev.rows, prev.unread, noticeId),
      });
    } catch {
      toast.show({ message: "Couldn’t mark as read. Try again." });
    } finally {
      schedule.current();
    }
  }, [owner, toast]);

  return <NotificationContext.Provider value={{
    ...current, refresh, loadMore: () => schedule.current(true), markRead,
  }}>{children}</NotificationContext.Provider>;
}

export function useNotifications() {
  const value = useContext(NotificationContext);
  if (!value) throw new Error("NotificationProvider is missing.");
  return value;
}

export function NotificationBell() {
  const { unread } = useNotifications();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={"Notifications, " + unread + " unread"}
      onPress={() => router.push("/notifications")} style={({ pressed }) => [s.bell, pressed && { backgroundColor: colors.soft }]}>
      <Icon name="notifications" size={26} filled={!!unread} color={unread ? colors.blue : colors.ink} />
      {unread > 0 && <View style={s.badge}>
        <Text allowFontScaling={false} weight="bold" style={s.count}>{unread > 99 ? "99+" : unread}</Text>
      </View>}
    </Pressable>
  );
}

const s = StyleSheet.create({
  bell: { width: 44, height: 44, borderRadius: 22, justifyContent: "center", alignItems: "center" },
  badge: { position: "absolute", right: 0, top: 0, backgroundColor: colors.red, minWidth: 20, height: 20,
    borderRadius: 10, borderColor: colors.white, borderWidth: 2, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  count: { color: colors.white, fontSize: 10, lineHeight: 14 },
});
