import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test, type TestContext } from "node:test";

// Metro resolves extensionless imports. Node's built-in TypeScript loader needs the extension.
const hook = registerHooks({
  resolve(name, context, next) {
    return next(name === "./geo" ? "./geo.ts" : name, context);
  },
});
const { searchPlaces, reversePlace } = await import("./places.ts");
hook.deregister();

const signal = new AbortController().signal;
const pin = { lat: 17.385, lng: 78.4867 };

function feature(properties: Record<string, string>, coordinates = [78.3731, 17.4588]) {
  return { properties: { countrycode: "IN", state: "Telangana", ...properties }, geometry: { coordinates } };
}

function mockPhoton(t: TestContext, features: unknown[], status = 200) {
  const requests: URL[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    requests.push(new URL(url));
    assert.equal(options.signal, signal);
    return Response.json({ features }, { status });
  });
  return requests;
}

test("city autocomplete allows new cities, normalises aliases and skips duplicates or invalid results", async t => {
  const city = { type: "city", name: "Bangalore", state: "Karnataka" };
  const requests = mockPhoton(t, [
    feature(city), feature({ ...city, name: "Bengaluru" }), feature({ type: "city", name: "Warangal" }),
    feature({ ...city, countrycode: "US" }), feature({ ...city, name: "Bad" }, [87, 140]), null,
  ]);
  const results = await searchPlaces("  Ba  ", "", signal);
  assert.deepEqual(results.map(place => place.description), ["Bengaluru, Karnataka", "Warangal, Telangana"]);
  assert.equal(results[0].area, "");
  assert.equal(requests.length, 1);
  assert.equal(requests[0].searchParams.get("q"), "Ba");
  assert.equal(requests[0].searchParams.get("layer"), "city");
  assert.equal(requests[0].searchParams.get("countrycode"), "IN");
  assert.equal(requests[0].searchParams.has("lat"), false);
});

test("area lookup biases by city centre while preserving the result's own city", async t => {
  const requests = mockPhoton(t, [
    feature({ type: "locality", name: "Kondapur", district: "Ward 107 Madhapur" }),
    feature({ type: "district", name: "Kondapur", city: "Narsapur" }),
  ]);
  const results = await searchPlaces("Kondapur", "HYDERABAD", signal);
  assert.deepEqual(results[0], {
    city: "Hyderabad", area: "Kondapur", description: "Kondapur, Hyderabad, Telangana",
    point: { lat: 17.4588, lng: 78.3731 },
  });
  assert.equal(results[1].city, "Narsapur");
  assert.equal(requests[0].searchParams.get("lat"), String(pin.lat));
  assert.equal(requests[0].searchParams.get("lon"), String(pin.lng));
});

test("cities without a built-in centre bias by name only", async t => {
  const requests = mockPhoton(t, [feature({ type: "street", name: "Station Road" })]);
  const [result] = await searchPlaces("Station Road", "Warangal & Hanamkonda", signal);
  assert.equal(result.city, "Warangal & Hanamkonda");
  assert.equal(requests[0].searchParams.get("q"), "Station Road Warangal & Hanamkonda");
  assert.equal(requests[0].searchParams.has("lat"), false);
});

test("explicit area lookup with an empty city searches nationwide", async t => {
  const requests = mockPhoton(t, [feature({ type: "locality", name: "Kondapur", city: "Hyderabad" })]);
  const [result] = await searchPlaces("Kondapur", "", signal, "area");
  assert.equal(result.description, "Kondapur, Hyderabad, Telangana");
  assert.ok(requests[0].searchParams.getAll("layer").includes("locality"));
  assert.equal(requests[0].searchParams.has("lat"), false);
});

test("reverse lookup keeps the pin, discarding residential details even when the city is missing", async t => {
  const requests = mockPhoton(t, [feature({
    type: "house", name: "Private residence", housenumber: "12", street: "Private Lane",
    locality: "Sultan Bazar", district: "Ward 78 Gunfoundry", county: "Local mandal",
  }, [78.487, 17.3851])]);
  assert.deepEqual(await reversePlace(pin, signal), {
    city: "Hyderabad", area: "Sultan Bazar", description: "Sultan Bazar, Hyderabad, Telangana", point: pin,
  });
  assert.ok(requests[0].pathname.endsWith("/reverse"));
});

test("reverse lookup falls back to district outside known cities and never returns a house name", async t => {
  const position = { lat: 17.98, lng: 79.59 };
  mockPhoton(t, [feature({ type: "house", name: "Home", district: "Warangal" }, [79.59, 17.98])]);
  assert.deepEqual(await reversePlace(position, signal), {
    city: "Warangal", area: "", description: "Warangal, Telangana", point: position,
  });
});

test("short, aborted and invalid lookups skip the network and service errors propagate", async t => {
  const requests = mockPhoton(t, [], 429);
  assert.deepEqual(await searchPlaces(" H ", "", signal), []);
  assert.deepEqual(await searchPlaces("Pune", "", AbortSignal.abort()), []);
  assert.equal(await reversePlace({ lat: 0, lng: 0 }, signal), null);
  assert.equal(requests.length, 0);
  await assert.rejects(searchPlaces("Pune", "", signal), /unavailable/);
  assert.equal(requests.length, 1);
});

test("a nearby mapped shop fills its name and neighbourhood without moving the public pin", async t => {
  mockPhoton(t, [
    feature({ type: "house", name: "Private home", locality: "Bazar" }, [78.48672, 17.385]),
    feature({ type: "house", name: "City Boutique", osm_key: "shop", osm_value: "clothes", locality: "Bazar" }, [78.4868, 17.385]),
  ]);
  const result = await reversePlace(pin, signal);
  assert.equal(result?.store, "City Boutique");
  assert.equal(result?.area, "Bazar");
  assert.deepEqual(result?.point, pin);
  assert.ok(!JSON.stringify(result).includes("Private home"));
});

test("ambiguous shops are offered for selection, never guessed or filled from distant places", async t => {
  const business = { type: "house", osm_key: "shop", osm_value: "clothes", locality: "Sultan Bazar" };
  mockPhoton(t, [
    feature({ ...business, name: "Far Away" }, [78.4907, 17.385]),
    feature({ ...business, name: "Nearby" }, [78.4874, 17.385]),
    feature({ ...business, name: "One" }, [78.48675, 17.385]),
    feature({ ...business, name: "Two" }, [78.48678, 17.385]),
  ]);
  const result = await reversePlace(pin, signal);
  assert.equal(result?.store, undefined);
  assert.deepEqual(result?.nearby?.map(shop => shop.store), ["One", "Two", "Nearby"]);
});

test("shop search includes mapped retail venues in the house layer but never private residences", async t => {
  const requests = mockPhoton(t, [
    feature({ type: "house", osm_key: "building", name: "Private home", locality: "Kondapur" }),
    feature({ type: "house", osm_key: "shop", osm_value: "clothes", name: "Urban Denim", locality: "Kondapur" }),
  ]);
  const places = await searchPlaces("Urban", "Hyderabad", signal, "area");
  assert.ok(requests[0].searchParams.getAll("layer").includes("house"));
  assert.equal(places.length, 1);
  assert.equal(places[0].store, "Urban Denim");
  assert.equal(places[0].area, "Kondapur");
});

test("a map outage can use the phone geocoder for labels without exposing a house number", async t => {
  mockPhoton(t, [], 503);
  const result = await reversePlace(pin, signal, async () => ({
    city: "Hyderabad", district: "Sultan Bazar", isoCountryCode: "IN", streetNumber: "22", name: "Residence",
  }));
  assert.deepEqual(result, { area: "Sultan Bazar", city: "Hyderabad", description: "Sultan Bazar, Hyderabad", point: pin });
  assert.equal(await reversePlace(pin, signal), null);
});
