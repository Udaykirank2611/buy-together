import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { Room } from "@/lib/api-schemas/market";

export const Route = createFileRoute("/api/public/rooms")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listRooms",
        summary: "Room sharing is coming soon.",
        public: true,
        output: z.object({ rooms: z.array(Room) }),
        handler: async () => ({ rooms: [] }),
      }),
    ),
  },
});
