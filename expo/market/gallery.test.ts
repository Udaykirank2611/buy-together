import { test } from "node:test";
import assert from "node:assert/strict";
import { adThumbnail, isVehiclePhoto, listingPhotos, photoPrefix, vehicleCover } from "./gallery.ts";

test("only approved public media routes and this project's vehicle covers use the thumbnail service", () => {
  const origin = "https://market.vercel.app";
  const path = "2134093d-daeb-40ea-86b2-062a4e45c36a/ad6a11e3-daeb-40ea-86b2-062a4e45c36a.jpeg";
  const image = photoPrefix + path;
  const vehicle = "https://vvehwbwmcorsudyscmri.supabase.co/storage/v1/object/public/vehicle-images/" + path;
  const expected = (url: string) => origin + "/_vercel/image?url=" + encodeURIComponent(url) + "&w=640&q=75";
  assert.equal(adThumbnail(image, origin), expected(image));
  assert.equal(adThumbnail(image, "https://example.org", origin + "/"), expected(image));
  assert.equal(adThumbnail(vehicle + "#photos=more.jpeg", origin), expected(vehicle));
  for (const src of [
    "blob:preview", "data:image/png;base64,abc", "/images/car.webp",
    image + "?photo=1", image + "?token=secret", vehicle + "?signature=secret",
    vehicle.replace("vvehwbwmcorsudyscmri", "other"), "/api/public/media/attachments/" + path,
    "/api/public/media/avatars/" + path, image.replace("jpeg", "svg"),
  ]) assert.equal(adThumbnail(src, origin), undefined);
  assert.equal(adThumbnail(image, "http://localhost:5173"), undefined);
  assert.equal(adThumbnail(image, "https://example.org"), undefined);
  assert.equal(adThumbnail(image, origin, "https://example.org/?token=secret"), undefined);
});

test("mobile galleries read the same cover and photo indices as the website", () => {
  const base = photoPrefix + "2134093d-daeb-40ea-86b2-062a4e45c36a/";
  const photo = base + "ad6a11e3-daeb-40ea-86b2-062a4e45c36a.jpeg";
  assert.deepEqual(listingPhotos(photo), [photo, photo + "?photo=1", photo + "?photo=2"]);
  const single = photo.replace("ad6a11e3", "0234533d");
  assert.deepEqual(listingPhotos(single), [single]);
  assert.deepEqual(listingPhotos("/images/car.webp"), ["/images/car.webp"]);
  assert.deepEqual(listingPhotos(""), []);
});

test("vehicle photos keep the cover readable and allow only sibling files", () => {
  const owner = "2134093d-daeb-40ea-86b2-062a4e45c36a";
  const root = "https://demo.supabase.co/storage/v1/object/public/vehicle-images/";
  const a = root + owner + "/2134093d-daeb-40ea-86b2-062a4e45c36b.jpeg";
  const b = root + owner + "/2134093d-daeb-40ea-86b2-062a4e45c36c.webp";
  assert.ok(isVehiclePhoto(a, owner));
  assert.ok(!isVehiclePhoto(a, "someone-else"));
  assert.equal(vehicleCover([b]), b);
  assert.deepEqual(listingPhotos(vehicleCover([b, a])), [b, a]);
  assert.deepEqual(listingPhotos(a + "#photos=../evil.png"), [a]);
  assert.deepEqual(listingPhotos(root + "catalog/bike.webp"), [root + "catalog/bike.webp"]);
  assert.throws(() => vehicleCover([a, a]));
  assert.throws(() => vehicleCover([a, "https://other.invalid/file.jpeg"]));
});
