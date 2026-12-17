import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { Room, toRoom } from "@/lib/api-schemas/market";

export const Route = createFileRoute("/api/public/rooms/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getRoom",
        public: true,
        input: z.object({ id: z.uuid() }),
        output: Room,
        handler: async ({ input, supabase }) => {
          const { data, error } = await supabase.rpc("room_get", { listing_id: input.id });
          if (error) throw error;
          const room = toRoom(data);
          if (!room) throw apiError(404, "Room not found");
          return room;
        },
      }),
    ),
  },
});
