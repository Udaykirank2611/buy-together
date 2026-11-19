import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { Shell } from "@/bt/Shell";
import { RouteBase } from "@/bt/router";
const Admin = lazy(() => import("@/bt/admin/Admin"));

export const Route = createFileRoute("/admin/$")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Administration — BuyTogether" },
      { name: "description", content: "Moderation and marketplace operations for BuyTogether." },
      { property: "og:title", content: "Administration — BuyTogether" },
      { property: "og:description", content: "Moderation and marketplace operations for BuyTogether." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});

function Page() {
  return <Shell><RouteBase base="/admin"><Admin /></RouteBase></Shell>;
}
