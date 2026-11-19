import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { Shell } from "@/bt/Shell";
const Auth = lazy(() => import("@/bt/auth/Auth"));

export const Route = createFileRoute("/auth/callback")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Signing in — BuyTogether" },
      { name: "description", content: "Finishing your BuyTogether sign-in." },
      { property: "og:title", content: "Signing in — BuyTogether" },
      { property: "og:description", content: "Finishing your BuyTogether sign-in." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});

function Page() {
  return <Shell><Auth /></Shell>;
}
