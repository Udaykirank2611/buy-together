// Expo supplies a notice ID. Only the signed-in user's inbox supplies a destination.
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export function pushNoticeId(data: unknown) {
  if (!data || typeof data !== "object" || !("noticeId" in data)) return;
  const id = data.noticeId;
  if (typeof id === "string" && uuid.test(id)) return id;
}

export function pushProject(...values: unknown[]) {
  return values.find((value): value is string => typeof value === "string" && uuid.test(value));
}

export type DeviceStatus = "checking" | "ask" | "denied" | "connecting" | "ready" | "error";

// A token change can arrive during getExpoPushTokenAsync itself. Coalesce repeats,
// but don't lose a different device token while a network request is in progress.
export function registrationQueue<T>(run: (token?: T) => Promise<void>, fail: () => void) {
  let busy = false;
  let stopped = false;
  let pending: T | undefined;
  async function sync(token?: T) {
    if (stopped) return;
    if (busy) {
      if (token !== undefined) pending = token;
      return;
    }
    busy = true;
    try {
      await run(token);
    } catch {
      if (!stopped) fail();
    } finally {
      busy = false;
      const next = pending;
      pending = undefined;
      if (next !== undefined && !stopped) void sync(next);
    }
  }
  return { sync, stop() { stopped = true; pending = undefined; } };
}
