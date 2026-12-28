import { test } from "node:test";
import assert from "node:assert/strict";
import type { SplitHistory } from "./splitData.ts";
import { canRemoveBuyer, needsRating, sharePrice, splitList, splitStatus } from "./splitDisplay.ts";

const split: SplitHistory = {
  id: "a", title: "Sharing groceries", city: "Hyderabad", store: "Market", image: "",
  createdAt: "2026-06-21T00:00Z", expiresAt: "2026-07-01T00:00Z", status: "Closed",
  role: "posted", pieces: 2, quantity: 3, totalPrice: 600, completedAt: null, canComplete: false,
  partners: [{ id: "buyer", name: "Buyer", avatar: "", stars: null }],
};
const complete = { ...split, id: "b", role: "joined" as const, completedAt: "2026-06-29T00:00Z" };

test("posted and joined splits allow ratings independently of completion", () => {
  const original = [split, complete];
  assert.deepEqual(splitList(original).map((s) => s.id), ["b", "a"]);
  assert.deepEqual(original.map((s) => s.id), ["a", "b"]);
  assert.deepEqual(splitList(original, "posted"), [split]);
  assert.deepEqual(splitList(original, "joined"), [complete]);
  assert.deepEqual(splitList(original, "completed"), [complete]);
  assert.deepEqual(splitList(original, "rate"), [complete, split]);
  assert.equal(needsRating(split), true);
  assert.equal(splitStatus(split), "Closed");
  assert.equal(splitStatus(complete), "Completed");
  assert.equal(sharePrice(split), 400);
});

test("leaving keeps seller ratings available without claiming a later completion", () => {
  const left = { ...complete, pieces: 0, left: true };
  assert.equal(splitStatus(left), "Left");
  assert.deepEqual(splitList([left], "joined"), [left]);
  assert.deepEqual(splitList([left], "completed"), []);
  assert.deepEqual(splitList([left], "rate"), [left]);
  assert.equal(needsRating({ ...left, partners: [{ ...left.partners[0], stars: 3 }] }), false);
});

test("an owner can remove current buyers only, and still rate past buyers", () => {
  const current = { ...split.partners[0], left: false, pieces: 2 };
  const past = { ...current, id: "past", left: true };
  const active = { ...split, status: "Full", partners: [current, past] };
  assert.equal(canRemoveBuyer(active, current), true);
  assert.equal(canRemoveBuyer(active, past), false);
  assert.equal(canRemoveBuyer(active, { ...current, id: "unrelated" }), false);
  assert.equal(canRemoveBuyer({ ...active, role: "joined" }, current), false);
  assert.equal(canRemoveBuyer({ ...active, completedAt: complete.completedAt }, current), false);
  assert.equal(needsRating({ ...active, partners: [past] }), true);
});

test("a completed split stays pending until every other party is rated", () => {
  const rated = { id: "first", name: "First buyer", avatar: "", stars: 5 };
  const offer = { ...split, completedAt: complete.completedAt };
  assert.equal(needsRating({ ...offer, partners: [rated, ...offer.partners] }), true);
  assert.equal(needsRating({ ...offer, partners: [rated] }), false);
  assert.deepEqual(splitList([{ ...offer, partners: [rated] }], "rate"), []);
  assert.equal(needsRating({ ...offer, partners: [] }), false);
});

test("full offers and expired reservations cannot be mistaken for completed deals", () => {
  const expired = { ...split, status: "Open", expiresAt: "2000-01-01T00:00Z" };
  const full = { ...split, status: "Full", expiresAt: "2099-01-01T00:00Z" };
  assert.equal(splitStatus(expired), "Expired");
  assert.equal(splitStatus(full), "Full");
  assert.deepEqual(splitList([expired, full], "completed"), []);
});
