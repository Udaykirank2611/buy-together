import assert from "node:assert/strict";
import { test } from "node:test";
import { applyPin, type AdLocation } from "./adPin.ts";

const address: AdLocation = { city: "Pune", area: "", point: null, source: null, suggested: { city: "Pune" } };
const draft = { store: "", meetingArea: "" };
const venue = {
  city: "Hyderabad", area: "Madhapur", store: "Central Mall", description: "Central Mall, Madhapur, Hyderabad",
  point: { lat: 17.442, lng: 78.384 },
};

test("an explicit pin replaces the default city and fills the shop, neighbourhood and meeting area", () => {
  const result = applyPin(address, draft, venue, "pin");
  assert.equal(result.location.city, "Hyderabad");
  assert.equal(result.location.area, "Madhapur");
  assert.deepEqual(result.location.point, venue.point);
  assert.equal(result.store, "Central Mall");
  assert.equal(result.meetingArea, "Central Mall");
  const moved = applyPin(result.location, result, { ...venue, area: "Kondapur", store: undefined }, "pin");
  assert.equal(moved.location.area, "Kondapur");
  assert.equal(moved.store, "");
  assert.equal(moved.meetingArea, "Kondapur");
});

test("a new selection leaves manual labels alone unless explicitly replaced", () => {
  const custom = { ...address, area: "South gate" };
  const previous = { store: "My outlet", meetingArea: "At the entrance near gate 3" };
  const pin = applyPin(custom, previous, venue, "pin");
  assert.equal(pin.store, previous.store);
  assert.equal(pin.meetingArea, previous.meetingArea);
  assert.equal(pin.location.area, custom.area);
  const restored = JSON.parse(JSON.stringify(pin));
  const update = applyPin(restored.location, previous, venue, "pin", true);
  assert.equal(update.store, "Central Mall");
  assert.equal(update.location.area, "Madhapur");
  const searched = applyPin(custom, previous, venue, "place");
  assert.equal(searched.location.area, "Madhapur");
  assert.equal(searched.store, previous.store);
});
