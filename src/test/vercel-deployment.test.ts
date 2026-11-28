// @vitest-environment node
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { afterEach, describe, expect, it } from "vitest";

const fixtures: string[] = [];
afterEach(() => {
  for (const dir of fixtures.splice(0)) rmSync(dir, { recursive: true, force: true });
});
function fixture(routes: unknown[], server = true) {
  const dir = mkdtempSync(resolve(tmpdir(), "dealationship-vercel-"));
  fixtures.push(dir);
  writeFileSync(resolve(dir, "config.json"), JSON.stringify({ version: 3, routes }));
  if (server) {
    const fn = resolve(dir, "functions/__server.func");
    mkdirSync(fn, { recursive: true });
    writeFileSync(resolve(fn, ".vc-config.json"), JSON.stringify({ handler: "index.mjs" }));
    writeFileSync(resolve(fn, "index.mjs"), "export default {}");
  }
  return dir;
}
function verify(dir: string) {
  return spawnSync("node", [resolve("scripts/verify-vercel-output.mjs"), dir], {
    encoding: "utf8",
  });
}
describe("Vercel full-stack deployment guard", () => {
  it("accepts generated-style filesystem routing with a real server fallback", () => {
    expect(
      verify(fixture([{ handle: "filesystem" }, { src: "/(.*)", dest: "/__server" }])).status,
    ).toBe(0);
  });
  it("fails a static-only deployment", () => {
    expect(verify(fixture([{ handle: "filesystem" }], false)).status).toBe(1);
  });
  it("fails when routing points to a missing server entry", () => {
    expect(verify(fixture([{ src: "/(.*)", dest: "/__server" }], false)).status).toBe(1);
  });
  it("fails a page-only SPA rewrite that would swallow media requests", () => {
    expect(verify(fixture([{ src: "/(.*)", dest: "/index.html" }])).status).toBe(1);
  });
  it("fails a hardcoded cross-domain media proxy", () => {
    expect(
      verify(
        fixture([
          { src: "/api/(.*)", dest: "https://example.com/api/$1" },
          { src: "/(.*)", dest: "/__server" },
        ]),
      ).status,
    ).toBe(1);
  });
});
