import { test } from "node:test";
import assert from "node:assert/strict";
import { loadHistory, loadRatings } from "./splitData.ts";

test("guests never request history and signed-in viewers cannot choose a different profile", async () => {
  const calls: unknown[][] = [];
  const client = { rpc: async (...args: unknown[]) => {
    calls.push(args);
    return { data: [], error: null };
  } };
  assert.deepEqual(await loadHistory(client), { splits: [], splitsError: "" });
  assert.equal(calls.length, 0);
  await loadHistory(client, "authenticated-user");
  assert.deepEqual(calls, [["my_split_history"]]);
});

test("ratings use a single batched lookup per 500 unique posters or partners", async () => {
  const calls: number[] = [];
  const ids = Array.from({ length: 503 }, (_, i) => String(i));
  const client = { rpc: async (name: string, args?: Record<string, unknown>) => {
    assert.equal(name, "split_rating_summaries");
    const members = args?.member_ids as string[];
    calls.push(members.length);
    return { data: { [members[0]]: { average: 4.5, count: 2 } }, error: null };
  } };
  const result = await loadRatings(client, [...ids, null, ...ids, undefined]);
  assert.deepEqual(calls, [500, 3]);
  assert.equal(result.ratings["500"].average, 4.5);
  assert.equal(result.ratings["0"].count, 2);
  assert.equal(result.ratings["1"], undefined);
  assert.equal(result.ratingsError, "");
});

test("a connection failure never looks like zero reviews or an empty dashboard", async () => {
  const client = { rpc: async () => { throw new Error("offline"); } };
  assert.ok((await loadHistory(client, "member")).splitsError);
  assert.ok((await loadRatings(client, ["poster"])).ratingsError);
});
