import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { nearbyCity } from "./geo.ts";

const hook = registerHooks({
  resolve(name, context, next) {
    return next(name === "./geo" ? "./geo.ts" : name, context);
  },
});
const { deviceLocation } = await import("./deviceLocation.ts");
hook.deregister();

const position = { lat: 17.44, lng: 78.35 };
const reading = (age = 0, accuracy = 30) => ({
  coords: { latitude: position.lat, longitude: position.lng, accuracy },
  timestamp: Date.now() - age,
});
const permission = { granted: true, canAskAgain: true, status: "granted" };

function phone(changes: Record<string, unknown> = {}) {
  return {
    Accuracy: { Balanced: 3, High: 4 },
    getForegroundPermissionsAsync: async () => permission,
    requestForegroundPermissionsAsync: async () => permission,
    hasServicesEnabledAsync: async () => true,
    getCurrentPositionAsync: async () => reading(),
    getLastKnownPositionAsync: async () => null,
    ...changes,
  } as unknown as Parameters<typeof deviceLocation>[0];
}

test("fresh, high accuracy position on Android, with the system settings prompt only after a tap", async () => {
  const requests: unknown[] = [];
  const android = phone({
    getCurrentPositionAsync: async (options: { accuracy: number; mayShowUserSettingsDialog: boolean }) => {
      requests.push([options.accuracy, options.mayShowUserSettingsDialog]);
      return reading();
    },
  });
  for (const explicit of [false, true]) {
    assert.deepEqual(await deviceLocation(android, "android", explicit), { position, approximate: false, recent: false });
  }
  assert.deepEqual(requests, [[4, false], [4, true]]);
  assert.equal(nearbyCity(position), "Hyderabad");
  assert.equal(nearbyCity({ lat: 17.98, lng: 79.59 }), "");
});

test("requests only foreground access on first use and respects reduced accuracy", async () => {
  let asked = 0;
  const ios = phone({
    getForegroundPermissionsAsync: async () => ({ granted: false, canAskAgain: true, status: "undetermined" }),
    requestForegroundPermissionsAsync: async () => {
      asked++;
      return { ...permission, ios: { accuracy: "reduced" } };
    },
  });
  assert.deepEqual(await deviceLocation(ios, "ios", false), { position, approximate: true, recent: false });
  assert.equal(asked, 1);
});

test("blocked permission and disabled services never consume an earlier cached fix", async () => {
  let fixes = 0;
  const readers = {
    getCurrentPositionAsync: async () => { fixes++; return reading(); },
    getLastKnownPositionAsync: async () => { fixes++; return reading(); },
  };
  assert.equal(await deviceLocation(phone({
    ...readers,
    getForegroundPermissionsAsync: async () => ({ granted: false, canAskAgain: false, status: "denied" }),
  }), "android", true), "blocked");
  assert.equal(await deviceLocation(phone({
    ...readers, hasServicesEnabledAsync: async () => false,
  }), "ios", true), "disabled");
  assert.equal(fixes, 0);
});

test("a failed fresh fix falls back to a recent estimate and rejects stale or unusable positions", async () => {
  const provider = (age: number) => phone({
    getCurrentPositionAsync: async () => reading(0, 50_000),
    getLastKnownPositionAsync: async () => reading(age),
  });
  assert.deepEqual(await deviceLocation(provider(50_000), "android", true), { position, approximate: true, recent: true });
  assert.equal(await deviceLocation(provider(180_000), "android", true), "unavailable");
});

test("a phone with no GPS fix can fall back to network positioning", async () => {
  const calls: number[] = [];
  const result = await deviceLocation(phone({
    getCurrentPositionAsync: async ({ accuracy }: { accuracy: number }) => {
      calls.push(accuracy);
      if (accuracy === 4) throw new Error("GPS signal lost");
      return reading(0, 450);
    },
  }), "ios", true);
  assert.deepEqual(calls, [4, 3]);
  assert.deepEqual(result, { position, approximate: true, recent: false });
});

test("mobile web works without navigator.permissions and never retries permission denial", async () => {
  let current = 0;
  const web = phone({
    getForegroundPermissionsAsync: async () => { throw new Error("No Permissions API"); },
    getCurrentPositionAsync: async () => {
      current++;
      if (current > 1) throw { code: 1 };
      return reading();
    },
  });
  assert.deepEqual(await deviceLocation(web, "web", false), { position, approximate: false, recent: false });
  assert.equal(await deviceLocation(web, "web", true), "blocked");
  assert.equal(current, 2);
});
