export type ChatMessage = {
  id: string;
  body: string;
  senderId: string;
  createdAt: string;
  attachment: string;
  sender: { name: string } | null;
};

type Member = { userId: string; lastRead: string; profile: { name: string; avatar: string } | null };

// Older direct messages from the website carry the listing reference in a
// trailing marker. Pasted URLs and escaped markers are ordinary message text.
export const offerReference = /(?:^|\n\n)\u2063Offer: \/dashboard\/offers\/([a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12})$/i;

export type Conversation = {
  id: string;
  title: string;
  createdAt: string;
  kind: "group" | "direct" | "offer" | "room";
  offerId: string | null;
  targetId: string | null;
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
  displayMember?: Member;
  listing?: { kind: "offer" | "group"; id: string };
  closed: boolean;
  hiddenSenders: string[];
};

// Rows that are no longer visible under RLS must disappear from the inbox.
export function mergeChatUpdates(previous: Chat[], requested: ReadonlySet<string>, fresh: Chat[]) {
  return [...previous.filter(chat => !requested.has(chat.id)), ...fresh]
    .sort((a, b) => Date.parse(b.updated) - Date.parse(a.updated));
}

// Realtime's IN filter accepts at most 100 values. Keep the subscription
// stable when the latest message merely changes the inbox's sort order.
export function conversationFilters(ids: string[]) {
  const ordered = [...new Set(ids)].sort();
  const result: string[] = [];
  for (let i = 0; i < ordered.length; i += 100) {
    result.push("conversationId=in.(" + ordered.slice(i, i + 100).join(",") + ")");
  }
  return result;
}

function chatListing(row: Conversation): Chat["listing"] {
  // targetId is a person for DMs and a listing for shared discussions.
  if (row.kind === "direct") {
    if (row.offerId) return { kind: "offer", id: row.offerId };
    for (const message of row.messages) {
      const id = offerReference.exec(message.body)?.[1];
      if (id) return { kind: "offer", id };
    }
  }
  if ((row.kind === "offer" || row.kind === "group") && row.targetId) {
    return { kind: row.kind, id: row.targetId };
  }
}

export function describeChat(row: Conversation, userId: string, hiddenSenders: string[]): Chat | null {
  const self = row.mine.find((member) => member.userId === userId);
  if (!self) return null;
  const privateChat = row.kind === "direct" || row.kind === "room";
  const peer = privateChat ? row.others[0] : undefined;
  const listing = chatListing(row);
  // A two-person group can still gain members. Retain its group label and
  // keep read receipts exclusive to private chats.
  const visible = row.others.filter(member => !hiddenSenders.includes(member.userId));
  const displayMember = privateChat ? peer : row.others.length === 1 ? visible[0] : undefined;
  const person = displayMember?.profile?.name.trim() || "Marketplace member";
  const latest = row.messages[0];
  const name = listing || !privateChat
    ? row.title.trim() || (row.kind === "group" ? "Group buy" : "Split offer")
    : person;
  let subtitle = row.kind === "room" ? row.title : listing ? person : "Private chat";
  if (!privateChat) {
    const group = row.kind === "offer" ? "Group chat" : "Group buy";
    const names = visible.map(member => member.profile?.name.trim()).filter(Boolean).join(", ");
    subtitle = displayMember ? person + " · " + group : group + " · " + (names || "Member discussion");
  }
  return {
    ...row, peer, displayMember, listing, name, subtitle, hiddenSenders,
    updated: latest?.createdAt || row.createdAt,
    unread: !!latest && latest.senderId !== userId && Date.parse(latest.createdAt) > Date.parse(self.lastRead),
    closed: Boolean(privateChat && (!peer || hiddenSenders.includes(peer.userId))),
  };
}
