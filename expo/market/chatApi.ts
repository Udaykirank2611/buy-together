import { supabase } from "@/integrations/supabase/client";
import { roomsEnabled } from "./features";
import { describeChat, offerReference, type Conversation, type Chat, type ChatMessage } from "./chatSummary";

export type { Chat, ChatMessage } from "./chatSummary";

const messageFields = "id,body,senderId,createdAt,attachment,sender:profiles(name)";
export const pageSize = 50;

async function action(name: string, payload: Record<string, string>) {
  const { data, error } = await supabase.rpc("market_action", { action: name, payload });
  if (error) throw new Error(error.message);
  return data;
}

async function open(name: "open_thread" | "open_offer_chat", payload: Record<string, string>): Promise<string> {
  const data = await action(name, payload);
  if (typeof data !== "string" || !data) throw new Error("This chat is unavailable.");
  return data;
}

export function openDiscussion(kind: "group" | "offer", id: string) {
  return open("open_thread", { kind, id });
}

export function openOfferChat(offerId: string) {
  return open("open_offer_chat", { id: offerId });
}

export function markRead(id: string) {
  return action("thread_read", { id });
}

const literal = "\u2063Plain text";

export function messageText(chat: Chat, message: ChatMessage) {
  if (message.body.endsWith(literal)) return message.body.slice(0, -literal.length);
  if (chat.kind !== "direct") return message.body;
  return message.body.replace(offerReference, "") || (message.attachment ? "" : "Shared an offer");
}

export function sendText(chat: Chat, draft: string) {
  let body = draft.trim();
  if (!body) throw new Error("Write a message first.");
  if (chat.kind === "direct" && chat.offerId) {
    body += "\n\n\u2063Offer: /dashboard/offers/" + chat.offerId;
  } else if (offerReference.test(body) || body.endsWith(literal)) {
    body += literal;
  }
  if (body.length > 5000) throw new Error("Please shorten your message and try again.");
  return action("message", { id: chat.id, body, attachment: "" });
}

export async function attachmentUrl(path: string) {
  const { data, error } = await supabase.storage.from("attachments").createSignedUrl(path, 120);
  if (error || !data?.signedUrl.startsWith("https://")) throw new Error("Attachment unavailable.");
  return data.signedUrl;
}

export async function loadChats(userId: string, id?: string, updated?: ReadonlySet<string>): Promise<Chat[]> {
  const blocks = await supabase.from("user_blocks").select("targetId").eq("userId", userId);
  if (blocks.error) throw blocks.error;
  const hidden = blocks.data.map((row) => String(row.targetId));
  // The embedded limit is per conversation, so a busy group cannot crowd out quiet chats.
  const batch = 100;
  const results: Chat[] = [];
  let cursor: string | undefined;
  do {
    let query = supabase.from("conversations")
      .select(`id,title,kind,createdAt,offerId,targetId,
        mine:conversation_members!inner(userId,lastRead),
        others:conversation_members(userId,lastRead,profile:profiles(name,avatar)),
        messages(${messageFields})`)
      .eq("mine.userId", userId)
      .neq("others.userId", userId)
      .limit(2, { referencedTable: "others" })
      .order("createdAt", { referencedTable: "messages", ascending: false })
      .order("id", { referencedTable: "messages", ascending: false })
      .limit(id ? pageSize : 1, { referencedTable: "messages" });
    if (!roomsEnabled) query = query.neq("kind", "room");
    if (id) query = query.eq("id", id);
    else if (updated) query = query.in("id", [...updated]);
    if (hidden.length) query = query.not("messages.senderId", "in", "(" + hidden.join(",") + ")");
    if (cursor) query = query.gt("id", cursor);
    const { data, error } = await query.order("id").limit(batch).overrideTypes<Conversation[], { merge: false }>();
    if (error) throw error;
    results.push(...data.map((row) => describeChat(row, userId, hidden)).filter((row): row is Chat => row !== null));
    cursor = data.length === batch ? data[batch - 1].id : undefined;
  } while (cursor);
  if (id && results[0]?.kind === "room") {
    const context = await supabase.rpc("room_chat_context", { thread_id: id });
    if (context.error) throw context.error;
    if (context.data?.connection !== "accepted") results[0].closed = true;
  }
  return results.sort((a, b) => Date.parse(b.updated) - Date.parse(a.updated));
}

// Paginate by the oldest visible message, even as new messages arrive at the other end.
export async function earlierMessages(chat: Chat, oldest: ChatMessage) {
  let query = supabase.from("messages").select(messageFields)
    .eq("conversationId", chat.id)
    .or(`createdAt.lt.${oldest.createdAt},and(createdAt.eq.${oldest.createdAt},id.lt.${oldest.id})`)
    .order("createdAt", { ascending: false })
    .order("id", { ascending: false })
    .limit(pageSize);
  if (chat.hiddenSenders.length) {
    query = query.not("senderId", "in", "(" + chat.hiddenSenders.join(",") + ")");
  }
  const { data, error } = await query.overrideTypes<ChatMessage[], { merge: false }>();
  if (error) throw error;
  return data;
}
