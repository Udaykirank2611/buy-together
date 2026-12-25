export type ChatMessage = {
  id: string;
  body: string;
  senderId: string;
  createdAt: string;
  attachment: string;
  sender: { name: string } | null;
};

type Member = { userId: string; lastRead: string; profile: { name: string; avatar: string } | null };

export type Conversation = {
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
  displayMember?: Member;
  closed: boolean;
  hiddenSenders: string[];
};

export function describeChat(row: Conversation, userId: string, hiddenSenders: string[]): Chat | null {
  const self = row.mine.find((member) => member.userId === userId);
  if (!self) return null;
  const privateChat = row.kind === "direct" || row.kind === "room";
  const peer = privateChat ? row.others[0] : undefined;
  // A reservation opens a shared discussion. Show the other party for a
  // two-person split, while keeping read receipts exclusive to private chats.
  const pairedSplit = row.kind === "offer" && row.others.length === 1 && !hiddenSenders.includes(row.others[0].userId);
  const showPerson = privateChat || pairedSplit;
  const displayMember = showPerson ? row.others[0] : undefined;
  const latest = row.messages[0];
  let subtitle = row.title;
  if (row.kind === "direct" && !row.offerId) subtitle = "Private chat";
  if (pairedSplit) subtitle = "Group chat · " + row.title;
  if (!showPerson) subtitle = (row.kind === "offer" ? "Split offer" : "Group buy") + " · Member discussion";
  return {
    ...row, peer, displayMember, subtitle, hiddenSenders,
    name: showPerson ? displayMember?.profile?.name?.trim() || "Marketplace member" : row.title,
    updated: latest?.createdAt || row.createdAt,
    unread: !!latest && latest.senderId !== userId && Date.parse(latest.createdAt) > Date.parse(self.lastRead),
    closed: Boolean(privateChat && (!peer || hiddenSenders.includes(peer.userId))),
  };
}
