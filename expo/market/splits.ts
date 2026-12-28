import { supabase } from "@/integrations/supabase/client";
import { canEditSplit, type OwnedSplit, type splitEditPayload } from "./splitEdit";
export type { RatingSummary, SplitHistory, SplitPartner } from "./splitData";

async function changeSplit(action: "complete_split" | "rate_split" | "delete_split" | "edit_offer" | "remove_offer_member", payload: Record<string, unknown>) {
  const { error } = await supabase.rpc("market_action", { action, payload });
  if (error) throw new Error(error.code === "P0001" ? error.message : "Couldn’t update this split. Refresh and try again.");
}

export const completeSplit = (id: string) => changeSplit("complete_split", { id });
export const removeOfferMember = (id: string, userId: string) =>
  changeSplit("remove_offer_member", { id, userId });
export const deleteSplit = (id: string) => changeSplit("delete_split", { id });
export const editSplit = (payload: ReturnType<typeof splitEditPayload>) => changeSplit("edit_offer", payload);
export const rateSplit = (id: string, partnerId: string, stars: number) =>
  changeSplit("rate_split", { id, partnerId, stars });

export async function loadOwnedSplit(id: string, userId: string): Promise<OwnedSplit | null> {
  const { data, error } = await supabase.from("offers")
    .select("id,ownerId,title,brand,category,description,city,area,lat,lng,meetingArea,store,offerType,originalPrice,totalPrice,quantity,joined,capacity,minParticipants,status,expiresAt,completedAt,updatedAt,deletedAt,imageReview,offer_participants!inner(pieces)")
    .eq("id", id).eq("ownerId", userId).eq("offer_participants.userId", userId).maybeSingle();
  if (error) throw error;
  if (!data || !canEditSplit(data, data.ownerId === userId)) return null;
  const { offer_participants, ...offer } = data;
  return { ...offer, ownerPieces: offer_participants[0].pieces };
}
