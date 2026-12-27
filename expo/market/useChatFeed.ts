import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { AppState } from "react-native";
import { supabase } from "@/integrations/supabase/client";
import { loadChats, markRead, type Chat } from "./chatApi";
import { conversationFilters, mergeChatUpdates } from "./chatSummary";

// Realtime events only invalidate the current view. Re-read membership and
// blocked senders under the signed-in account before showing any new text.
export function useChatFeed(userId: string, id?: string) {
  const [chats, setChats] = useState<Chat[] | null>(null);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const schedule = useRef<() => void>(() => {});
  const refresh = useCallback(() => {
    setRefreshing(true);
    schedule.current();
  }, []);

  useFocusEffect(useCallback(() => {
    let disposed = false;
    let busy = false;
    let full = false;
    let initialized = false;
    let inbox: Chat[] = [];
    let subscriptionKey: string | undefined;
    let channel: ReturnType<typeof supabase.channel> | undefined;
    let generation = 0;
    const changed = new Set<string>();
    let batchTimer: ReturnType<typeof setTimeout> | undefined;
    let connected = false;
    let acknowledged = "";
    let active = !AppState.currentState || AppState.currentState === "active";

    function sync() {
      full = true;
      void flush();
    }

    function onChange(payload: { new: Record<string, unknown> }) {
      if (disposed || !active) return;
      const target = payload.new?.conversationId;
      if (id || !initialized || typeof target !== "string" || !target) full = true;
      else changed.add(target);
      if (!batchTimer) batchTimer = setTimeout(() => {
        batchTimer = undefined;
        void flush();
      }, 100);
    }

    async function flush() {
      if (busy || !active || disposed || (!full && !changed.size)) return;
      // One inbox event only re-reads the affected summary. Fall back to a
      // full read on reconnect, membership deletes or very large bursts.
      const subset = full || changed.size > 40 ? undefined : new Set(changed);
      full = false;
      changed.clear();
      busy = true;
      try {
        const rows = await loadChats(userId, id, subset);
        if (disposed || !active) return;
        initialized = true;
        inbox = subset ? mergeChatUpdates(inbox, subset, rows) : rows;
        setChats(inbox);
        watch();
        setError(false);
        const current = rows[0];
        if (id && current?.unread && current.messages[0]?.id !== acknowledged) {
          acknowledged = current.messages[0].id;
          void markRead(id).catch(() => { acknowledged = ""; });
        }
      } catch {
        initialized = false;
        if (!disposed) setError(true);
      } finally {
        busy = false;
        if (!disposed) setRefreshing(false);
        if (!batchTimer && (full || changed.size)) void flush();
      }
    }

    function watch() {
      const filters = id ? ["conversationId=eq." + id] : conversationFilters(inbox.map(chat => chat.id));
      const key = filters.join("|");
      if (key === subscriptionKey) return;
      subscriptionKey = key;
      connected = false;
      if (channel) void supabase.removeChannel(channel);
      const next = supabase.channel("mobile-chats:" + userId + ":" + (id ?? "all") + ":" + ++generation);
      channel = next;
      for (const filter of filters) {
        next.on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter }, onChange);
      }
      next.on("postgres_changes", {
        event: "*", schema: "public", table: "conversation_members",
        filter: id ? "conversationId=eq." + id : "userId=eq." + userId,
      }, onChange).subscribe(status => {
        if (disposed || next !== channel) return;
        connected = status === "SUBSCRIBED";
        // Close the gap between reading memberships and opening the socket.
        if (connected) sync();
      });
    }

    schedule.current = sync;
    void sync();
    const changes = AppState.addEventListener("change", (state) => {
      active = state === "active";
      if (active) void sync();
    });
    // Keep notifications useful on networks that reject WebSockets, and
    // periodically recheck access changes outside the Realtime publication.
    let lastCheck = Date.now();
    const timer = setInterval(() => {
      if (!connected || Date.now() - lastCheck >= 60000) {
        lastCheck = Date.now();
        void sync();
      }
    }, id ? 6000 : 15000);
    return () => {
      disposed = true;
      changes.remove();
      clearTimeout(batchTimer);
      schedule.current = () => {};
      clearInterval(timer);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [id, userId]));
  return { chats, error, refresh, refreshing };
}
