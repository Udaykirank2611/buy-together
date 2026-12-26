import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { groupQuestions, postingCategories } from "./groupQuestions.ts";

// Node's TypeScript loader requires an extension for Metro's relative imports.
const hook = registerHooks({
  resolve(name, context, next) {
    return next(name === "./groupQuestions" || name === "./gallery" ? name + ".ts" : name, context);
  },
});
const { adDetails, adPlace, newDraft, photoFields, photoPaths, stages, uploadedImage, validateStep } = await import("./adPayload.ts");

test("only admin vehicle drafts can keep their own public Storage paths", () => {
  const id = "2134093d-daeb-40ea-86b2-062a4e45c36a";
  const url = "https://demo.supabase.co/storage/v1/object/public/vehicle-images/" + id + "/" + id + ".jpeg";
  assert.deepEqual(photoPaths(photoFields([url]), id, true), [url]);
  assert.throws(() => photoPaths(photoFields([url]), id));
  assert.throws(() => photoPaths(photoFields([url]), "another", true));
});
hook.deregister();

const categories = ["Fashion", "Other"];
const product = { title: "  Jackets  ", description: "Windproof jackets", category: "Fashion" };
const offer = { ...newDraft("offer"), ...product, store: "The shop", original: "499", split: "249.50" };
const group = { ...newDraft("group"), ...product, budget: "1200", discount: "0" };
const place = { city: "  My city  ", area: "South gate, next to the park" };
const point = { lat: 17.412345, lng: 78.612345 };
const manual = { ...place, source: null, point: null };
const blank = { ...manual, area: "" };

test("only admins can post vehicle offers and groups, even from a saved draft", () => {
  const vehicles = ["Cars", "Bikes and Scooters", "Bikes"];
  const all = [...categories, ...vehicles];
  const customer = postingCategories(all, false);
  const admin = postingCategories(all, true);
  assert.deepEqual(customer, categories);
  assert.deepEqual(admin, all);
  for (const kind of ["offer", "group"] as const) {
    for (const category of vehicles) {
      const draft = { ...(kind === "offer" ? offer : group), category };
      assert.throws(() => validateStep(kind, 0, draft, customer, manual), /category/);
      assert.throws(() => adDetails(kind, draft, customer), /category/);
      assert.equal(adDetails(kind, draft, admin).category, category);
    }
  }
});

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
  assert.throws(() => validateStep("offer", 2, draft, categories, blank), /price/);
  const awaitingPin = { ...offer, store: "" };
  validateStep("offer", 2, awaitingPin, categories, blank);
  assert.throws(() => validateStep("offer", 3, awaitingPin, categories, manual), /store/);
  assert.throws(() => validateStep("offer", 4, awaitingPin, categories, manual), /store/);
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

test("photo drafts keep ordered uploads, support cover changes and never include the array in the ad RPC", () => {
  const owner = "11111111-1111-4111-a111-111111111111";
  const paths = Array.from({ length: 7 }, (_, i) => owner + "/22222222-2222-4222-b222-22222222222" + i + ".jpeg");
  const photos = paths.map(path => uploadedImage(path, owner));
  const reordered = photoFields([photos[1], photos[0], ...photos.slice(2, 6)]);
  assert.deepEqual(photoPaths(reordered, owner), [paths[1], paths[0], ...paths.slice(2, 6)]);
  assert.deepEqual(photoPaths(photoFields([]), owner), []);
  assert.deepEqual(photoPaths(photoFields([photos[0]]), owner), [paths[0]]);
  for (const kind of ["group", "offer"] as const) {
    const draft = { ...(kind === "offer" ? offer : group), ...reordered };
    const payload = adDetails(kind, draft, categories);
    assert.equal(payload.image, photos[1]);
    assert.ok(!("extraImages" in payload));
    for (const extraImages of [[photos[1]], ["blob:temp"], ["data:image/jpeg;base64,abc"], [photos[2] + "?token=private"], photos.slice(2).concat(photos[0])]) {
      assert.throws(() => adDetails(kind, { ...draft, extraImages }, categories), /image/);
    }
  }
  assert.throws(() => photoPaths(reordered, "another-user"), /image/);
  assert.throws(() => uploadedImage("file:///tmp/image.jpeg", owner), /incomplete/);
  const gallery = owner + "/ad6a11e6-2222-4222-b222-222222222222.jpeg";
  const cover = uploadedImage(gallery, owner, 6);
  assert.equal(cover, "/api/public/media/listing-images/" + gallery);
  assert.throws(() => uploadedImage(gallery, owner, 5), /incomplete/);
  assert.throws(() => uploadedImage(paths[0], owner, 6), /incomplete/);
  assert.throws(() => photoPaths(photoFields([cover]), owner), /image/);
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
