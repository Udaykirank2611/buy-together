import { supabase } from "@/integrations/supabase/client";
export type { RatingSummary, SplitHistory, SplitPartner } from "./splitData";

async function changeSplit(action: "complete_split" | "rate_split" | "delete_split", payload: Record<string, unknown>) {
  const { error } = await supabase.rpc("market_action", { action, payload });
  if (error) throw new Error(error.code === "P0001" ? error.message : "Couldn’t update this split. Refresh and try again.");
}

export const completeSplit = (id: string) => changeSplit("complete_split", { id });
export const deleteSplit = (id: string) => changeSplit("delete_split", { id });
export const rateSplit = (id: string, partnerId: string, stars: number) =>
  changeSplit("rate_split", { id, partnerId, stars });
