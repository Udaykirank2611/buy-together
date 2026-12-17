import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { Room, toRoom } from "@/lib/api-schemas/market";

export const Route = createFileRoute("/api/public/rooms")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listRooms",
        summary: "Published room-sharing listings.",
        public: true,
        output: z.object({ rooms: z.array(Room) }),
        handler: async ({ supabase }) => {
          const { data, error } = await supabase.rpc("room_search", { filters: {}, page_number: 0, page_size: 50 });
          if (error) throw error;
          return { rooms: (data ?? []).map(toRoom).filter((room) => room !== null) };
        },
      }),
    ),
  },
});
