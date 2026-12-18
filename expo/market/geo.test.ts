import assert from "node:assert/strict";
import { test } from "node:test";
import { areaCentre, cityName, distanceKm, distanceLabel, isPublicCentre, listingArea, point } from "./geo.ts";

const hyderabad = areaCentre("Hyderabad")!;
const kondapur = areaCentre("Hyderabad", "Kondapur")!;
const gps = { lat: 17.439965, lng: 78.350137 };
const exact = { approximate: false, manual: false, toCentre: false };

test("incomplete coordinates and placeholder pins are not used as destinations", () => {
  for (const [lat, lng] of [[null, 78], [17, null], [0, 0], [NaN, 78], [91, 42], [10, -181]]) {
    assert.equal(point(lat, lng), null);
  }
  assert.deepEqual(point(17, 78), { lat: 17, lng: 78 });
});

test("public areas and city names resolve without a map connection", () => {
  assert.equal(cityName("  bangalore "), "Bengaluru");
  assert.equal(cityName("HYDERABAD"), "Hyderabad");
  assert.equal(listingArea("Hyderabad", "Hyderabad centre", "Kondapur"), "Kondapur");
  assert.equal(listingArea("Delhi", "", "Discuss in chat"), "");
  assert.equal(areaCentre("Hyderabad", " kondapur "), kondapur);
  assert.equal(areaCentre("Hyderabad", "Unmapped"), hyderabad);
  assert.equal(areaCentre("Unknown"), undefined);
  assert.equal(isPublicCentre("Hyderabad", kondapur), true);
  assert.equal(isPublicCentre("Hyderabad", gps), false);
});

test("distances are great-circle kilometres and estimates identify the reference point", () => {
  assert.ok(Math.abs(distanceKm({ lat: 0, lng: 1 }, { lat: 0, lng: 2 }) - 111.195) < 0.001);
  assert.equal(distanceLabel(gps, { lat: 17.4524, lng: 78.3781 }, exact), "3.3 km");
  assert.equal(distanceLabel(gps, kondapur, { ...exact, approximate: true }), "≈ 2.5 km");
  assert.equal(distanceLabel(gps, hyderabad, { ...exact, toCentre: true }), "≈ 16 km to city centre");
  assert.equal(distanceLabel(hyderabad, kondapur, { ...exact, manual: true }), "≈ 16 km from city centre");
  assert.equal(distanceLabel(hyderabad, hyderabad, { ...exact, manual: true, toCentre: true }), null);
});
