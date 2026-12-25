import { test } from "node:test";
import assert from "node:assert/strict";
import { listingPhotos, photoPrefix } from "./gallery.ts";

test("mobile galleries read the same cover and photo indices as the website", () => {
  const base = photoPrefix + "2134093d-daeb-40ea-86b2-062a4e45c36a/";
  const photo = base + "ad6a11e3-daeb-40ea-86b2-062a4e45c36a.jpeg";
  assert.deepEqual(listingPhotos(photo), [photo, photo + "?photo=1", photo + "?photo=2"]);
  const single = photo.replace("ad6a11e3", "0234533d");
  assert.deepEqual(listingPhotos(single), [single]);
  assert.deepEqual(listingPhotos("/images/car.webp"), ["/images/car.webp"]);
  assert.deepEqual(listingPhotos(""), []);
});
