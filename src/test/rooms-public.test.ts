// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import type { ApiHandlers } from "@/lib/api-route";
import { Route as list } from "@/routes/api/public/rooms";
import { Route as detail } from "@/routes/api/public/rooms.$id";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("keeps the public room API empty and never fetches stored listings", async () => {
  vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "test-only-placeholder");
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const id = "72412cc6-7d74-4e6f-a231-07449f9589d1";
  const base = "https://example.org/api/public/rooms";
  const handlers = (route: unknown) =>
    (route as { options: { server: { handlers: ApiHandlers } } }).options.server.handlers;

  const result = await handlers(list).GET!({ request: new Request(base) });
  expect(result.status).toBe(200);
  expect(await result.json()).toEqual({ rooms: [] });
  const missing = await handlers(detail).GET!({
    request: new Request(base + "/" + id),
    params: { id },
  });
  expect(missing.status).toBe(404);
  expect(fetch).not.toHaveBeenCalled();
});
