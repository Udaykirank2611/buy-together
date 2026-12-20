import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { Room } from "@/lib/api-schemas/market";

export const Route = createFileRoute("/api/public/rooms/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getRoom",
        public: true,
        input: z.object({ id: z.uuid() }),
        output: Room,
        handler: async () => {
          throw apiError(404, "Room sharing is coming soon");
        },
      }),
    ),
  },
});
