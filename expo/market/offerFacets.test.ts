import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyFilters, isOtherPoster, selectOffers, uniqueChoices, visibleJoinedOffer } from "./offerFacets.ts";

const items = [
  { category: "Fashion", store: " Shoe   Stop ", brand: "Asics" },
  { category: "Fitness", store: "SHOE STOP", brand: "Nike" },
  { category: "Fitness", store: "Other shop", brand: "Nike" },
  { category: "Groceries", store: "Mart", brand: "" },
];

test("shop and brand names are trimmed, case insensitive, unique, and never blank", () => {
  assert.deepEqual(uniqueChoices(items.map(item => item.store)), ["Mart", "Other shop", "Shoe Stop"]);
  assert.deepEqual(uniqueChoices(items.map(item => item.brand)), ["Asics", "Nike"]);
});

test("alternatives in one field combine with required choices in the others", () => {
  const choices = { category: ["Fitness", "Fashion"], store: ["shoe stop"], brand: [] };
  assert.deepEqual(selectOffers(items, choices), items.slice(0, 2));
  assert.deepEqual(selectOffers(items, { ...choices, brand: [" NIKE "] }), [items[1]]);
  assert.deepEqual(selectOffers(items, { ...choices, brand: ["Other"] }), []);
  assert.deepEqual(selectOffers(items, emptyFilters), items);
});

test("personal posts stay out of discovery while guests still see offers", () => {
  assert.equal(isOtherPoster("owner", "owner"), false);
  assert.equal(isOtherPoster("owner", "buyer"), true);
  assert.equal(isOtherPoster("owner"), true);
  assert.equal(isOtherPoster(null), true);
});

test("joined offers retain full and historical listings but never include a user's own or cancelled posts", () => {
  for (const status of ["Open", "Full", "Closed"]) assert.equal(visibleJoinedOffer(status, "owner", "buyer"), true);
  for (const status of ["Cancelled", "Rejected", "Processing"]) assert.equal(visibleJoinedOffer(status, "owner", "buyer"), false);
  assert.equal(visibleJoinedOffer("Open", "owner", "owner"), false);
});
