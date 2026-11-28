import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { MailAction, Preferences } from "./model";

const db = supabaseAdmin as unknown as SupabaseClient;
function hex(bytes: Uint8Array) {
  return Array.from(bytes, (n) => n.toString(16).padStart(2, "0")).join("");
}
async function digest(message: string) {
  return hex(
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(message))),
  );
}
export async function sendChallenge(
  data: Preferences & { email: string; consent: boolean; action: MailAction },
  ip: string,
) {
  const key = process.env.RESEND_API_KEY;
  const sender = process.env.TRAVEL_WAITLIST_FROM;
  const origin = process.env.TRAVEL_PUBLIC_ORIGIN;
  if (!key || !sender || !origin)
    throw new Error(
      "Guest verification email is unavailable. Sign in with a verified account or try again later.",
    );
  const site = new URL(origin);
  if (site.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(site.hostname))
    throw new Error("Guest verification email is unavailable.");
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const { error } = await db.rpc("travel_prepare_email", {
    p_email: data.email,
    p_action: data.action,
    p_digest: await digest(token),
    p_ip_digest: await digest(key + "|" + ip),
    p_interests: [...new Set(data.interests)],
    p_destinations: [...new Set(data.destinations)],
    p_consent: data.consent,
  });
  if (error) throw new Error(error.message);
  const link = new URL("/travel", site.origin);
  link.hash = new URLSearchParams({ action: data.action, token }).toString();
  const joining = data.action === "subscribe";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: sender,
      to: [data.email],
      subject: joining
        ? "Confirm your Dealationship travel waitlist registration"
        : "Confirm your Dealationship travel unsubscribe request",
      text:
        "You requested to " +
        (joining
          ? "join the Dealationship Travel & Tourism launch waitlist."
          : "unsubscribe from Dealationship travel launch notifications.") +
        "\n\nOpen this link and confirm your choice within 30 minutes.\n" +
        link.href +
        "\n\nIf you did not request this, you can ignore this email.",
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("The verification email could not be sent. Try again later.");
}
export async function redeem(token: string, action: MailAction) {
  const { error } = await db.rpc("travel_redeem_email", {
    p_digest: await digest(token),
    p_action: action,
  });
  if (error) throw new Error(error.message);
}
