import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { Group, GROUP_COLUMNS, toGroup } from "@/lib/api-schemas/market";

export const Route = createFileRoute("/api/public/groups")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listGroups",
        summary: "Group buys anyone can browse, newest first.",
        public: true,
        output: z.object({ groups: z.array(Group) }),
        handler: async ({ supabase }) => {
          const { data, error } = await supabase
            .from("buying_groups")
            .select(GROUP_COLUMNS)
            .order("createdAt", { ascending: false })
            .order("id")
            .limit(200);
          if (error) throw error;
          return { groups: data.map(toGroup) };
        },
      }),
    ),
  },
});
