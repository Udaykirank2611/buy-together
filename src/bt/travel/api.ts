import { client } from "../data/store";
import type { Entry, Preferences, WaitlistStats } from "./model";

export async function travelFlags() {
  const { data, error } = await client
    .from("feature_flags")
    .select("key, enabled")
    .like("key", "travel.%");
  if (error) throw error;
  const enabled = new Set((data ?? []).filter((f) => f.enabled).map((f) => f.key));
  return { landing: enabled.has("travel.landing"), waitlist: enabled.has("travel.waitlist") };
}
export async function myRegistration(userId: string) {
  const { data, error } = await client
    .from("travel_waitlist")
    .select("consent,interests,destinations")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data as (Preferences & { consent: boolean }) | null;
}
export async function subscribe(preferences: Preferences, consent: boolean) {
  const { error } = await client.rpc("travel_member_signup", {
    p_interests: preferences.interests,
    p_destinations: preferences.destinations,
    p_consent: consent,
  });
  if (error) throw error;
}
export async function unsubscribe() {
  const { error } = await client.rpc("travel_member_unsubscribe");
  if (error) throw error;
}
export async function waitlistStats(): Promise<WaitlistStats> {
  const { data, error } = await client.rpc("travel_admin_stats");
  if (error) throw error;
  return data;
}
export async function exportEntries() {
  // Also require the server admin check: a member's RLS view contains only their own registration.
  await waitlistStats();
  const result: Entry[] = [];
  let last = "";
  for (;;) {
    let page = client
      .from("travel_waitlist")
      .select(
        "id,email,consent,consent_version,created_at,consent_at,withdrawn_at,interests,destinations",
      )
      .order("id")
      .limit(250);
    if (last) page = page.gt("id", last);
    const { data, error } = await page;
    if (error) throw error;
    if (!data?.length) return result;
    result.push(...(data as Entry[]));
    last = data[data.length - 1].id;
  }
}
