import type { Market } from "../data/types";

export function roomsHead() {
  return {
    meta: [
      { title: "Room sharing · Coming soon | Dealationship" },
      { name: "robots", content: "noindex" },
      { name: "description", content: "Room sharing is coming soon to Dealationship." },
    ],
  };
}

type Inbox = Pick<Market, "conversations" | "messages" | "conversationMembers" | "notifications">;

// Keep existing room history intact, but out of chats, previews and unread counts.
export function withoutRoomActivity<T extends Inbox>(market: T): T {
  const hidden = new Set(market.conversations.filter((c) => c.kind === "room").map((c) => c.id));
  const notifications = market.notifications.filter(({ link, title }) => {
    if (title === "Room interest accepted" || /^\/(?:dashboard\/)?rooms(?:[/?#]|$)/.test(link))
      return false;
    if (!hidden.size || !link?.startsWith("/dashboard/messages?")) return true;
    const conversation = new URLSearchParams(link.split(/[?#]/)[1]).get("conversation");
    return !conversation || !hidden.has(conversation);
  });
  if (!hidden.size) return { ...market, notifications };
  return {
    ...market,
    notifications,
    conversations: market.conversations.filter((c) => !hidden.has(c.id)),
    messages: market.messages.filter((m) => !hidden.has(m.conversationId)),
    conversationMembers: market.conversationMembers.filter((m) => !hidden.has(m.conversationId)),
  };
}
