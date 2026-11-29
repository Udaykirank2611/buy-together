// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { isPublicImagePath, servePublicImage } from "@/lib/media-response";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
}));
import { Route } from "@/routes/api/public/media.$bucket.$";

const path = "72412cc6-7d74-4e6f-a231-07449f9589d1/d81e3b63-ccc9-4fdd-9f4f-6e3af4e1589f.jpeg";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("private-storage media delivery", () => {
  it.each(['processing', 'rejected'])('never publishes %s images or downloads their bytes', async () => {
    const download = vi.fn()
    const response = await servePublicImage('listing-images', path, download, async () => false)
    expect(response.status).toBe(404)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(download).not.toHaveBeenCalled()
  })
  it('fails closed when image review lookup is unavailable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const download = vi.fn()
    const response = await servePublicImage('listing-images', path, download, async () => { throw new Error('lookup failed') })
    expect(response.status).toBe(503)
    expect(download).not.toHaveBeenCalled()
  })
  it("serves approved public-intended images with the original byte content", async () => {
    const download = vi
      .fn()
      .mockResolvedValue({ data: new Blob(["image-bytes"], { type: "image/jpeg" }), error: null });
    const response = await servePublicImage("listing-images", path, download);
    expect(download).toHaveBeenCalledWith("listing-images", path);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("image-bytes");
    expect(response.headers.get("Content-Type")).toBe("image/jpeg");
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
    expect(response.headers.get("X-Dealationship-Media")).toBe("ok");
  });
  it("allows the existing moderated avatar bucket", () => {
    expect(isPublicImagePath("avatars", path)).toBe(true);
  });
  it("never accesses private attachments through the public route", async () => {
    const download = vi.fn();
    const response = await servePublicImage("attachments", path, download);
    expect(response.status).toBe(404);
    expect(download).not.toHaveBeenCalled();
  });
  it.each(["../secret.jpeg", path + "/extra", path.replace(".jpeg", ".svg")])(
    "rejects invalid paths: %s",
    async (invalid) => {
      const download = vi.fn();
      const response = await servePublicImage("listing-images", invalid, download);
      expect(response.status).toBe(404);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(download).not.toHaveBeenCalled();
    },
  );
  it("keeps missing-object errors non-cacheable", async () => {
    const response = await servePublicImage(
      "listing-images",
      path,
      vi.fn().mockResolvedValue({ data: null, error: { statusCode: "404" } }),
    );
    expect(response.status).toBe(404);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("X-Dealationship-Media")).toBe("not-found");
  });
  it("does not deliver non-image objects", async () => {
    const response = await servePublicImage(
      "listing-images",
      path,
      vi.fn().mockResolvedValue({ data: new Blob(["html"], { type: "text/html" }), error: null }),
    );
    expect(response.status).toBe(404);
  });
  it("returns a diagnostic 503 without leaking thrown provider details", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await servePublicImage(
      "listing-images",
      path,
      vi.fn().mockRejectedValue(new Error("sensitive-provider-detail")),
    );
    expect(response.status).toBe(503);
    expect(response.headers.get("X-Dealationship-Media")).toBe("unavailable");
    expect(await response.text()).not.toContain("sensitive-provider-detail");
    expect(JSON.stringify(log.mock.calls)).not.toContain("sensitive-provider-detail");
  });
  it.each(["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"])(
    "rejects missing runtime %s without importing a privileged client",
    async (name) => {
      vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
      vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-only-placeholder");
      vi.stubEnv(name, undefined);
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      const route = Route as unknown as {
        options: {
          server: {
            handlers: {
              GET: (input: { params: { bucket: string; _splat: string } }) => Promise<Response>;
            };
          };
        };
      };
      const response = await route.options.server.handlers.GET({
        params: { bucket: "listing-images", _splat: path },
      });
      expect(response.status).toBe(503);
      expect(response.headers.get("X-Dealationship-Media")).toBe("configuration");
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(JSON.stringify(log.mock.calls)).toContain(name);
      expect(JSON.stringify(log.mock.calls)).not.toContain("test-only-placeholder");
    },
  );
});
