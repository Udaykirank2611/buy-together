import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { Shell } from "@/bt/Shell";
const Auth = lazy(() => import("@/bt/auth/Auth"));

export const Route = createFileRoute("/login")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Log in — Dealationship" },
      { name: "description", content: "Log in to join split offers and buying groups near you." },
      { property: "og:title", content: "Log in — Dealationship" },
      { property: "og:description", content: "Log in to join split offers and buying groups near you." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});

function Page() {
  return <Shell><Auth /></Shell>;
}
