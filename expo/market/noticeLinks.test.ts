import assert from "node:assert/strict";
import { test } from "node:test";
import { noticeBody, notificationTarget, updatedReadState, type Notice } from "./noticeLinks.ts";

const id = "0298396b-9ead-4012-aad4-a3aaefba14b4";
const note: Notice = {
  id, title: "Split offer updated", body: "Price changed", link: "/dashboard/offers/" + id,
  createdAt: "2026-09-14T15:00:00Z", read: false,
};

test("notification links open the right mobile screen with approved parameters only", () => {
  assert.deepEqual(notificationTarget(note.link + "?history=1#other"), {
    pathname: "/listing", params: { kind: "offer", id },
  });
  assert.deepEqual(notificationTarget("/dashboard/groups/" + id), {
    pathname: "/listing", params: { kind: "group", id },
  });
  assert.deepEqual(notificationTarget("/dashboard/my-offers?offer=" + id), {
    pathname: "/listing", params: { kind: "offer", id, history: "1" },
  });
  assert.deepEqual(notificationTarget("/dashboard/messages?tab=messages&conversation=" + id), {
    pathname: "/chat", params: { id },
  });
  assert.deepEqual(notificationTarget("/dashboard/my-groups"), { pathname: "/", params: { tab: "Account" } });
});

test("unknown, malformed and external notification links stay in the inbox", () => {
  for (const link of [undefined, null, "", "/dashboard/rooms/" + id, "https://example.net" + note.link,
    "/dashboard/messages?conversation=" + id + "%2Fevil", "/dashboard/offers/foo", note.link + "/../account",
    "/dashboard/messages", "/dashboard/notifications"]) {
    assert.equal(notificationTarget(link), undefined);
  }
});

test("read receipts are idempotent and account for unread rows beyond the current page", () => {
  const original = [note, { ...note, id: "older" }];
  const first = updatedReadState(original, 7, id);
  assert.equal(first.unread, 6);
  assert.equal(first.rows[0].read, true);
  assert.equal(first.rows[1].read, false);
  assert.equal(note.read, false);
  assert.deepEqual(updatedReadState(first.rows, first.unread, id), first);
  assert.deepEqual(updatedReadState(first.rows, first.unread, "absent"), first);
  const all = updatedReadState(first.rows, first.unread);
  assert.equal(all.unread, 0);
  assert.ok(all.rows.every(row => row.read));
});

test("chat notices never preview private message content or legacy linkage", () => {
  assert.equal(noticeBody(note), note.body);
  assert.equal(noticeBody({ ...note, title: "New message", body: "private text\\n" + note.link }),
    "Open this chat to read the message.");
});
