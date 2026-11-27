import { beforeEach, describe, expect, it, vi } from "vitest";
import { exportEntries } from "./api";

const db = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock("../data/store", () => ({ client: db }));
beforeEach(() => vi.resetAllMocks());
describe("CSV waitlist access", () => {
  it("checks the administrator role before requesting contacts", async () => {
    db.rpc.mockResolvedValue({ data: null, error: { message: "Administrator access required." } });
    await expect(exportEntries()).rejects.toMatchObject({
      message: "Administrator access required.",
    });
    expect(db.rpc).toHaveBeenCalledWith("travel_admin_stats");
    expect(db.from).not.toHaveBeenCalled();
  });
  it("uses a stable id cursor across all export pages", async () => {
    db.rpc.mockResolvedValue({ data: { total: 251 }, error: null });
    const records = Array.from({ length: 251 }, (_, i) => ({
      id: String(i).padStart(4, "0"),
      email: "member" + i + "@example.invalid",
    }));
    const cursors: string[] = [];
    db.from.mockImplementation(() => {
      let cursor = "";
      let size = 0;
      const query = {
        select: () => query,
        order: (key: string) => {
          expect(key).toBe("id");
          return query;
        },
        limit: (n: number) => {
          size = n;
          return query;
        },
        gt: (_key: string, id: string) => {
          cursor = id;
          return query;
        },
        then(resolve: (data: unknown) => void) {
          cursors.push(cursor);
          resolve({ data: records.filter((r) => r.id > cursor).slice(0, size), error: null });
        },
      };
      return query;
    });
    const result = await exportEntries();
    expect(cursors).toEqual(["", "0249", "0250"]);
    expect(result).toEqual(records);
  });
});
