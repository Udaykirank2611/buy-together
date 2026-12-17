import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { Group, GROUP_COLUMNS, toGroup } from "@/lib/api-schemas/market";

export const Route = createFileRoute("/api/public/groups/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getGroup",
        public: true,
        input: z.object({ id: z.uuid() }),
        output: Group,
        handler: async ({ input, supabase }) => {
          const { data, error } = await supabase.from("buying_groups").select(GROUP_COLUMNS).eq("id", input.id).maybeSingle();
          if (error) throw error;
          if (!data) throw apiError(404, "Group buy not found");
          return toGroup(data);
        },
      }),
    ),
  },
});
