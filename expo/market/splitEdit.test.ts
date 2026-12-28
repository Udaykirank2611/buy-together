import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import type { OwnedSplit } from "./splitEdit.ts";

const hook = registerHooks({
  resolve(name, context, next) {
    return next(["./adPayload", "./groupQuestions", "./gallery"].includes(name) ? name + ".ts" : name, context);
  },
});
const { canEditSplit, splitDraft, splitEditPayload } = await import("./splitEdit.ts");
hook.deregister();

const offer: OwnedSplit = {
  id: "test", ownerId: "seller", title: "Jackets", brand: "Field", category: "Fashion",
  description: "Windproof jackets", store: "Store", city: "Hyderabad", area: "Miyapur", meetingArea: "East gate",
  lat: 17.496, lng: 78.357, offerType: "Bundle Offer", originalPrice: 500, totalPrice: 1000,
  quantity: 3, capacity: 2, minParticipants: 2, ownerPieces: 1, joined: 1, status: "Open",
  expiresAt: "2099-08-10T11:12:13+05:30", updatedAt: "2026-08-10T05:05:05.123456Z",
};
const categories = ["Fashion", "Other"];

test("owners can edit published open and full ads after expiry, but not deleted or unapproved ads", () => {
  assert.ok(canEditSplit(offer, true));
  assert.ok(canEditSplit({ ...offer, status: "Full" }, true));
  assert.ok(!canEditSplit(offer, false));
  assert.ok(canEditSplit({ ...offer, expiresAt: "2000-01-01" }, true));
  assert.ok(canEditSplit({ ...offer, status: "Full", expiresAt: "2000-01-01" }, true));
  assert.ok(!canEditSplit({ ...offer, expiresAt: "2000-01-01" }, false));
  assert.ok(!canEditSplit({ ...offer, deletedAt: offer.updatedAt }, true));
  for (const imageReview of ["processing", "rejected"]) {
    assert.ok(!canEditSplit({ ...offer, imageReview }, true));
  }
  assert.ok(!canEditSplit({ ...offer, completedAt: offer.updatedAt }, true));
  for (const status of ["Processing", "Rejected", "Closed", "Cancelled"]) {
    assert.ok(!canEditSplit({ ...offer, status }, true));
  }
});

test("renewing an expired offer requires a future expiry and preserves buyer reservations", () => {
  const expired = { ...offer, joined: 2, expiresAt: "2000-01-01T12:00:00Z" };
  const { draft, location } = splitDraft(expired);
  assert.throws(() => splitEditPayload(expired, draft, location, categories), /today or a later/);
  const renewal = splitEditPayload(expired, { ...draft, date: new Date(offer.expiresAt) }, location, categories);
  assert.ok(Date.parse(renewal.expiresAt) > Date.now());
  assert.equal(renewal.expectedUpdatedAt, expired.updatedAt);
  assert.equal(renewal.ownerPieces, expired.ownerPieces);
  assert.equal(renewal.capacity, expired.capacity);
});

test("an expiry earlier today can be renewed to the end of today", t => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date(2026, 8, 15, 12) });
  const expired = { ...offer, expiresAt: new Date(2026, 8, 15, 9).toISOString() };
  const { draft, location } = splitDraft(expired);
  const renewal = splitEditPayload(expired, draft, location, categories);
  assert.equal(renewal.expiresAt, new Date(2026, 8, 15, 23, 59, 59, 999).toISOString());
});

test("editing a title preserves legacy totals, photos, reservations, expiry and the public pin", () => {
  const { draft, location } = splitDraft(offer);
  assert.equal(draft.split, "333.33");
  assert.equal(draft.owner, "1");
  assert.throws(() => splitEditPayload(offer, draft, location, categories), /at least one detail/);
  const payload = splitEditPayload(offer, { ...draft, title: "Winter jackets " }, location, categories);
  const { ownerId, joined, status, updatedAt, ...expected } = offer;
  assert.deepEqual(payload, { ...expected, title: "Winter jackets", expectedUpdatedAt: updatedAt });
  assert.ok(!("image" in payload));
});

test("pieces are adjustable before buyers join and locked after reservations", () => {
  const { draft, location } = splitDraft(offer);
  const resized = { ...draft, quantity: "4", owner: "2", split: "199.99" };
  const payload = splitEditPayload(offer, resized, location, categories);
  assert.equal(payload.capacity, 4);
  assert.equal(payload.totalPrice, 799.96);
  assert.equal(payload.ownerPieces, 2);
  const reserved = { ...offer, joined: 2 };
  for (const change of [{ quantity: "4" }, { owner: "2" }]) {
    assert.throws(() => splitEditPayload(reserved, { ...draft, ...change }, location, categories), /reservations/);
  }
  const manual = { ...location, point: null, source: null };
  const moved = splitEditPayload(reserved, { ...draft, meetingArea: "North gate" }, manual, categories);
  assert.equal(moved.meetingArea, "North gate");
  assert.equal(moved.lat, null);
  assert.equal(moved.lng, null);
});

test("shared posting rules reject invalid edits and disallowed vehicle categories", () => {
  const { draft, location } = splitDraft(offer);
  for (const change of [{ title: "" }, { split: "501" }, { category: "Cars" }, { category: "Bikes and Scooters" }, { date: new Date(0) }]) {
    assert.throws(() => splitEditPayload(offer, { ...draft, ...change }, location, categories));
  }
});
