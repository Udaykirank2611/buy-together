import assert from "node:assert/strict";
import { test } from "node:test";
import { offsetPoint, visibleTiles } from "./mapTiles.ts";

const view = { centre: { lat: 17.385, lng: 78.4867 }, zoom: 15 };

test("tapping east and north moves the pin accordingly, and a reverse drag restores it", () => {
  const moved = offsetPoint(view, 76, -60);
  assert.ok(moved.lat > view.centre.lat && moved.lng > view.centre.lng);
  const back = offsetPoint({ ...view, centre: moved }, -76, 60);
  assert.ok(Math.abs(back.lat - view.centre.lat) < 1e-8);
  assert.ok(Math.abs(back.lng - view.centre.lng) < 1e-8);
  const zoomed = offsetPoint({ ...view, zoom: 16 }, 152, -120);
  assert.deepEqual(zoomed, moved);
});

test("tiles cover the screen under a single centre pin without loading offscreen rows", () => {
  const tiles = visibleTiles(view, 390, 520);
  assert.equal(tiles.filter(tile => tile.centre).length, 1);
  for (const tile of tiles) {
    assert.ok(tile.left >= -256 && tile.left < 390 && tile.top >= -256 && tile.top < 520);
    if (tile.centre) {
      assert.ok(tile.left <= 195 && tile.left + 256 >= 195);
      assert.ok(tile.top <= 260 && tile.top + 256 >= 260);
    }
  }
});

test("panning wraps across the dateline and stops at the Web Mercator latitude limit", () => {
  const moved = offsetPoint({ centre: { lat: 80, lng: 179 }, zoom: 4 }, 100, -10000);
  assert.ok(moved.lng < -170 && moved.lng >= -180);
  assert.ok(moved.lat > 85 && moved.lat < 85.052);
});
