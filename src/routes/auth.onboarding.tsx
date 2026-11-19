import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { Shell } from "@/bt/Shell";
const Auth = lazy(() => import("@/bt/auth/Auth"));

export const Route = createFileRoute("/auth/onboarding")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Set up your profile — BuyTogether" },
      { name: "description", content: "Tell us about you to get matched with nearby offers and groups." },
      { property: "og:title", content: "Set up your profile — BuyTogether" },
      { property: "og:description", content: "Tell us about you to get matched with nearby offers and groups." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});

function Page() {
  return <Shell><Auth /></Shell>;
}
