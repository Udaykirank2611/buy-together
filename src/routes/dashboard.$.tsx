import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { Shell } from "@/bt/Shell";
import { RouteBase } from "@/bt/router";
const Dash = lazy(async () => {
  const [{ default: Dashboard }, { RequireAuth }] = await Promise.all([
    import("@/bt/dashboard/Dashboard"),
    import("@/bt/auth/Auth"),
  ]);
  return { default: () => <RequireAuth><Dashboard /></RequireAuth> };
});

export const Route = createFileRoute("/dashboard/$")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Dashboard — Dealationship" },
      { name: "description", content: "Your offers, groups, matches and messages on Dealationship." },
      { property: "og:title", content: "Dashboard — Dealationship" },
      { property: "og:description", content: "Your offers, groups, matches and messages on Dealationship." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});

function Page() {
  return <Shell><RouteBase base="/dashboard"><Dash /></RouteBase></Shell>;
}
