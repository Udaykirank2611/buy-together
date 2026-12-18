import { supabase } from "@/integrations/supabase/client";
import { roomsEnabled } from "./features";

export type ChatMessage = {
  id: string;
  body: string;
  senderId: string;
  createdAt: string;
  attachment: string;
  sender: { name: string } | null;
};

type Member = { userId: string; lastRead: string; profile: { name: string } | null };

type Conversation = {
  id: string;
  title: string;
  createdAt: string;
  kind: "group" | "direct" | "offer" | "room";
  offerId: string | null;
  mine: Pick<Member, "userId" | "lastRead">[];
  others: Member[];
  messages: ChatMessage[];
};

export type Chat = Conversation & {
  name: string;
  subtitle: string;
  updated: string;
  unread: boolean;
  peer?: Member;
  closed: boolean;
  hiddenSenders: string[];
};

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

// The website embeds a listing reference in direct messages for older clients.
const reference = /(?:^|\n\n)\u2063Offer: \/dashboard\/offers\/[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
const literal = "\u2063Plain text";

export function messageText(chat: Chat, message: ChatMessage) {
  if (message.body.endsWith(literal)) return message.body.slice(0, -literal.length);
  if (chat.kind !== "direct") return message.body;
  return message.body.replace(reference, "") || (message.attachment ? "" : "Shared an offer");
}

export function sendText(chat: Chat, draft: string) {
  let body = draft.trim();
  if (!body) throw new Error("Write a message first.");
  if (chat.kind === "direct" && chat.offerId) {
    body += "\n\n\u2063Offer: /dashboard/offers/" + chat.offerId;
  } else if (reference.test(body) || body.endsWith(literal)) {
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

function describe(row: Conversation, userId: string, hiddenSenders: string[]): Chat | null {
  const self = row.mine.find((member) => member.userId === userId);
  if (!self) return null;
  const privateChat = row.kind === "direct" || row.kind === "room";
  const peer = privateChat ? row.others[0] : undefined;
  const latest = row.messages[0];
  const subject = row.kind === "room" ? "Room sharing" : row.kind === "offer" ? "Split offer" : "Group buy";
  const subtitle = privateChat
    ? row.kind === "direct" && !row.offerId ? "Private chat" : row.title
    : subject + " · Member discussion";
  return {
    ...row, peer, subtitle, hiddenSenders,
    name: privateChat ? peer?.profile?.name || "Marketplace member" : row.title,
    updated: latest?.createdAt || row.createdAt,
    unread: !!latest && latest.senderId !== userId && Date.parse(latest.createdAt) > Date.parse(self.lastRead),
    closed: Boolean(privateChat && (!peer || hiddenSenders.includes(peer.userId))),
  };
}

export async function loadChats(userId: string, id?: string): Promise<Chat[]> {
  const blocks = await supabase.from("user_blocks").select("targetId").eq("userId", userId);
  if (blocks.error) throw blocks.error;
  const hidden = blocks.data.map((row) => String(row.targetId));
  // The embedded limit is per conversation, so a busy group cannot crowd out quiet chats.
  let query = supabase.from("conversations")
    .select(`id,title,kind,createdAt,offerId,
      mine:conversation_members!inner(userId,lastRead),
      others:conversation_members(userId,lastRead,profile:profiles(name)),
      messages(${messageFields})`)
    .eq("mine.userId", userId)
    .neq("others.userId", userId)
    .limit(1, { referencedTable: "others" })
    .order("createdAt", { referencedTable: "messages", ascending: false })
    .order("id", { referencedTable: "messages", ascending: false })
    .limit(id ? pageSize : 1, { referencedTable: "messages" });
  if (!roomsEnabled) query = query.neq("kind", "room");
  if (id) query = query.eq("id", id);
  if (hidden.length) query = query.not("messages.senderId", "in", "(" + hidden.join(",") + ")");
  const { data, error } = await query.overrideTypes<Conversation[], { merge: false }>();
  if (error) throw error;
  const results = data.map((row) => describe(row, userId, hidden)).filter((row): row is Chat => row !== null);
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
