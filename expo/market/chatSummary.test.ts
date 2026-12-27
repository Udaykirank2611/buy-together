import assert from "node:assert/strict";
import { test } from "node:test";
import { conversationFilters, describeChat, mergeChatUpdates, type Conversation } from "./chatSummary.ts";

const lastRead = "2026-04-12T15:00:00Z";
const partner = { userId: "buyer", profile: { name: "Maya Rao", avatar: "https://example.test/avatar.jpg" }, lastRead };
const conversation: Conversation = {
  id: "chat", title: "Two cotton shirts", kind: "direct", offerId: "shirt", targetId: "buyer", createdAt: lastRead,
  mine: [{ userId: "owner", lastRead }], others: [partner],
  messages: [{
    id: "msg", senderId: "buyer", createdAt: "2026-04-12T15:30:00Z", sender: partner.profile,
    body: "Can we meet at the store?", attachment: "",
  }],
};

test("chat subscriptions only include known threads in stable batches of 100", () => {
  const ids = Array.from({ length: 201 }, (_, i) => "thread" + String(i).padStart(3, "0"));
  const filters = conversationFilters(ids);
  assert.equal(filters.length, 3);
  assert.equal(filters[2], "conversationId=in.(thread200)");
  assert.deepEqual(filters, conversationFilters([...ids, "thread200"].reverse()));
  assert.deepEqual(conversationFilters([]), []);
});

test("partial chat refresh retains quiet threads, drops inaccessible ones and reorders updated summaries", () => {
  const row = describeChat(conversation, "owner", [])!;
  const quiet = { ...row, id: "quiet" };
  const fresh = { ...row, updated: "2026-04-13T12:00:00Z" };
  const before = [quiet, row, { ...row, id: "left" }];
  assert.deepEqual(mergeChatUpdates(before, new Set(["chat", "left"]), [fresh]), [fresh, quiet]);
  assert.equal(before.length, 3);
});

test("direct offer chats lead with the listing, link by offerId and show the peer and latest unread message", () => {
  const chat = describeChat(conversation, "owner", []);
  assert.equal(chat?.name, conversation.title);
  assert.equal(chat?.displayMember?.profile?.avatar, partner.profile.avatar);
  assert.equal(chat?.subtitle, "Maya Rao");
  assert.deepEqual(chat?.listing, { kind: "offer", id: "shirt" });
  assert.equal(chat?.unread, true);
  assert.equal(chat?.updated, conversation.messages[0].createdAt);
  assert.equal(describeChat(conversation, "other", []), null);
  assert.equal(describeChat(conversation, "owner", ["buyer"])?.closed, true);
});

test("a two-member split shows the other person without presenting the shared thread as a private chat", () => {
  const split = { ...conversation, kind: "offer" as const, offerId: null, targetId: "shared" };
  const chat = describeChat(split, "owner", []);
  assert.equal(chat?.name, conversation.title);
  assert.equal(chat?.displayMember, partner);
  assert.equal(chat?.subtitle, "Maya Rao · Group chat");
  assert.deepEqual(chat?.listing, { kind: "offer", id: "shared" });
  assert.equal(chat?.peer, undefined);
  assert.equal(describeChat(split, "owner", ["buyer"])?.displayMember, undefined);
});

test("larger discussions show the listing name instead of picking an arbitrary member", () => {
  const others = [partner, { ...partner, userId: "another buyer", profile: { name: "Arun", avatar: "" } }];
  const chat = describeChat({ ...conversation, kind: "group", targetId: "group-buy", others }, "owner", []);
  assert.equal(chat?.name, conversation.title);
  assert.equal(chat?.displayMember, undefined);
  assert.equal(chat?.subtitle, "Group buy · Maya Rao, Arun");
  assert.deepEqual(chat?.listing, { kind: "group", id: "group-buy" });
});

test("ordinary DMs and rooms never link to a person as if it were a listing", () => {
  const direct = { ...conversation, offerId: null };
  const chat = describeChat(direct, "owner", []);
  assert.equal(chat?.listing, undefined);
  assert.equal(chat?.name, "Maya Rao");
  assert.equal(chat?.subtitle, "Private chat");
  assert.equal(describeChat({ ...direct, kind: "room" }, "owner", [])?.listing, undefined);
  assert.equal(describeChat({ ...direct, kind: "offer", targetId: null }, "owner", [])?.listing, undefined);
});

test("older website chat references work without overriding a direct chat's original offer", () => {
  const id = "10000000-1000-4100-8000-000000000001";
  const body = "Meet here\n\n\u2063Offer: /dashboard/offers/" + id;
  const messages = [{ ...conversation.messages[0], body }];
  const legacy = { ...conversation, messages, offerId: null };
  assert.deepEqual(describeChat(legacy, "owner", [])?.listing, { kind: "offer", id });
  assert.equal(describeChat({ ...conversation, messages }, "owner", [])?.listing?.id, "shirt");
  messages[0].body += "\u2063Plain text";
  assert.equal(describeChat(legacy, "owner", [])?.listing, undefined);
});
