import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { groupQuestions } from "./groupQuestions.ts";

// Node's TypeScript loader requires an extension for Metro's relative imports.
const hook = registerHooks({
  resolve(name, context, next) {
    return next(name === "./groupQuestions" ? "./groupQuestions.ts" : name, context);
  },
});
const { adDetails, adPlace, newDraft, stages, validateStep } = await import("./adPayload.ts");
hook.deregister();

const categories = ["Fashion", "Other"];
const product = { title: "  Jackets  ", description: "Windproof jackets", category: "Fashion" };
const offer = { ...newDraft("offer"), ...product, store: "The shop", original: "499", split: "249.50" };
const group = { ...newDraft("group"), ...product, budget: "1200", discount: "0" };
const place = { city: "  My city  ", area: "South gate, next to the park" };
const point = { lat: 17.412345, lng: 78.612345 };
const manual = { ...place, source: null, point: null };
const blank = { ...manual, area: "" };

test("manual ads keep any neighbourhood and never include an unconfirmed point", () => {
  const expected = { ...place, city: "My city", lat: null, lng: null };
  assert.deepEqual(adPlace(manual), expected);
  assert.deepEqual(adPlace({ ...manual, point }), expected);
  assert.throws(() => adPlace({ ...manual, area: "  " }), /place or neighbourhood/);
  assert.throws(() => adPlace({ ...manual, city: "" }), /city/);
  assert.throws(() => adPlace({ ...manual, area: "a".repeat(101) }), /locality/);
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
  assert.equal(details.capacity, 2);
  assert.equal(details.targetDiscount, 0);
  assert.ok(details.windowDays! > 0);
  assert.ok(!("store" in details));
  for (const change of [
    { category: "Cars" }, { category: "Bikes and Scooters" }, { budget: "-1" }, { budget: "0.25" },
    { discount: "1200.01" }, { buyers: "1001" }, { buyers: "1" },
    { radius: "100" }, { flexible: "yes" }, { date: new Date(0) },
  ]) assert.throws(() => adDetails("group", { ...group, ...change }, categories));
});

test("split-offer steps accept unfinished later fields and revalidate before publishing", () => {
  assert.deepEqual(stages("offer"), ["Category", "Product", "Offer terms", "Location", "Review"]);
  const draft = newDraft("offer");
  assert.throws(() => validateStep("offer", 0, draft, categories, blank), /category/);
  draft.category = "Fashion";
  validateStep("offer", 0, draft, categories, blank);
  draft.title = "Hoodie";
  assert.throws(() => validateStep("offer", 1, draft, categories, blank), /describe/i);
  draft.description = "Two large hoodies";
  validateStep("offer", 1, draft, categories, blank);
  assert.throws(() => validateStep("offer", 2, draft, categories, blank), /store/);
  validateStep("offer", 2, offer, categories, blank);
  assert.throws(() => validateStep("offer", 3, offer, categories, blank), /neighbourhood/);
  validateStep("offer", 3, offer, categories, manual);
  validateStep("offer", 4, offer, categories, manual);
  assert.throws(() => validateStep("offer", 4, { ...offer, split: "0" }, categories, manual), /split price/);
});

test("group buyers enter preferences and description on separate steps after location", () => {
  assert.deepEqual(stages("group"), ["Category", "Product", "Location", "Buying preferences", "Description", "Review"]);
  const draft = { ...group, discount: "", description: "" };
  validateStep("group", 1, draft, categories, blank);
  validateStep("group", 2, draft, categories, manual);
  assert.throws(() => validateStep("group", 3, draft, categories, manual), /discount/);
  draft.discount = "75";
  validateStep("group", 3, draft, categories, manual);
  assert.throws(() => validateStep("group", 4, draft, categories, manual), /describe/i);
  validateStep("group", 4, group, categories, manual);
  validateStep("group", 5, group, categories, manual);
  assert.throws(() => validateStep("group", 5, group, categories, blank), /neighbourhood/);
});

test("photos in both listing types must be uploaded media references", () => {
  const path = "/api/public/media/listing-images/11111111-1111-4111-a111-111111111111/22222222-2222-4222-b222-222222222222";
  for (const kind of ["offer", "group"] as const) {
    const draft = kind === "offer" ? offer : group;
    assert.equal(adDetails(kind, draft, categories).image, "");
    for (const extension of ["jpeg", "png", "webp"]) {
      const image = path + "." + extension;
      assert.equal(adDetails(kind, { ...draft, image }, categories).image, image);
    }
    for (const image of ["file:///tmp/photo.jpg", "https://example.com/img.png", "data:image/png;base64,abc", path + ".svg", path + ".png?token=123"]) {
      assert.throws(() => validateStep(kind, 1, { ...draft, image }, categories, manual), /image/);
    }
  }
});

test("listing payloads include the appropriate fields for the selected category", () => {
  const split = adDetails("offer", { ...offer, brand: "  Outdoor  ", meetingArea: "  Park gate  " }, categories);
  assert.equal(split.brand, "Outdoor");
  assert.equal(split.meetingArea, "Park gate");
  assert.equal(split.offerType, "Buy 1 Get 1");
  assert.equal("radius" in split, false);
  assert.equal(groupQuestions("Fashion").variantLabel, "Sizes needed");
  assert.equal(groupQuestions("Groceries").variantLabel, "Pack size");
  const clothing = adDetails("group", {
    ...group, variant: " S, M ", spec: " Linen ", color: " Blue ", flexible: "Strict", radius: "25", condition: "Used",
  }, categories);
  assert.equal(clothing.variant, "S, M");
  assert.equal(clothing.spec, "Linen");
  assert.equal(clothing.color, "Blue");
  assert.equal(clothing.flexible, false);
  assert.equal(clothing.radius, 25);
  assert.equal(clothing.condition, "New");
  assert.equal(clothing.fuel, "");
  assert.equal(clothing.transmission, "");
  const car = adDetails("group", { ...group, category: "Cars", condition: "Used" }, ["Cars"]);
  assert.equal(car.condition, "Used");
  assert.equal(car.transmission, "Automatic");
  const bike = adDetails("group", { ...group, category: "Bikes and Scooters" }, ["Bikes and Scooters"]);
  assert.equal(bike.fuel, "Petrol");
  assert.equal(bike.transmission, "");
});
