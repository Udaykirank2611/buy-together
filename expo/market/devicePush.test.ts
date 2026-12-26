import assert from "node:assert/strict";
import { test } from "node:test";
import { pushNoticeId, pushProject, registrationQueue } from "./devicePush.ts";

const valid = "328d87b8-c0e9-47b5-8a4d-a898cb903bc3";

test("phone alerts require a real Expo project identifier and leave previews alone", () => {
  assert.equal(pushProject(null, undefined, "app.dealationship.p5s7rb"), undefined);
  assert.equal(pushProject("p682488976b4f47d28d6e663168f820f7", valid), valid);
  assert.equal(pushProject(valid, "da81234c-4478-4f8f-b18b-44e04d213276"), valid);
});

test("opening a push extracts just the notice ID, never a supplied URL or account", () => {
  assert.equal(pushNoticeId({ noticeId: valid, link: "https://example.org", userId: "other" }), valid);
  for (const input of [undefined, null, "id", {}, { link: "/notifications" }, { noticeId: 12 },
    { noticeId: valid + "/admin" }, { noticeId: ["id"] }]) {
    assert.equal(pushNoticeId(input), undefined);
  }
});

test("coalesces concurrent resume events and preserves the latest rotated token", async () => {
  const calls: (string | undefined)[] = [];
  const queue = registrationQueue<string>(async token => { calls.push(token); }, () => assert.fail());
  const task = queue.sync();
  void queue.sync();
  void queue.sync("old");
  void queue.sync("new");
  await task;
  assert.deepEqual(calls, [undefined, "new"]);
});

test("a failed connection can retry, and signing out discards queued rotations", async () => {
  let count = 0;
  let failures = 0;
  const queue = registrationQueue<string>(async () => {
    if (++count === 1) throw new Error("offline");
  }, () => failures++);
  await queue.sync();
  assert.equal(failures, 1);
  const task = queue.sync();
  void queue.sync("rotated");
  queue.stop();
  await task;
  await queue.sync();
  assert.equal(count, 2);
});
