import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { Offer, OFFER_COLUMNS, toOffer } from "@/lib/api-schemas/market";
import { openSplitOffer } from "@/bt/data/offerPieces";

export const Route = createFileRoute("/api/public/offers/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getOffer",
        public: true,
        input: z.object({ id: z.uuid() }),
        output: Offer,
        handler: async ({ input, supabase }) => {
          const { data, error } = await supabase
            .from("offers")
            .select(OFFER_COLUMNS)
            .eq("id", input.id)
            .eq("status", "Open")
            .maybeSingle();
          if (error) throw error;
          if (!data || !openSplitOffer(data)) throw apiError(404, "Offer not found");
          return toOffer(data);
        },
      }),
    ),
  },
});
