import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { supabase } from "@/integrations/supabase/client";
import { loadChats, markRead, type Chat } from "./chatApi";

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

  useEffect(() => {
    let disposed = false;
    let busy = false;
    let queued = false;
    let connected = false;
    let acknowledged = "";
    let active = !AppState.currentState || AppState.currentState === "active";

    async function sync() {
      if (!active || disposed) return;
      if (busy) {
        queued = true;
        return;
      }
      busy = true;
      try {
        const rows = await loadChats(userId, id);
        if (disposed || !active) return;
        setChats(rows);
        setError(false);
        const current = rows[0];
        if (id && current?.unread && current.messages[0]?.id !== acknowledged) {
          acknowledged = current.messages[0].id;
          void markRead(id).catch(() => { acknowledged = ""; });
        }
      } catch {
        if (!disposed) setError(true);
      } finally {
        busy = false;
        if (!disposed) setRefreshing(false);
        if (queued && !disposed) {
          queued = false;
          void sync();
        }
      }
    }

    schedule.current = sync;
    void sync();
    const changes = AppState.addEventListener("change", (state) => {
      active = state === "active";
      if (active) void sync();
    });
    const channel = supabase.channel("mobile-chats:" + userId + ":" + (id ?? "all"))
      .on("postgres_changes", {
        event: "INSERT", schema: "public", table: "messages",
        ...(id ? { filter: "conversationId=eq." + id } : {}),
      }, sync)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "conversation_members",
        filter: id ? "conversationId=eq." + id : "userId=eq." + userId,
      }, sync)
      .subscribe((status) => {
        connected = status === "SUBSCRIBED";
        if (connected) void sync();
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
      clearInterval(timer);
      void supabase.removeChannel(channel);
    };
  }, [id, userId]);
  return { chats, error, refresh, refreshing };
}
