import type { Point } from "./geo";

export type Viewport = { centre: Point; zoom: number };
export const tileSize = 256;

// Web Mercator in pixels at an integer zoom. The viewport centre is the pin tip.
function project({ centre, zoom }: Viewport) {
  const size = tileSize * 2 ** zoom;
  const latitude = Math.min(85.05112878, Math.max(-85.05112878, centre.lat));
  return {
    x: (centre.lng + 180) / 360 * size,
    y: (1 - Math.asinh(Math.tan(latitude * Math.PI / 180)) / Math.PI) / 2 * size,
    size,
  };
}

export function offsetPoint(view: Viewport, dx: number, dy: number): Point {
  const { x, y, size } = project(view);
  const vertical = Math.min(1, Math.max(0, (y + dy) / size));
  return {
    lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * vertical))) * 180 / Math.PI,
    lng: (((x + dx) / size % 1 + 1) % 1) * 360 - 180,
  };
}

export function visibleTiles(view: Viewport, width: number, height: number) {
  const { x, y } = project(view);
  const count = 2 ** view.zoom;
  const left = x - width / 2, top = y - height / 2;
  const tiles = [];
  for (let row = Math.max(0, Math.floor(top / tileSize)); row < Math.min(count, (top + height) / tileSize); row++) {
    for (let column = Math.floor(left / tileSize); column < (left + width) / tileSize; column++) {
      const wrapped = (column % count + count) % count;
      tiles.push({
        path: view.zoom + "/" + wrapped + "/" + row + ".png",
        left: Math.round(column * tileSize - left),
        top: Math.round(row * tileSize - top),
        centre: Math.floor(x / tileSize) === column && Math.floor(y / tileSize) === row,
      });
    }
  }
  return tiles;
}
