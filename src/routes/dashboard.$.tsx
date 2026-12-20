import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { Shell } from "@/bt/Shell";
import { RouteBase, useLocation } from "@/bt/router";
import { RoomsComingSoon } from "@/bt/rooms/RoomsComingSoon";
const Dash = lazy(() => import("@/bt/dashboard/Dashboard"));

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
  const { pathname } = useLocation();
  if (/^\/dashboard\/rooms(?:\/|$)/.test(pathname)) return <RoomsComingSoon />;
  return <Shell><RouteBase base="/dashboard"><Dash /></RouteBase></Shell>;
}
