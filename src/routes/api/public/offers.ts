import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { Offer, OFFER_COLUMNS, toOffer } from "@/lib/api-schemas/market";
import { openSplitOffer } from "@/bt/data/offerPieces";

export const Route = createFileRoute("/api/public/offers")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listOffers",
        summary: "Open split offers with pieces remaining.",
        public: true,
        output: z.object({ offers: z.array(Offer) }),
        handler: async ({ supabase }) => {
          // Offers still waiting for photo review, or rejected, are never listed.
          const { data, error } = await supabase
            .from("offers")
            .select(OFFER_COLUMNS)
            .eq("status", "Open")
            .gt("expiresAt", new Date().toISOString())
            .order("createdAt", { ascending: false })
            .order("id")
            .limit(200);
          if (error) throw error;
          return { offers: data.filter(row => openSplitOffer(row)).map(toOffer) };
        },
      }),
    ),
  },
});
