import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addSummaryRow, after, constraints, containsText, memberIds, mergeListings, missingIds, nextCursor,
  pageSize, summaryColumns, type Summary,
} from "./discovery.ts";
import { selectOffers, uniqueChoices } from "./offerFacets.ts";
import { cityName } from "./geo.ts";

test("discovery continues beyond the old 200-result boundary without losing timestamp ties", () => {
  const createdAt = "2026-07-04T08:00:00.123456+00:00";
  const rows = Array.from({ length: 216 }, (_, i) => ({ createdAt, id: String(i).padStart(3, "0") }));
  const cursor = nextCursor(rows.slice(0, pageSize))!;
  assert.equal(cursor.id, "039");
  assert.equal(after(cursor), `createdAt.lt.${createdAt},and(createdAt.eq.${createdAt},id.gt.039)`);
  assert.equal(nextCursor(rows.slice(200)), undefined);
  assert.equal(nextCursor(rows.slice(160, 200))?.id, "199");
});

test("search retains aliases and only safe tokens enter PostgREST expressions", () => {
  const clauses = constraints("offer", {
    city: "Bengaluru", query: "shoe),id.gt.10", filters: { store: ["ABC Shop", "Two"], category: [], brand: ["品牌"] },
  });
  assert.equal(clauses[0], "city.ilike.*Bengaluru*,city.ilike.*Bangalore*");
  assert.ok(clauses[1].includes("store.ilike.*shoe*"));
  assert.ok(!clauses[1].includes("id.gt"));
  assert.equal(clauses[2], "store.ilike.*Shop*,store.ilike.*Two*");
  assert.equal(clauses.length, 3);
  assert.deepEqual(constraints("group", { city: "", query: "%_()***" }), []);
  assert.ok(constraints("group", { city: "", query: "sport" })[0].includes("variant.ilike.*sport*"));
});

test("a saved or joined listing returned by multiple pages is present once, in order", () => {
  const older = { id: "A", type: "offer", createdAt: "2025-01-01", title: "first" };
  const group = { ...older, type: "group" };
  const newer = { ...older, id: "B", createdAt: "2026-01-01" };
  const revised = { ...older, title: "updated" };
  const merged = mergeListings([older, group], [newer, revised]);
  assert.deepEqual(merged, [newer, revised, group]);
  assert.equal(older.title, "first");
});

test("membership IDs use a stable cursor across multiple result limits", async () => {
  const seen: (string | undefined)[] = [];
  const ids = await memberIds(async cursor => {
    seen.push(cursor);
    return ["a", "b", "c", "d", "e"].filter(id => !cursor || id > cursor).slice(0, 2);
  }, 2);
  assert.deepEqual(ids, ["a", "b", "c", "d", "e"]);
  assert.deepEqual(seen, [undefined, "b", "d"]);
  await assert.rejects(memberIds(async () => ["a"], 1), /Invalid member cursor/);
});

test("totals, shop and brand choices include later pages but omit own ads and full offers", () => {
  const result: Summary = { count: 0, offers: [] };
  const row = { id: "example", joined: 1, capacity: 2, category: "Food", quantity: 3, claimedPieces: 1, brand: "AB", store: "Central" };
  for (let i = 0; i < 430; i++) {
    addSummaryRow(result, "offer", { ...row, id: String(i), store: i < 250 ? "Central" : "Nearby" }, "me");
  }
  addSummaryRow(result, "offer", { ...row, ownerId: "me" }, "me");
  addSummaryRow(result, "offer", { ...row, claimedPieces: 3 }, "me");
  addSummaryRow(result, "offer", { ...row, joined: 2 }, "me");
  assert.equal(result.count, 430);
  assert.deepEqual(uniqueChoices(result.offers.map(offer => offer.store)), ["Central", "Nearby"]);
  assert.equal(selectOffers(result.offers, { category: [], store: ["nearby"], brand: ["aB"] }).length, 180);
  addSummaryRow(result, "group", { ...row, ownerId: "me" }, "me");
  assert.equal(result.count, 431);
  assert.equal(result.offers.length, 430);
});

test("city, locality, cross-field searches and vehicle variants use matching projected columns", () => {
  const row = { title: "Bundle", city: "Bangalore", area: "Whitefield", category: "Food", store: "Park", variant: "Sport" };
  assert.equal(cityName(row.city), "Bengaluru");
  assert.ok(containsText("offer", row, "whitefield food"));
  assert.ok(containsText("offer", row, "park"));
  assert.ok(!containsText("group", row, "park"));
  assert.ok(containsText("group", row, "sport"));
  const fields = summaryColumns("group", { city: "Bengaluru", query: "sport" });
  assert.ok(fields.includes("area") && fields.includes("city") && fields.includes("variant"));
  for (const kind of ["offer", "group"] as const) {
    const names = summaryColumns(kind, { city: "", query: "" });
    assert.doesNotMatch(names, /title|image|description|gallery|lat|lng/);
  }
});

test("separate historical and saved lookups keep older ads regardless of current city or page", () => {
  const keys = ["offer:new", "group:saved", "offer:saved", "offer:joined", "offer:saved"];
  const history = [{ id: "mine" }, { id: "joined" }];
  assert.deepEqual(missingIds("offer", [{ id: "new" }], keys, history), ["mine", "joined", "saved"]);
  assert.deepEqual(missingIds("group", [], keys), ["saved"]);
  assert.deepEqual(missingIds("group", [{ id: "saved" }], keys), []);
});

test("a newly saved card outside a refresh survives while newer page details take precedence", () => {
  const saved = { type: "offer", id: "saved", createdAt: "2025-01-01", status: "Open" };
  const first = { ...saved, id: "recent", createdAt: "2026-01-01" };
  assert.deepEqual(mergeListings([saved], [first]), [first, saved]);
  const updated = { ...saved, status: "Closed" };
  assert.deepEqual(mergeListings([saved], [first, updated]), [first, updated]);
});
