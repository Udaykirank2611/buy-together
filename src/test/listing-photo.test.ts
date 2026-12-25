// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "@/routes/api/public/listing-photo";

const approve = vi.hoisted(() => vi.fn());
const assemble = vi.hoisted(() => vi.fn());
vi.mock("@/bt/data/gallery.functions", () => ({ assembleGallery: assemble }));
const authenticate = vi.hoisted(() => vi.fn());
const preview = vi.hoisted(() => vi.fn());
vi.mock("@/bt/data/moderation.functions", () => ({ approveImageUpload: approve }));
vi.mock("@/lib/supabase-auth-api.server", () => ({ authenticateApiRequest: authenticate }));
vi.mock("@/bt/data/offerReview.functions", () => ({ reviewImagePreview: preview }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
}));

const { OPTIONS, GET, POST } = (
  Route as unknown as {
    options: {
      server: {
        handlers: {
          OPTIONS: () => Promise<Response>;
          GET: (input: { request: Request }) => Promise<Response>;
          POST: (input: { request: Request }) => Promise<Response>;
        };
      };
    };
  }
).options.server.handlers;
const url = "https://example.test/api/public/listing-photo";
const headers = { Authorization: "Bearer test.token.here", "Content-Type": "application/json" };
const photo = { purpose: "split-offer", contentType: "image/jpeg", base64: "/9j/" };

function post(body = JSON.stringify(photo), overrides = {}) {
  return POST({
    request: new Request(url, { method: "POST", headers: { ...headers, ...overrides }, body }),
  });
}

describe("mobile listing photo upload", () => {
  beforeEach(() => {
    approve.mockReset();
    assemble.mockReset();
  });

  it("assembles ordered, authenticated originals without accepting review decisions", async () => {
    const owner = "01234567-1234-4321-a123-0123456789ab/";
    const paths = [owner + crypto.randomUUID() + ".png", owner + crypto.randomUUID() + ".jpeg"];
    const path = owner + "ad6a11e2-1234-4321-a123-0123456789ab.png";
    assemble.mockResolvedValue({ path });
    const data = { purpose: "split-offer", paths };
    expect((await post(JSON.stringify({ ...data, decision: "approved" }))).status).toBe(400);
    const response = await post(JSON.stringify(data));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ path });
    expect(assemble).toHaveBeenCalledExactlyOnceWith({ headers: { Authorization: headers.Authorization }, data });
    expect(approve).not.toHaveBeenCalled();
  });

  it("supports preview preflight and rejects missing credentials before processing the image", async () => {
    const preflight = await OPTIONS();
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("Access-Control-Allow-Headers")).toContain("Authorization");
    expect(preflight.headers.get("Access-Control-Allow-Methods")).toContain("POST");
    const denied = await post(undefined, { Authorization: "" });
    expect(denied.status).toBe(401);
    expect(denied.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(approve).not.toHaveBeenCalled();
  });

  it.each(["split-offer", "standard"])(
    "uses the authenticated website moderator for %s",
    async (purpose) => {
      approve.mockResolvedValue({ path: "owner/image.jpeg", privateMetadata: "ignored" });
      const response = await post(JSON.stringify({ ...photo, purpose }), {
        "Content-Type": "application/json; charset=UTF-8",
      });
      expect(approve).toHaveBeenCalledExactlyOnceWith({
        headers: { Authorization: headers.Authorization },
        data: { ...photo, purpose, bucket: "listing-images" },
      });
      expect(response.status).toBe(200);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(await response.json()).toEqual({ path: "owner/image.jpeg" });
    },
  );

  it("refuses malformed requests, other buckets, and client-chosen review outcomes", async () => {
    expect((await post(undefined, { "Content-Type": "text/plain" })).status).toBe(415);
    expect((await post("{")).status).toBe(400);
    for (const change of [
      { bucket: "avatars" },
      { decision: "approved" },
      { purpose: "unmoderated" },
      { contentType: "image/svg+xml" },
      { base64: "not-base64" },
      { base64: "" },
    ]) {
      expect((await post(JSON.stringify({ ...photo, ...change }))).status).toBe(400);
    }
    expect(approve).not.toHaveBeenCalled();
  });

  it("supports normal photos above the 1 MiB API cap and bounds bodies without a Content-Length", async () => {
    approve.mockResolvedValue({ path: "owner/image.jpeg" });
    const body = JSON.stringify({ ...photo, base64: "A".repeat(2 * 1024 * 1024) });
    expect((await post(body)).status).toBe(200);
    expect((await post(body, { "Content-Length": "8000000" })).status).toBe(413);
    expect((await post("A".repeat(7 * 1024 * 1024))).status).toBe(413);
    expect(approve).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["Unauthorized: Invalid token", 401],
    ["An active account is required to upload a photo.", 403],
    ["Upload failed. Choose an image under 5 MB.", 413],
    ["Upload failed. This content is not allowed on Dealationship.", 422],
    ["Upload failed. Too many attempts; try again shortly.", 429],
    ["private provider details", 503],
  ] as const)("handles %s without exposing internal errors", async (message, status) => {
    approve.mockRejectedValue(new Error(message));
    const response = await post();
    expect(response.status).toBe(status);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const data = await response.json();
    expect(data.error).toEqual(expect.any(String));
    expect(data.error).not.toContain("private provider details");
    expect(data.path).toBeUndefined();
  });
});

describe("private mobile draft photo previews", () => {
  const userId = "72412cc6-7d74-4e6f-a231-07449f9589d1";
  const path = userId + "/d81e3b63-ccc9-4fdd-9f4f-6e3af4e1589f.jpeg";
  function get(file = path, authorization = headers.Authorization) {
    return GET({
      request: new Request(url + "?path=" + encodeURIComponent(file), {
        headers: { Authorization: authorization },
      }),
    });
  }

  beforeEach(() => {
    authenticate.mockReset().mockResolvedValue({ userId });
    preview.mockReset();
  });

  it.each(["jpeg", "png", "webp"])(
    "returns only a private signed %s preview for an authenticated owner",
    async (extension) => {
      const file = path.replace(".jpeg", "." + extension);
      const signedUrl = "https://example.test/private/signed";
      preview.mockResolvedValue(signedUrl);
      const response = await get(file);
      expect((await OPTIONS()).headers.get("Access-Control-Allow-Methods")).toContain("GET");
      expect(response.status).toBe(200);
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
      expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
      expect(await response.json()).toEqual({ url: signedUrl });
      expect(preview).toHaveBeenCalledExactlyOnceWith({
        headers: { Authorization: headers.Authorization },
        data: { path: file },
      });
    },
  );

  it("rejects missing or invalid credentials and other owners, including administrators", async () => {
    expect((await get(path, "")).status).toBe(401);
    authenticate.mockResolvedValueOnce(null);
    expect((await get()).status).toBe(401);
    authenticate.mockResolvedValueOnce({
      userId: "deadbeef-1234-4000-8000-112233445566",
      isAdmin: true,
    });
    expect((await get()).status).toBe(404);
    expect(preview).not.toHaveBeenCalled();
  });

  it("rejects malformed paths and non-photo objects before signing", async () => {
    for (const file of [
      "",
      "../" + path,
      path + "/other",
      path.replace(".jpeg", ".svg"),
      userId + "/file.jpeg",
    ]) {
      expect((await get(file)).status).toBe(400);
    }
    expect(preview).not.toHaveBeenCalled();
  });

  it("does not expose missing review rows or storage failures", async () => {
    preview.mockRejectedValueOnce(new Error("Image preview unavailable."));
    expect((await get()).status).toBe(404);
    preview.mockRejectedValueOnce(new Error("private storage response"));
    const response = await get();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "Image preview unavailable." });
  });
});
