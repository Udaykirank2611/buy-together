import assert from "node:assert/strict";
import { test } from "node:test";
import { adDetails, adPlace, newDraft } from "./adPayload.ts";

const categories = ["Fashion", "Other"];
const product = { title: "  Jackets  ", description: "Windproof jackets", category: "Fashion" };
const offer = { ...newDraft("offer"), ...product, store: "The shop", original: "499", split: "249.50" };
const group = { ...newDraft("group"), ...product, budget: "1200" };
const place = { city: "  My city  ", area: "South gate, next to the park" };
const point = { lat: 17.412345, lng: 78.612345 };

test("manual ads keep any neighbourhood and never include an unconfirmed point", () => {
  const manual = { ...place, source: null, point: null };
  const expected = { ...place, city: "My city", lat: null, lng: null };
  assert.deepEqual(adPlace(manual), expected);
  assert.deepEqual(adPlace({ ...manual, point }), expected);
  assert.throws(() => adPlace({ ...manual, area: "  " }), /place or neighbourhood/);
  assert.throws(() => adPlace({ ...manual, city: "" }), /city/);
});

test("both map pins and explicitly selected search results keep the chosen coordinates", () => {
  for (const source of ["pin", "place"] as const) {
    assert.deepEqual(adPlace({ ...place, source, point }), { ...place, city: "My city", ...point });
    assert.throws(() => adPlace({ ...place, source, point: { lat: NaN, lng: 78 } }), /choose/i);
  }
});

test("split offers preserve rupees and buyer quantities and reject invalid terms", () => {
  const details = adDetails("offer", offer, categories);
  assert.equal(details.title, "Jackets");
  assert.equal(details.pricePerPiece, 249.5);
  assert.equal(details.totalPrice, 499);
  assert.equal(details.ownerPieces, 1);
  assert.equal(details.capacity, 2);
  assert.ok(Date.parse(details.expiresAt!) > Date.now());
  for (const change of [
    { store: "" }, { original: "0" }, { split: "500" }, { split: "0.123" },
    { owner: "0" }, { owner: "2" }, { quantity: "2.5" }, { date: new Date(0) },
  ]) assert.throws(() => adDetails("offer", { ...offer, ...change }, categories));
});

test("group buys require an allowed category and valid budget, discount and buyer count", () => {
  const details = adDetails("group", group, categories);
  assert.equal(details.budget, 1200);
  assert.equal(details.capacity, 5);
  assert.equal(details.targetDiscount, 0);
  assert.ok(details.windowDays! > 0);
  assert.ok(!("store" in details));
  for (const change of [
    { category: "Cars" }, { category: "Bikes and Scooters" }, { budget: "-1" },
    { discount: "1200.01" }, { buyers: "1001" }, { buyers: "1" },
  ]) assert.throws(() => adDetails("group", { ...group, ...change }, categories));
});
