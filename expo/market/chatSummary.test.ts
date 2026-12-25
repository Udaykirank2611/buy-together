import assert from "node:assert/strict";
import { test } from "node:test";
import { describeChat, type Conversation } from "./chatSummary.ts";

const lastRead = "2026-04-12T15:00:00Z";
const partner = { userId: "buyer", profile: { name: "Maya Rao", avatar: "https://example.test/avatar.jpg" }, lastRead };
const conversation: Conversation = {
  id: "chat", title: "Two cotton shirts", kind: "direct", offerId: "shirt", createdAt: lastRead,
  mine: [{ userId: "owner", lastRead }], others: [partner],
  messages: [{
    id: "msg", senderId: "buyer", createdAt: "2026-04-12T15:30:00Z", sender: partner.profile,
    body: "Can we meet at the store?", attachment: "",
  }],
};

test("direct chats identify the other person and show listing context and the latest unread message", () => {
  const chat = describeChat(conversation, "owner", []);
  assert.equal(chat?.name, "Maya Rao");
  assert.equal(chat?.displayMember?.profile?.avatar, partner.profile.avatar);
  assert.equal(chat?.subtitle, conversation.title);
  assert.equal(chat?.unread, true);
  assert.equal(chat?.updated, conversation.messages[0].createdAt);
  assert.equal(describeChat(conversation, "other", []), null);
  assert.equal(describeChat(conversation, "owner", ["buyer"])?.closed, true);
});

test("a two-member split shows the other person without presenting the shared thread as a private chat", () => {
  const split = { ...conversation, kind: "offer" as const };
  const chat = describeChat(split, "owner", []);
  assert.equal(chat?.name, "Maya Rao");
  assert.equal(chat?.displayMember, partner);
  assert.equal(chat?.subtitle, "Group chat · Two cotton shirts");
  assert.equal(chat?.peer, undefined);
  assert.equal(describeChat(split, "owner", ["buyer"])?.displayMember, undefined);
});

test("larger discussions show the listing name instead of picking an arbitrary member", () => {
  const others = [partner, { ...partner, userId: "another buyer" }];
  const chat = describeChat({ ...conversation, kind: "offer", others }, "owner", []);
  assert.equal(chat?.name, conversation.title);
  assert.equal(chat?.displayMember, undefined);
  assert.equal(chat?.subtitle, "Split offer · Member discussion");
});
