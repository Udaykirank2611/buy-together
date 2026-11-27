import { webcrypto } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendChallenge, redeem } from "./mail.server";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc } }));
const email = {
  email: "subscriber@example.invalid",
  action: "subscribe" as const,
  consent: true,
  interests: ["Group trips"],
  destinations: ["Goa"],
};
beforeEach(() => {
  rpc.mockReset().mockResolvedValue({ error: null });
  vi.stubGlobal("crypto", webcrypto);
  vi.stubEnv("RESEND_API_KEY", "test-transport-key");
  vi.stubEnv("TRAVEL_WAITLIST_FROM", "travel@example.invalid");
  vi.stubEnv("TRAVEL_PUBLIC_ORIGIN", "https://preview.example.invalid");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
describe("Guest email transport", () => {
  it("sends the one-time token only to the mailbox and stores only its digest", async () => {
    const transport = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", transport);
    await sendChallenge(email, "192.0.2.1");
    const [url, request] = transport.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    const body = JSON.parse(request.body);
    expect(body.to).toEqual([email.email]);
    const link = new URL(body.text.match(/https:\/\/[^\s]+/)[0]);
    const token = new URLSearchParams(link.hash.slice(1)).get("token")!;
    expect(link.origin + link.pathname).toBe("https://preview.example.invalid/travel");
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    const args = rpc.mock.calls[0][1];
    expect(args.p_digest).not.toBe(token);
    expect(args.p_ip_digest).toMatch(/^[a-f0-9]{64}$/);
    await redeem(token, "subscribe");
    expect(rpc).toHaveBeenLastCalledWith("travel_redeem_email", {
      p_digest: args.p_digest,
      p_action: "subscribe",
    });
  });
  it("stops before sending when the rate limit rejects a request", async () => {
    rpc.mockResolvedValue({ error: { message: "Too many requests. Try again later." } });
    const transport = vi.fn();
    vi.stubGlobal("fetch", transport);
    await expect(sendChallenge(email, "192.0.2.1")).rejects.toThrow("Too many requests");
    expect(transport).not.toHaveBeenCalled();
  });
  it("reports mail provider failures", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    await expect(sendChallenge(email, "192.0.2.1")).rejects.toThrow("could not be sent");
  });
  it("does not claim delivery when the mail sender is unconfigured", async () => {
    vi.stubEnv("TRAVEL_WAITLIST_FROM", "");
    await expect(sendChallenge(email, "192.0.2.1")).rejects.toThrow(
      "Guest verification email is unavailable",
    );
    expect(rpc).not.toHaveBeenCalled();
  });
});
