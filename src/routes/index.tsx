import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { Shell } from "@/bt/Shell";
import Landing from "@/bt/landing/Landing";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "BuyTogether — Buy Together. Save Together." },
      { name: "description", content: "Split offers and form buying groups with shoppers near you across India." },
      { property: "og:title", content: "BuyTogether — Buy Together. Save Together." },
      { property: "og:description", content: "Split offers and form buying groups with shoppers near you across India." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});

function Page() {
  return <Shell><Landing /></Shell>;
}
