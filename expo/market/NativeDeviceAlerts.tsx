import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState, Platform, Pressable, StyleSheet, View } from "react-native";
import * as Push from "expo-notifications";
import { router, useRootNavigationState } from "expo-router";
import { NotificationPrimer } from "@/components/os/NotificationPrimer";
import { supabase } from "@/integrations/supabase/client";
import { useNotificationPermission } from "@/lib/os/notifications";
import { pushNoticeId, registrationQueue, type DeviceStatus } from "./devicePush";
import { useMarket } from "./Market";
import { useNotifications } from "./Notifications";
import { notificationTarget } from "./noticeLinks";
import { useSession } from "./session";
import { colors, Icon, Text } from "./ui";

const DeviceContext = createContext<{ status: DeviceStatus; action: () => void } | null>(null);

function useNoticeTap(owner?: string) {
  const ready = Boolean(useRootNavigationState()?.key);
  const response = Push.useLastNotificationResponse();
  const consumed = useRef<string | undefined>(undefined);
  const { markRead } = useNotifications();
  const { refresh } = useMarket();
  const current = useRef(owner);
  current.current = owner;
  useEffect(() => {
    if (!owner || !ready || !response || response.actionIdentifier !== Push.DEFAULT_ACTION_IDENTIFIER) return;
    const { identifier, content } = response.notification.request;
    const noticeId = pushNoticeId(content.data);
    if (!noticeId || consumed.current === identifier) return;
    consumed.current = identifier;
    Push.clearLastNotificationResponse();
    // A shared phone may now have a different account. Never follow an unverified push link.
    void (async () => {
      const { data } = await supabase.from("notifications").select("link,read").eq("userId", owner)
        .eq("id", noticeId).maybeSingle();
      if (current.current !== owner || consumed.current !== identifier) return;
      if (data && !data.read) void markRead(noticeId);
      const route = notificationTarget(data?.link);
      if (route?.pathname === "/listing") void refresh().catch(() => {});
      router.push(route ?? "/notifications");
    })().catch(() => {
      if (current.current === owner && consumed.current === identifier) router.push("/notifications");
    });
  }, [owner, ready, response, markRead, refresh]);
}

export function DeviceProvider({ children, projectId }: { children: ReactNode; projectId: string }) {
  const { user, profile } = useSession();
  const owner = user?.id;
  const { joined, items } = useMarket();
  const permission = useNotificationPermission();
  const [status, setStatus] = useState<DeviceStatus>("checking");
  const [channel, setChannel] = useState(Platform.OS !== "android");
  const [attempt, retry] = useState(0);
  useNoticeTap(owner);

  useEffect(() => {
    if (!owner || channel) return;
    let live = true;
    void Push.setNotificationChannelAsync("marketplace", {
      name: "Deals and messages", importance: Push.AndroidImportance.HIGH, sound: "default",
    }).then(() => { if (live) setChannel(true); }).catch(() => { if (live) setStatus("error"); });
    return () => { live = false; };
  }, [channel, owner, attempt]);

  useEffect(() => {
    if (!owner || !channel || permission.state === "unknown") return;
    if (!permission.allowed) {
      setStatus(permission.state === "denied" ? "denied" : "ask");
      if (permission.state === "denied") {
        void Promise.resolve(supabase.rpc("market_action", { action: "mobile_device", payload: { enabled: false } })).catch(() => {});
      }
      return;
    }
    let active = true;
    let lastToken = "";
    let lastSync = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let retries = 0;
    const queue = registrationQueue<Push.DevicePushToken>(async devicePushToken => {
      if (!active || (!devicePushToken && Date.now() - lastSync < 12 * 3600000)) return;
      if (!lastToken) setStatus("connecting");
      // A rotated token must be passed directly to avoid requesting it again inside the listener.
      const token = (await Push.getExpoPushTokenAsync({ projectId, devicePushToken })).data;
      if (!active || (token === lastToken && Date.now() - lastSync < 12 * 3600000)) return;
      const session = (await supabase.auth.getSession()).data.session;
      if (!active || session?.user.id !== owner) return;
      const { error } = await supabase.rpc("market_action", { action: "mobile_device", payload: { token } });
      if (error) throw error;
      if (!active) return;
      lastSync = Date.now();
      lastToken = token;
      retries = 0;
      clearTimeout(timer);
      setStatus("ready");
    }, () => {
      setStatus("error");
      lastSync = 0;
      clearTimeout(timer);
      if (retries < 3) timer = setTimeout(() => void queue.sync(), 15000 * 2 ** retries++);
    });
    const rotation = Push.addPushTokenListener(token => { void queue.sync(token); });
    const activity = AppState.addEventListener("change", state => { if (state === "active") void queue.sync(); });
    void queue.sync();
    return () => {
      active = false;
      queue.stop();
      clearTimeout(timer);
      rotation.remove();
      activity.remove();
    };
  }, [owner, channel, permission.allowed, permission.state, projectId, attempt]);

  function action() {
    if (status === "error") { retry(value => value + 1); return; }
    const task = status === "ask" ? permission.ask() : permission.openSettings();
    void task.catch(() => setStatus("error"));
  }
  const hasActivity = joined.size > 0 || items.some(item => item.ownerId === owner);
  return <DeviceContext.Provider value={{ status, action }}>
    {children}
    {owner && channel && profile?.complete && hasActivity && (
      <NotificationPrimer when={status === "ask"} symbol="bell.badge" title="Stay up to date"
        body="Get alerts about messages and changes to deals you joined, even when Dealationship is closed." />
    )}
  </DeviceContext.Provider>;
}

const controls: Record<DeviceStatus, [string, string]> = {
  checking: ["Checking phone alerts…", ""],
  connecting: ["Connecting this phone…", ""],
  ask: ["Get alerts even when the app is closed.", "Enable"],
  ready: ["Phone alerts are on.", "Settings"],
  denied: ["Phone alerts are off.", "Settings"],
  error: ["Couldn’t connect phone alerts.", "Retry"],
};

export function AlertControl() {
  const state = useContext(DeviceContext);
  if (!state) return null;
  const [message, action] = controls[state.status];
  return <View style={styles.row}>
    <Icon name="notifications" color={colors.blue} size={20} />
    <Text style={styles.message} accessibilityLiveRegion="polite">{message}</Text>
    {!!action && <Pressable accessibilityRole="button" accessibilityLabel={action + " phone alerts"}
      style={styles.button} onPress={state.action}>
      <Text weight="bold" style={styles.text}>{action}</Text>
    </Pressable>}
  </View>;
}

const styles = StyleSheet.create({
  row: { marginHorizontal: 16, paddingHorizontal: 14, paddingVertical: 4, backgroundColor: colors.soft,
    borderRadius: 16, flexDirection: "row", alignItems: "center", gap: 10, minHeight: 54 },
  message: { flex: 1, fontSize: 14, lineHeight: 20 },
  button: { justifyContent: "center", minHeight: 44, paddingHorizontal: 4 },
  text: { color: colors.blue, fontSize: 14 },
});
